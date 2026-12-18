// @poosha/core — shared domain model, rules stylist and AI contract for web, mobile and API clients.
// Plain TypeScript (erasable syntax only) so Node, Next.js and Metro can all consume the source directly.

export type Category = 'top' | 'bottom' | 'dress' | 'layer' | 'shoes' | 'bag' | 'accessory';
export type Occasion = 'daily' | 'work' | 'party' | 'gym' | 'cafe' | 'travel' | 'formal';
export type Season = 'all' | 'spring' | 'summer' | 'autumn' | 'winter';

export interface Garment {
  id: string;
  name: string;
  category: Category;
  detail?: 'jewelry' | 'other' | 'suit' | 'sandals';
  color: string; // key of COLORS
  occasions: Occasion[];
  season: Season;
  image?: string; // data URL or remote URL
  brand?: string;
  price?: number; // toman, user-entered only
  notes?: string;
  favorite?: boolean;
  sample?: boolean;
  wearCount: number;
  lastWorn?: string; // YYYY-MM-DD
  createdAt: string;
}

export interface Look {
  id: string;
  ids: string[];
  occasion: Occasion;
  title: string;
  reason?: string;
  location?: string;
  notes?: string;
  source: 'ai' | 'rules' | 'manual';
  createdAt: string;
}

export interface PlanEntry { id: string; date: string; ids: string[]; title: string; worn: boolean; location?: string; notes?: string }

/** Learned from 👍/👎 on looks: net votes per garment and per colour pair, plus looks never to show again. Stays on the device and syncs with the profile. */
export interface Taste { items: Record<string, number>; pairs: Record<string, number>; hidden: string[] }
export interface Profile { instagram?: string; fit?: string; brands?: string[]; name: string; styles: string[]; city: string; onboarded: boolean; taste?: Taste; weather?: boolean }

/** Today's weather as the stylist needs it (from @poosha/core/weather). */
export interface WeatherNow { tempC: number; feelsC: number; hiC: number; loC: number; rain: boolean; label: string }
export interface StyleContext { weather?: WeatherNow; taste?: Taste }

export interface State {
  version: 2;
  wardrobe: Garment[];
  saved: Look[];
  plan: PlanEntry[];
  profile: Profile;
  /** Stylist chat on this device (not synced), last 60 turns. */
  chat?: import('./chat.ts').ChatTurn[];
  portrait?: string;
  recent?: string[];
  viewed?: import('./shop.ts').ShopProduct[];
  labels?: import('./learning.ts').Example[];
  help?: {text:string; attachment?:string; answer:string}[];
  bookings?: {city:string; date:string; count:string}[];
  /** Personal planning data. */
  trips?: import('./trip.ts').Trip[];
  /** Personal collections. */
  collections?: import('./collection.ts').Collection[];
  /** Personal wishlist. */
  wishlist?: import('./wish.ts').Wish[];
}

export interface StyleRequest {
  occasion: Occasion;
  locked: string[];
  excluded: string[];
  note?: string; // free text from the user, passed to the LLM
}

export type StyleResult =
  | { ok: true; looks: Look[]; source: 'ai' | 'rules'; onPhone?: boolean }
  | { ok: false; reason: string; missing: Category[] };

