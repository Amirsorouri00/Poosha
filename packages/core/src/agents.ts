// Expert agents (docs/agent-experts-plan.md): one contract for every device, the phone → laptop → rules ladder, and the
// quality log. Pure logic only: the phone runner, the laptop call and storage live in each app.

export type Tier = 'T1' | 'T2' | 'T3' | 'web';
export type Rung = 'phone' | 'laptop' | 'server' | 'rules';
export type AgentId =
  | 'a1-detector' | 'a2-cutout' | 'a3-attributes' | 'a4-embedder' | 'a5-video-scan'
  | 'b1-router' | 'b3-compat' | 'b4-stylist' | 'b5-shop-tagger' | 'b7-receipt' | 'b8-fit' | 'b9-moderation' | 'b10-style-profile'
  | 'c1-fill' | 'c2-prettify' | 'c3-tryon' | 'c4-avatar';

export type AgentSpec = {
  label: string;           // Persian, for the test screen and logs
  phone?: Exclude<Tier, 'web'>; // lowest phone tier that runs it on device; undefined = never on the phone
  laptop: boolean;
  server?: boolean;        // only once a GPU server exists
  threshold: number;       // below this confidence the next rung is tried
};

export const AGENTS: Record<AgentId, AgentSpec> = {
  'a1-detector': { label: 'تشخیص لباس‌ها در عکس', phone: 'T1', laptop: true, threshold: 0.5 },
  'a2-cutout': { label: 'جدا کردن لباس از پس‌زمینه', phone: 'T1', laptop: true, threshold: 0.5 },
  'a3-attributes': { label: 'خواندن نوع، رنگ و فصل', phone: 'T1', laptop: true, threshold: 0.6 },
  'a4-embedder': { label: 'پیدا کردن لباس‌های مشابه', phone: 'T2', laptop: true, threshold: 0 },
  'a5-video-scan': { label: 'اسکن کمد با ویدیو', phone: 'T2', laptop: true, threshold: 0.5 },
  'b1-router': { label: 'فهمیدن درخواست', phone: 'T1', laptop: true, threshold: 0.55 },
  'b3-compat': { label: 'سنجش هماهنگی ست', phone: 'T1', laptop: true, threshold: 0 },
  'b4-stylist': { label: 'استایلیست', phone: 'T3', laptop: true, server: true, threshold: 0 },
  'b5-shop-tagger': { label: 'برچسب محصولات فروشگاه', laptop: true, threshold: 0.6 },
  'b7-receipt': { label: 'خواندن رسید خرید', laptop: true, threshold: 0.5 },
  'b8-fit': { label: 'پیشنهاد سایز', laptop: true, threshold: 0.5 },
  'b9-moderation': { label: 'بررسی متن', phone: 'T1', laptop: true, threshold: 0.7 },
  'b10-style-profile': { label: 'پروفایل سلیقه', phone: 'T1', laptop: true, threshold: 0 },
  'c1-fill': { label: 'تکمیل بخش‌های پنهان', laptop: true, server: true, threshold: 0 },
  'c2-prettify': { label: 'مرتب کردن عکس لباس', laptop: true, server: true, threshold: 0 },
  'c3-tryon': { label: 'پرو مجازی', laptop: true, server: true, threshold: 0 },
  'c4-avatar': { label: 'ساخت آواتار', server: true, laptop: false, threshold: 0 },
};

export type AgentResult<T = unknown> = {
  output: T;
  confidence: number;
  ms: number;
  ranOn: Rung;
  model: string;
  fallbackFrom?: Rung;
};

const ORDER: Tier[] = ['T1', 'T2', 'T3'];

/** Which rungs to try, in order. The phone only when the model is on the device and the phone is strong enough. */
export function ladder(id: AgentId, tier: Tier, ready: { phone: boolean; laptop: boolean; server?: boolean }): Rung[] {
  const s = AGENTS[id];
  const out: Rung[] = [];
  if (s.phone && tier !== 'web' && ready.phone && ORDER.indexOf(tier) >= ORDER.indexOf(s.phone)) out.push('phone');
  if (s.laptop && ready.laptop) out.push('laptop');
  if (s.server && ready.server) out.push('server');
  out.push('rules');
  return out;
}

