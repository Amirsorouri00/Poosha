// Chat stylist: each message refines the previous request instead of starting over.
// «همین کفش را نگه دار», «کفش را عوض کن», «بدون جین», «یکی دیگر», «برای مهمانی» and «از اول» are understood
// by rules on every device; the server model (if any) gets the recent conversation as its note.
import {
  CATEGORIES, inferOccasion, lookKey, parseExclusions,
  type Category, type Garment, type Look, type StyleRequest, type StyleResult,
} from './index.ts';

export interface ChatTurn { id: string; role: 'user' | 'stylist'; text: string; at: number; req?: StyleRequest; result?: StyleResult }

const norm = (t: string) => t.replace(/[‌\s]+/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLowerCase();
const CAT_WORDS: [Category, RegExp][] = [
  ['shoes', /کفش|کتانی|بوت|نیم‌?بوت|لوفر|صندل|shoe|sneaker|boot/],
  ['bottom', /شلوار|دامن|جین|پایین|pants|jeans|skirt/],
  ['layer', /کت|کاپشن|بارانی|پالتو|رویه|ژاکت|jacket|coat|blazer/],
  ['dress', /پیراهن بلند|لباس مجلسی|dress/],
  ['top', /پیراهن|تی‌?شرت|شومیز|بلوز|بافت|تاپ|بالا|shirt|top|blouse|sweater/],
  ['bag', /کیف|bag/],
  ['accessory', /اکسسوری|ساعت|کمربند|شال|روسری|کلاه|عینک|belt|watch|scarf|hat/],
];
const catsIn = (t: string) => CAT_WORDS.filter(([, re]) => re.test(t)).map(([c]) => c);
/** True when the text names an occasion the rules understand (otherwise the B1 agent may still find one). */
export const hasOccasion = (text: string) => OCC_HINT.test(norm(text));
const OCC_HINT = /کار|جلسه|اداره|مصاحبه|شرکت|دفتر|کافه|دوست|رستوران|مهمانی|مهمونی|تولد|پارتی|عروسی|مراسم|رسمی|سفر|مسافرت|باشگاه|ورزش|office|work|cafe|party|wedding|travel|gym/;

/** Garments named in a phrase: full name, or a distinctive word of it; generic category words pick from the last look. */
function mentioned(phrase: string, wardrobe: Garment[], last: Garment[]): string[] {
  const p = norm(phrase);
  const named = wardrobe.filter((g) => { const n = norm(g.name); return p.includes(n) || n.split(' ').some((w) => w.length > 2 && p.split(' ').includes(w) && !catsIn(w).length); });
  if (named.length) return named.map((g) => g.id);
  const cats = catsIn(p);
  return last.filter((g) => cats.includes(g.category)).map((g) => g.id);
}

export interface FollowUp { req: StyleRequest; seen: string[]; reset: boolean }

/** Turns a chat message into the next request, keeping the conversation's occasion, locks and exclusions. */
export function followUp(text: string, prev: StyleRequest | undefined, lastLooks: Look[], wardrobe: Garment[]): FollowUp {
  const t = norm(text);
  const reset = !prev || /از اول|از نو|ریست|reset|start over/.test(t);
  const base: StyleRequest = reset ? { occasion: 'daily', locked: [], excluded: [] } : prev!;
  const shown = lastLooks[0]?.ids.map((id) => wardrobe.find((g) => g.id === id)).filter((g): g is Garment => !!g) ?? [];
  const locked = new Set(reset ? [] : base.locked), excluded = new Set(reset ? [] : base.excluded);

  for (const m of t.matchAll(/(?:همین|با|نگه ?دار|حتما|حتماً|keep|with)\s+([^،,.]+)/g)) for (const id of mentioned(m[1], wardrobe, shown)) { locked.add(id); excluded.delete(id); }
  for (const id of parseExclusions(text, wardrobe)) { excluded.add(id); locked.delete(id); }
  // «کفش را عوض کن» / «یک شلوار دیگر»: drop that piece of the last look (and unlock it).
  for (const m of t.matchAll(/([^،,.]+?)\s*(?:را|رو)?\s*(?:عوض|تغییر|دیگه|دیگر|change|swap)/g)) {
    const cats = catsIn(m[1]);
    for (const g of shown) if (cats.includes(g.category)) { excluded.add(g.id); locked.delete(g.id); }
  }
  const another = /یکی دیگه|یکی دیگر|گزینه.? دیگر|بقیه|another|other one|more/.test(t) || (/دیگه|دیگر/.test(t) && !catsIn(t).length);
  const occasion = OCC_HINT.test(t) ? inferOccasion(text) : base.occasion;
  return {
    reset,
    seen: another && !reset ? lastLooks.map((l) => lookKey(l.ids)) : [],
    req: { occasion, locked: [...locked], excluded: [...excluded], note: text.trim() || undefined },
  };
}

/** Short Persian reply above the looks, saying what the stylist kept, dropped and changed. */
export function replyFor(f: FollowUp, res: StyleResult, byId: (id: string) => Garment | undefined, occasionLabel: string): string {
  if (!res.ok) return res.reason + ' می‌توانی یکی از قفل‌ها یا حذف‌ها را برداری.';
  const names = (ids: string[]) => ids.map((id) => byId(id)?.name).filter(Boolean).join('، ');
  const parts = [`${res.looks.length === 1 ? 'یک' : res.looks.length === 2 ? 'دو' : 'سه'} پیشنهاد برای ${occasionLabel}`];
  if (f.req.locked.length) parts.push(`با ${names(f.req.locked)}`);
  if (f.req.excluded.length) parts.push(`بدون ${names(f.req.excluded)}`);
  if (f.seen.length) parts.push('غیر از پیشنهادهای قبلی');
  return parts.join('، ') + (res.source === 'ai' ? '.' : ' (قواعد محلی).');
}

/** The last few user messages, for the server model's note. */
export function historyNote(turns: ChatTurn[], max = 4): string {
  return turns.filter((x) => x.role === 'user').slice(-max).map((x) => x.text).join(' ← ');
}

export const keepChat = (turns: ChatTurn[], max = 60) => turns.slice(-max);
export const categoryLabel = (c: Category) => CATEGORIES[c];