// ---------- vocabulary ----------
export const CATEGORIES: Record<Category, string> = {
  top: 'بالاتنه', bottom: 'پایین‌تنه', dress: 'پیراهن بلند', layer: 'رویه', shoes: 'کفش', bag: 'کیف', accessory: 'اکسسوری',
};
// Keep finer inventory labels compatible with the seven slots used by the stylist.
// Sandals stay shoes for the stylist; they are a kind of their own in the closet, pickers and names.
export const INVENTORY = {
  top: CATEGORIES.top, bottom: CATEGORIES.bottom, dress: CATEGORIES.dress, layer: CATEGORIES.layer, shoes: CATEGORIES.shoes, sandals: 'صندل',
  bag: CATEGORIES.bag, accessory: CATEGORIES.accessory, jewelry: 'زیورآلات', other: 'سایر', suit: 'کت و شلوار',
};
export type InventoryKind = keyof typeof INVENTORY;
export const inventoryKinds = Object.keys(INVENTORY) as InventoryKind[];
export function inventoryKind(g: Pick<Garment, 'category' | 'detail'>): InventoryKind {
  if (g.category === 'layer' && g.detail === 'suit') return 'suit';
  if (g.category === 'shoes' && g.detail === 'sandals') return 'sandals';
  return g.category === 'accessory' && (g.detail === 'jewelry' || g.detail === 'other') ? g.detail : g.category;
}
export function inventoryFields(kind: InventoryKind): Pick<Garment, 'category' | 'detail'> {
  if (kind === 'suit') return { category: 'layer', detail: 'suit' };
  if (kind === 'sandals') return { category: 'shoes', detail: 'sandals' };
  return kind === 'jewelry' || kind === 'other'
    ? { category: 'accessory', detail: kind }
    : { category: kind, detail: undefined };
}
export const OCCASIONS: Record<Occasion, { label: string; emoji: string; title: string }> = {
  daily: { label: 'روزمره', emoji: '☀️', title: 'سادگیِ هر روز' },
  work: { label: 'محل کار', emoji: '💼', title: 'یک روز حرفه‌ای' },
  formal: { label: 'رسمی', emoji: '🎩', title: 'مراسم رسمی' },
  party: { label: 'مهمانی', emoji: '✨', title: 'قرار شبانه' },
  cafe: { label: 'کافه', emoji: '☕', title: 'بعدازظهر کافه' },
  travel: { label: 'سفر', emoji: '✈️', title: 'در مسیر' },
  gym: { label: 'ورزش', emoji: '🏃', title: 'راحت و پرتحرک' },
};
export const SEASONS: Record<Season, string> = { all: 'همه فصل‌ها', spring: 'بهار', summer: 'تابستان', autumn: 'پاییز', winter: 'زمستان' };
export const COLORS: Record<string, { label: string; hex: string; neutral: boolean }> = {
  black: { label: 'مشکی', hex: '#1c1c1e', neutral: true },
  white: { label: 'سفید', hex: '#f7f6f2', neutral: true },
  cream: { label: 'کرم', hex: '#eee4d0', neutral: true },
  beige: { label: 'بژ', hex: '#d8c3a5', neutral: true },
  grey: { label: 'طوسی', hex: '#8e8e93', neutral: true },
  navy: { label: 'سرمه‌ای', hex: '#1f2a44', neutral: true },
  brown: { label: 'قهوه‌ای', hex: '#6f4e37', neutral: true },
  denim: { label: 'آبی جین', hex: '#3d5a80', neutral: true },
  olive: { label: 'زیتونی', hex: '#6b6b3a', neutral: false },
  burgundy: { label: 'زرشکی', hex: '#7b1e2b', neutral: false },
  red: { label: 'قرمز', hex: '#c0392b', neutral: false },
  pink: { label: 'صورتی', hex: '#e8a0b4', neutral: false },
  green: { label: 'سبز', hex: '#2e7d5b', neutral: false },
  blue: { label: 'آبی', hex: '#4a7fc1', neutral: false },
  yellow: { label: 'زرد', hex: '#e5b83b', neutral: false },
  orange: { label: 'نارنجی', hex: '#d9773a', neutral: false },
  purple: { label: 'بنفش', hex: '#6d4c8d', neutral: false },
};
// Accent pairs that are known to work together.
const HARMONY: Record<string, string[]> = {
  olive: ['burgundy', 'orange', 'cream'], burgundy: ['olive', 'pink'], blue: ['yellow', 'orange'], pink: ['burgundy', 'green'],
  green: ['pink'], yellow: ['blue', 'purple'], orange: ['blue', 'olive'], purple: ['yellow'], red: [],
};

// ---------- helpers ----------
export const uid = (): string =>
  (globalThis.crypto as Crypto | undefined)?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
export const today = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fa = (n: number | string): string => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
export const faDate = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string =>
  new Intl.DateTimeFormat('fa-IR-u-ca-persian', opts).format(new Date(s + 'T12:00:00'));
export const colorHex = (c: string): string => COLORS[c]?.hex ?? '#bbb';
export const colorLabel = (c: string): string => COLORS[c]?.label ?? c;