/** Device tier from total memory (bytes) and, on iPhone, the model year. Conservative: unknown counts as T1. */
export function tierOf(d: { totalMemory?: number | null; os?: string | null; modelId?: string | null }): Tier {
  const gb = (d.totalMemory ?? 0) / 1024 ** 3;
  if (d.os === 'web') return 'web';
  if (d.os === 'ios') {
    const m = /iPhone(\d+),/.exec(d.modelId ?? '');
    const gen = m ? Number(m[1]) : 0; // iPhone15,x = iPhone 14 Pro/15, iPhone12,x = iPhone 11
    return gen >= 15 ? 'T3' : gen >= 12 ? 'T2' : 'T1';
  }
  return gb >= 7.5 ? 'T3' : gb >= 5.5 ? 'T2' : 'T1';
}

// ---------- quality log ----------
export type AgentLogCall = {
  kind: 'call'; call_id: string; device: string; agent: AgentId; model: string; ran_on: Rung; tier: Tier;
  fallback_from: string; input_fp: string; output: unknown; confidence: number; ms: number; app: string; ts: number;
  /** why: per rung that did not answer, its error or 'low <confidence>' (stored in the log's edit column) */
  edit?: { why: Record<string, string> };
};
export type Outcome = 'kept' | 'edited' | 'deleted' | 'regenerated' | 'error';
export type AgentLogOutcome = {
  kind: 'outcome'; call_id: string; device: string; agent: AgentId; outcome: Outcome; edit: Record<string, [unknown, unknown]>; ts: number;
};

/** Small, photo-free fingerprint: a hash of the input text or data URL plus its length. */
export function fingerprint(input: unknown): string {
  const s = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += Math.max(1, Math.floor(s.length / 4096))) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return `${h.toString(16)}:${s.length}`;
}

/** What the user changed compared with what the agent said, field by field (for "edited" outcomes). */
export function diff(said: Record<string, unknown>, now: Record<string, unknown>): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const k of Object.keys(said)) if (JSON.stringify(said[k]) !== JSON.stringify(now[k])) out[k] = [said[k], now[k]];
  return out;
}

/** Strip anything photo-like from an output before it is logged. */
export function safeOutput(o: unknown): unknown {
  return JSON.parse(JSON.stringify(o ?? null, (_k, v) => (typeof v === 'string' && (v.startsWith('data:') || v.length > 500) ? `[${v.length} chars]` : v)));
}

// ---------- A1 garment detector ----------
/** A detected garment: a box as fractions of the photo, Poosha's category and the detector's score. */
/**
 * A3's type head names sandals (Sandals, Sports Sandals, Flip Flops) among 140+ product types. Its top type counts from
 * 15%: on the beige set's sandals with the background removed it said Sandals 24% (Heels 13%); on the crop with the floor
 * it said T-shirts, so a raw crop rarely passes.
 */
export function isSandals(type?: { value: string; p: number }) {
  return !!type && ['Sandals', 'Sports Sandals', 'Flip Flops'].includes(type.value) && type.p >= 0.15;
}

/** also: other categories A1 proposed at the same spot (IoU >= 0.95), e.g. shoes and accessory for sandals. */
export type DetBox = { x: number; y: number; w: number; h: number; category: string; p: number; also?: string[] };
const iou = (a: DetBox, b: DetBox) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = ix * iy;
  return i / (a.w * a.h + b.w * b.h - i || 1);
};
/**
 * Tidy detector boxes for the user: keep boxes scoring at least `min`, drop a box that mostly repeats a better one (any
 * category: the detector can call the same piece a top and a layer), and join the shoes of a pair into one box.
 * When several categories point at the same box (sandals scored as shoes 0.32, accessory 0.34, bag 0.31), a piece is
 * clearly there even if its category is unsure: such a box is kept when the scores add up to `min + 0.25`; its best
 * category stays as a low-confidence guess for the attribute reader to check.
 */
