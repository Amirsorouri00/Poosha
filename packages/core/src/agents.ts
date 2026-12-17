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