// ---------- sample closet (synthetic, clearly labeled) ----------
const SAMPLE: [string, Category, string, Occasion[], Season][] = [
  ['کت سرمه‌ای', 'layer', 'navy', ['work', 'formal', 'party'], 'all'],
  ['بارانی بژ', 'layer', 'beige', ['daily', 'work', 'travel'], 'autumn'],
  ['پیراهن سفید', 'top', 'white', ['work', 'formal', 'daily', 'cafe'], 'all'],
  ['بافت کرم', 'top', 'cream', ['daily', 'cafe', 'travel', 'work'], 'winter'],
  ['شومیز زیتونی', 'top', 'olive', ['work', 'cafe', 'party'], 'spring'],
  ['تی‌شرت مشکی', 'top', 'black', ['daily', 'gym', 'cafe', 'travel'], 'summer'],
  ['شلوار پارچه‌ای طوسی', 'bottom', 'grey', ['work', 'formal', 'daily'], 'all'],
  ['جین راسته', 'bottom', 'denim', ['daily', 'cafe', 'travel'], 'all'],
  ['شلوار مشکی', 'bottom', 'black', ['work', 'party', 'formal'], 'all'],
  ['شلوار ورزشی', 'bottom', 'grey', ['gym', 'travel'], 'all'],
  ['کفش چرم مشکی', 'shoes', 'black', ['work', 'formal', 'party'], 'all'],
  ['کتانی سفید', 'shoes', 'white', ['daily', 'cafe', 'travel', 'gym'], 'all'],
  ['لوفر قهوه‌ای', 'shoes', 'brown', ['work', 'cafe', 'daily'], 'all'],
  ['کیف دوشی چرم', 'bag', 'brown', ['work', 'daily', 'cafe'], 'all'],
  ['کیف کراس مشکی', 'bag', 'black', ['party', 'cafe', 'travel'], 'all'],
  ['شال زرشکی', 'accessory', 'burgundy', ['cafe', 'party', 'daily'], 'autumn'],
];
export function sampleCloset(): Garment[] {
  return SAMPLE.map(([name, category, color, occasions, season], i) => ({
    id: 's' + String(i + 1).padStart(2, '0'), name, category, color, occasions, season, sample: true, wearCount: 0, createdAt: today(),
  }));
}
export function initialState(withSamples = true): State {
  return { version: 2, wardrobe: withSamples ? sampleCloset() : [], saved: [], plan: [], profile: { name: '', styles: ['مینیمال'], city: 'تهران', onboarded: false } };
}
export function migrate(raw: unknown): State {
  const s = raw as Partial<State> | null;
  if (!s || s.version !== 2 || !Array.isArray(s.wardrobe)) return initialState();
  return { ...initialState(false), ...s, profile: { ...initialState(false).profile, ...(s.profile ?? {}) } } as State;
}