// min 0.28 (A1 0.2, 400 test photos each): flat-lays precision 0.90 / recall 0.90; photos of people 0.65 / 0.66.
export function tidyBoxes(boxes: DetBox[], min = 0.28, max = 6): DetBox[] {
  const sorted = [...boxes].filter((b) => b.p >= 0.2).sort((a, b) => b.p - a.p);
  const agree = (b: DetBox) => sorted.filter((o) => o.category !== b.category && iou(o, b) >= 0.8).reduce((s, o) => s + o.p, b.p);
  const keep: DetBox[] = [];
  // 0.95, not 0.8: a dress box overlaps the 'top' box drawn around the whole set by 0.88, which is a different guess.
  const others = (b: DetBox) => [...new Set(sorted.filter((o) => o.category !== b.category && iou(o, b) >= 0.95).map((o) => o.category))];
  for (const b of sorted.filter((b) => b.p >= min || agree(b) >= min + 0.25))
    if (keep.every((k) => iou(k, b) < 0.6)) keep.push({ ...b, also: others(b) });
  const shoes = keep.filter((b) => b.category === 'shoes');
  if (shoes.length < 2) return keep.slice(0, max);
  const x0 = Math.min(...shoes.map((b) => b.x)), y0 = Math.min(...shoes.map((b) => b.y));
  const x1 = Math.max(...shoes.map((b) => b.x + b.w)), y1 = Math.max(...shoes.map((b) => b.y + b.h));
  const also = [...new Set(shoes.flatMap((b) => b.also ?? []))].filter((c) => c !== 'shoes');
  const pair: DetBox = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, category: 'shoes', p: Math.max(...shoes.map((b) => b.p)), also };
  return [...keep.filter((b) => b.category !== 'shoes'), pair].sort((a, b) => b.p - a.p).slice(0, max);
}

/** B10's head (head.json): a linear layer on A4 vectors of one trained A4 (space). */
export type StyleHead = { labels: string[]; space: string; W: number[][]; b: number[] };

/**
 * The closet's style mix for the profile: B10 on each photo's A4 vector, averaged, gives «اسپرت» (sport) and «رسمی»
 * (formal); the share of neutral colours gives «مینیمال», the rest «رنگی». «کلاسیک» and «خیابانی» have no labels yet and
 * are left to the user. Vectors from another A4 are ignored. Best first; at most 4, each 15% or more.
 */
export function styleSuggestions(vecs: { vec: number[]; space: string }[], neutral: boolean[], head: StyleHead): { style: string; share: number }[] {
  const ok = vecs.filter((v) => v.space === head.space && v.vec.length === head.W[0]?.length);
  const out: { style: string; share: number }[] = [];
  if (ok.length) {
    const mean = head.labels.map(() => 0);
    for (const { vec } of ok) {
      const z = head.W.map((row, k) => row.reduce((s, w, i) => s + w * vec[i], head.b[k]));
      const m = Math.max(...z), e = z.map((x) => Math.exp(x - m)), t = e.reduce((a, b) => a + b, 0);
      e.forEach((x, k) => (mean[k] += x / t / ok.length));
    }
    const at = (l: string) => mean[head.labels.indexOf(l)] ?? 0;
    out.push({ style: 'اسپرت', share: at('sport') }, { style: 'رسمی', share: at('formal') });
  }
  if (neutral.length) {
    const n = neutral.filter(Boolean).length / neutral.length;
    out.push({ style: 'مینیمال', share: n }, { style: 'رنگی', share: 1 - n });
  }
  return out.filter((x) => x.share >= 0.15).sort((a, b) => b.share - a.share).slice(0, 4).map((x) => ({ ...x, share: Math.round(x.share * 100) / 100 }));
}