// ---------- state operations (pure) ----------
export function upsertGarment(s: State, g: Omit<Garment, 'id' | 'createdAt' | 'wearCount'> & Partial<Garment>): State {
  const existing = g.id ? s.wardrobe.find((x) => x.id === g.id) : undefined;
  if (existing) return { ...s, wardrobe: s.wardrobe.map((x) => (x.id === g.id ? { ...x, ...g } as Garment : x)) };
  const full: Garment = { wearCount: 0, createdAt: today(), ...g, id: g.id ?? uid() } as Garment;
  return { ...s, wardrobe: [full, ...s.wardrobe] };
}
export function removeGarment(s: State, id: string): State {
  const keep = (ids: string[]) => ids.filter((x) => x !== id);
  return {
    ...s,
    wardrobe: s.wardrobe.filter((g) => g.id !== id),
    trips: s.trips?.map(t=>({...t, looks:Object.fromEntries(Object.entries(t.looks).map(([event,ids])=>[event,keep(ids)])), packed:Object.fromEntries(Object.entries(t.packed).filter(([k])=>k!==id))})),
    collections:s.collections?.map(c=>({...c,entries:c.entries.filter(e=>e.kind!=='item'||e.id!==id)})),
    saved: s.saved.map((l) => ({ ...l, ids: keep(l.ids) })).filter((l) => l.ids.length > 0),
    plan: s.plan.map((p) => ({ ...p, ids: keep(p.ids) })).filter((p) => p.ids.length > 0),
  };
}
export function clearSamples(s: State): State {
  return s.wardrobe.filter((g) => g.sample).reduce((acc, g) => removeGarment(acc, g.id), s);
}
const sameIds = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
export function saveLook(s: State, look: Look): State {
  if (s.saved.some((l) => sameIds(l.ids, look.ids))) return s;
  return { ...s, saved: [{ ...look, id: uid(), createdAt: today() }, ...s.saved] };
}
export function unsaveLook(s: State, id: string): State { return { ...s, saved: s.saved.filter((l) => l.id !== id) }; }
export function planLook(s: State, date: string, ids: string[], title: string): State {
  // Days can hold several looks; the same look twice on one day is ignored.
  if (s.plan.some((p) => p.date === date && lookKey(p.ids) === lookKey(ids))) return s;
  return { ...s, plan: [...s.plan, { id: uid(), date, ids, title, worn: false }].sort((a, b) => a.date.localeCompare(b.date)) };
}
export function unplan(s: State, id: string): State { return { ...s, plan: s.plan.filter((p) => p.id !== id) }; }
export function markWorn(s: State, ids: string[], date = today()): State {
  // Several looks per day: mark the matching planned look worn, otherwise log a new worn look for that day.
  const k = lookKey(ids);
  if (s.plan.some(p => p.worn && p.date === date && lookKey(p.ids) === k)) return s;
  const plan = s.plan.some((p) => p.date === date && lookKey(p.ids) === k)
    ? s.plan.map((p) => (p.date === date && lookKey(p.ids) === k ? { ...p, worn: true } : p))
    : [...s.plan, { id: uid(), date, ids, title: 'پوشیده شد', worn: true }].sort((a, b) => a.date.localeCompare(b.date));
  const wardrobe = s.wardrobe.map((g) => (ids.includes(g.id) ? { ...g, wearCount: g.wearCount + 1, lastWorn: g.lastWorn && g.lastWorn > date ? g.lastWorn : date } : g));
  return { ...s, plan, wardrobe };
}
export function stats(s: State) {
  const w = s.wardrobe;
  const byCat = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, w.filter((g) => g.category === c).length])) as Record<Category, number>;
  const never = w.filter((g) => g.wearCount === 0);
  const top = [...w].sort((a, b) => b.wearCount - a.wearCount).slice(0, 3);
  const priced = w.filter((g) => g.price && g.wearCount);
  const cpw = priced.map((g) => ({ g, cpw: Math.round(g.price! / g.wearCount) })).sort((a, b) => a.cpw - b.cpw);
  return { total: w.length, byCat, never, top, cpw, worn: s.plan.filter((p) => p.worn).length };
}

// ---------- natural-language request parsing (Persian + English) ----------
const OCC_WORDS: [Occasion, RegExp][] = [
  ['gym', /ورزش|باشگاه|تمرین|دویدن|gym|workout/i],
  ['formal', /عروسی|مراسم|رسمی|ختم|formal|wedding/i],
  ['party', /مهمانی|مهمونی|تولد|شب|پارتی|party|date/i],
  ['work', /کار|جلسه|اداره|اداری|مصاحبه|شرکت|دفتر|office|work|interview/i],
  ['cafe', /کافه|دوست|رستوران|cafe|brunch/i],
  ['travel', /سفر|مسافرت|فرودگاه|travel|trip/i],
];
export function inferOccasion(text: string): Occasion {
  return OCC_WORDS.find(([, re]) => re.test(text))?.[0] ?? 'daily';
}
const norm = (t: string) => t.replace(/[‌\s]+/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLowerCase();
/** Finds garments whose name, or a generic word in it, is mentioned after a negation such as «بدون» / «نه». */
export function parseExclusions(text: string, wardrobe: Garment[]): string[] {
  const t = norm(text);
  const m = t.match(/(?:بدون|به جز|بجز|غیر از|نه|without|no)\s+([^،,.]+)/g);
  if (!m) return [];
  const phrases = m.map((p) => p.replace(/^(بدون|به جز|بجز|غیر از|نه|without|no)\s+/, ''));
  return wardrobe
    .filter((g) => phrases.some((p) => { const words = norm(g.name).split(' '); return p.includes(norm(g.name)) || words.some((w) => w.length > 2 && p.split(' ').includes(w)); }))
    .map((g) => g.id);
}
export function parseRequest(text: string, wardrobe: Garment[], base: Partial<StyleRequest> = {}): StyleRequest {
  const excluded = [...new Set([...(base.excluded ?? []), ...parseExclusions(text, wardrobe)])];
  return { occasion: text.trim() ? inferOccasion(text) : base.occasion ?? 'daily', locked: (base.locked ?? []).filter((id) => !excluded.includes(id)), excluded, note: text.trim() || undefined };
}

// ---------- rules stylist (always available, no network) ----------
const CORE: Category[] = ['top', 'bottom', 'shoes'];
export const pairKey = (a: string, b: string) => [a, b].sort().join('+');
export const lookKey = (ids: string[]) => [...ids].sort().join('|');
function tasteColor(items: Garment[], taste?: Taste): number {
  if (!taste) return 0;
  let s = 0;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    if (items[i].color === items[j].color) continue;
    s += Math.tanh((taste.pairs[pairKey(items[i].color, items[j].color)] ?? 0) / 2);
  }
  return 1.5 * s;
}
/** Records 👍 (+1) or 👎 (-1) on a look. A 👎 also hides that exact look from now on. */
export function rateLook(s: State, ids: string[], vote: 1 | -1, wardrobe = s.wardrobe): State {
  const t: Taste = { items: { ...(s.profile.taste?.items ?? {}) }, pairs: { ...(s.profile.taste?.pairs ?? {}) }, hidden: [...(s.profile.taste?.hidden ?? [])] };
  const gs = ids.map((id) => wardrobe.find((g) => g.id === id)).filter((g): g is Garment => !!g);
  for (const g of gs) t.items[g.id] = Math.max(-6, Math.min(6, (t.items[g.id] ?? 0) + vote * 0.5));
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
    if (gs[i].color === gs[j].color) continue;
    const k = pairKey(gs[i].color, gs[j].color);
    t.pairs[k] = Math.max(-6, Math.min(6, (t.pairs[k] ?? 0) + vote));
  }
  const k = lookKey(ids);
  t.hidden = vote < 0 ? [...t.hidden.filter((h) => h !== k), k].slice(-200) : t.hidden.filter((h) => h !== k);
  return { ...s, profile: { ...s.profile, taste: t } };
}
function colorScore(items: Garment[]): number {
  const accents = items.map((g) => g.color).filter((c) => COLORS[c] && !COLORS[c].neutral);
  const unique = [...new Set(accents)];
  if (unique.length === 0) return 2; // calm neutral look
  if (unique.length === 1) return 4; // one accent = focal point
  if (unique.length === 2 && HARMONY[unique[0]]?.includes(unique[1])) return 3;
  return -4 * (unique.length - 1);
}
function itemScore(g: Garment, occ: Occasion, season: Season, ctx: StyleContext = {}): number {
  let s = g.occasions.includes(occ) ? 6 : g.occasions.includes('daily') && occ !== 'formal' ? 1 : -3;
  if (g.season !== 'all' && g.season !== season) s -= 1.5;
  const t = ctx.weather?.feelsC;
  if (t !== undefined) {
    if (g.category === 'layer') s += t < 14 ? 3 : t > 26 ? -4 : 0;
    if (g.season === 'winter') s += t < 12 ? 1.5 : t > 22 ? -3 : 0;
    if (g.season === 'summer') s += t > 24 ? 1.5 : t < 14 ? -3 : 0;
  }
  const v = ctx.taste?.items[g.id];
  if (v) s += 2.5 * Math.tanh(v / 2);
  if (g.favorite) s += 1;
  s -= Math.min(g.wearCount, 10) * 0.15; // rotate the closet
  return s;
}
export function currentSeason(d = new Date()): Season {
  const m = d.getMonth() + 1; // approx. Persian seasons start ~21st
  return m >= 3 && m <= 5 ? 'spring' : m <= 8 && m >= 6 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}
export function titleFor(occ: Occasion): string { return OCCASIONS[occ].title; }

/** Season from today's temperature when known, otherwise from the calendar. */
export function seasonFor(w?: WeatherNow, d = new Date()): Season {
  if (!w) return currentSeason(d);
  return w.feelsC < 10 ? 'winter' : w.feelsC > 25 ? 'summer' : currentSeason(d) === 'summer' || currentSeason(d) === 'winter' ? (d.getMonth() < 6 ? 'spring' : 'autumn') : currentSeason(d);
}

export function styleRules(wardrobe: Garment[], req: StyleRequest, count = 3, season = currentSeason(), ctx: StyleContext = {}): StyleResult {
  const pool = wardrobe.filter((g) => !req.excluded.includes(g.id));
  const locked = req.locked.map((id) => pool.find((g) => g.id === id)).filter((g): g is Garment => !!g);
  if (locked.length !== req.locked.length) return {ok:false, missing:[], reason:'یکی از لباس‌های انتخاب‌شده حذف شده یا در فهرست استثناهاست.'};
  const lockedCats = new Set(locked.map((g) => g.category));
  const byCat = (c: Category) => pool.filter((g) => g.category === c).sort((a, b) => itemScore(b, req.occasion, season, ctx) - itemScore(a, req.occasion, season, ctx));
  const dressMode = lockedCats.has('dress') || (!lockedCats.has('top') && !lockedCats.has('bottom') && byCat('dress').length > 0 && (!byCat('top').length || !byCat('bottom').length));
  const required: Category[] = dressMode ? ['dress', 'shoes'] : CORE;
  const missing = required.filter((c) => !lockedCats.has(c) && byCat(c).length === 0);
  if (missing.length) {
    return { ok: false, missing, reason: `برای این درخواست در کمد شما ${missing.map((c) => CATEGORIES[c]).join(' و ')} مناسبی (بدون موارد حذف‌شده) پیدا نشد.` };
  }
  // Asking for more looks widens the search (3-6 looks: top 4 per category, as before; 12: top 8).
  const wide = Math.min(8, Math.max(4, Math.ceil(count / 1.5)));
  const options = (c: Category) => (lockedCats.has(c) ? locked.filter((g) => g.category === c).slice(0, 1) : byCat(c).slice(0, wide));
  const optional = (c: Category) => (lockedCats.has(c) ? options(c) : [undefined, ...byCat(c).filter((g) => itemScore(g, req.occasion, season, ctx) > 2).slice(0, 2)]);
  const combos: { items: Garment[]; score: number }[] = [];
  const lists = [...required.map(options), ...(['layer', 'bag', 'accessory'] as Category[]).filter((c) => !required.includes(c)).map(optional)];
  const walk = (i: number, acc: Garment[]) => {
    if (combos.length > 20000) return;
    if (i === lists.length) {
      const items = [...acc, ...locked.filter((l) => !acc.includes(l))];
      combos.push({ items, score: items.reduce((s, g) => s + itemScore(g, req.occasion, season, ctx), 0) / items.length + colorScore(items) + tasteColor(items, ctx.taste) });
      return;
    }
    for (const g of lists[i]) walk(i + 1, g ? [...acc, g] : acc);
  };
  walk(0, []);
  combos.sort((a, b) => b.score - a.score);
  const chosen: Garment[][] = [];
  const hidden = new Set(ctx.taste?.hidden ?? []);
  // Diversity: first, each new look differs from every earlier pick in at least two pieces; when that runs out (small
  // closets), looks that change one piece fill the rest, still best score first.
  for (const need of [2, 1]) {
    for (const c of combos) {
      if (chosen.length >= count) break;
      if (hidden.has(lookKey(c.items.map((g) => g.id)))) continue;
      if (chosen.every((prev) => c.items.filter((g) => !prev.includes(g)).length >= need)) chosen.push(c.items);
    }
  }
  return {
    ok: true,
    source: 'rules',
    looks: chosen.map((items, i) => ({
      id: uid(), ids: items.map((g) => g.id), occasion: req.occasion, title: titleFor(req.occasion) + (i ? ` · ${fa(i + 1)}` : ''),
      reason: explain(items, req.occasion, ctx.weather), source: 'rules', createdAt: today(),
    })),
  };
}
function explain(items: Garment[], occ: Occasion, w?: WeatherNow): string {
  const accents = items.filter((g) => COLORS[g.color] && !COLORS[g.color].neutral);
  const base = accents.length ? `${colorLabel(accents[0].color)} نقطه‌ی رنگی است و بقیه خنثی‌اند` : 'ترکیب رنگ‌های خنثی و آرام';
  const layer = items.some((g) => g.category === 'layer');
  const wx = !w ? '' : w.feelsC < 14 ? (layer ? '؛ با رویه برای هوای سرد' : '؛ هوا سرد است، اگر رویه‌ای داری بردار') : w.feelsC > 26 ? '؛ سبک برای هوای گرم' : '';
  return `${base}؛ مناسب ${OCCASIONS[occ].label}${wx}${w?.rain ? '؛ امروز احتمال باران هست' : ''}.`;
}

// ---------- LLM contract (shared by on-device and server models) ----------
const CAT_EN: Record<Category, string> = { top: 'top', bottom: 'bottom', dress: 'dress', layer: 'layer (jacket/coat, NOT a top)', shoes: 'shoes', bag: 'bag', accessory: 'accessory' };
export function buildPrompt(wardrobe: Garment[], req: StyleRequest, count = 3): { system: string; user: string } {
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const closet = wardrobe
    .filter((g) => !req.excluded.includes(g.id))
    .map((g) => `${g.id} | ${CAT_EN[g.category]} | ${g.name} | ${colorLabel(g.color)} | ${g.occasions.map((o) => OCCASIONS[o].label).join('،')}`)
    .join('\n');
  const locked = req.locked.map((id) => byId.get(id)).filter((g): g is Garment => !!g);
  return {
    system:
      'You are Poosha, a warm, expert Persian personal stylist. Build outfits ONLY from the garment IDs listed. ' +
      'Every outfit MUST have: one "top" AND one "bottom" (or one "dress"), plus one "shoes". ' +
      'A "layer" (jacket, coat, blazer) is worn OVER a top and never replaces it. Bag and accessory are optional. ' +
      'Use at most one item per category. Never invent IDs. ' +
      'Respond with JSON only: {"looks":[{"ids":["..."],"title":"Persian title","reason":"one short Persian sentence"}]}',
    user:
      `مناسبت: ${OCCASIONS[req.occasion].label}\n` +
      (req.note ? `درخواست کاربر: ${req.note}\n` : '') +
      (locked.length ? `EVERY look must include ALL of these IDs: ${locked.map((g) => `${g.id} (${g.name}, ${g.category})`).join(', ')}\n` : '') +
      `تعداد استایل: ${count}\nکمد (شناسه | دسته | نام | رنگ | مناسبت‌ها):\n${closet}`,
  };
}
/** Validates model output: only owned IDs, locked included, excluded absent, complete outfits. Invalid looks are dropped. */
export function parseModelLooks(text: string, wardrobe: Garment[], req: StyleRequest): Look[] {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return [];
  let data: { looks?: { ids?: unknown; title?: unknown; reason?: unknown }[] };
  try { data = JSON.parse(m[0]); } catch { return []; }
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const out: Look[] = [];
  for (const l of data.looks ?? []) {
    if (!Array.isArray(l.ids)) continue;
    let ids = [...new Set(l.ids.filter((x): x is string => typeof x === 'string'))];
    if (!ids.length || ids.some((id) => !byId.has(id) || req.excluded.includes(id))) continue;
    // Locked pieces the user asked for are put back if the model dropped them, replacing a piece of the same category.
    let repaired = false;
    for (const lid of req.locked) {
      const g = byId.get(lid);
      if (!g || ids.includes(lid)) continue;
      ids = [...ids.filter((id) => byId.get(id)!.category !== g.category), lid];
      repaired = true;
    }
    if (!req.locked.every((id) => ids.includes(id))) continue;
    const cats = ids.map((id) => byId.get(id)!.category);
    const complete = cats.includes('shoes') && (cats.includes('dress') || (cats.includes('top') && cats.includes('bottom')));
    if (!complete || out.some((o) => sameIds(o.ids, ids))) continue;
    out.push({
      id: uid(), ids, occasion: req.occasion, source: 'ai', createdAt: today(),
      // A repaired look gets Poosha's own title and reason, so the text never names a piece that is no longer in it.
      title: !repaired && typeof l.title === 'string' && l.title.trim() ? l.title.trim().slice(0, 40) : titleFor(req.occasion),
      reason: repaired ? explain(ids.map((id) => byId.get(id)!), req.occasion) : typeof l.reason === 'string' ? l.reason.trim().slice(0, 160) : undefined,
    });
  }
  return out;
}
