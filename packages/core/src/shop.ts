// Shops and brands: products collected from shop pages that robots.txt allows (or the labelled sample catalogue),
// tagged from their own titles with type, colour, occasions and styles, and recommended by how many complete looks
// they make with the user's closet. Prices are shown only as the shop listed them on the collection date.
import { COLORS, type Category, type Garment, type Occasion, type State } from './index.ts';
import { categoryFromText, colorFromText } from './product.ts';
import { colorDistance, SAMPLE_SHOP } from './inspo.ts';
import { addWish, fitWithCloset, type Fit, type Wish } from './wish.ts';

export interface ShopProduct {
  id: string; shop: string; shopLabel: string; url: string; title: string; image?: string;
  brand: string; brandSlug: string; priceOriginal?: number; priceFinal?: number; discount?: number; available: boolean;
  category: Category; color: string; occasions: Occasion[]; styles: string[]; collectedAt: string; sample?: boolean;
  taggedBy?: 'b5'; // read by the B5 agent because the word rules found no garment word
}
export interface Brand { slug: string; name: string; shop: string; shopLabel: string; count: number; image?: string }

/** The styles a user can pick in their profile («سبک من»). */
export const STYLES = ['مینیمال', 'کلاسیک', 'رنگی', 'اسپرت', 'رسمی', 'خیابانی'] as const;

const has = (t: string, ws: string[]) => ws.some((w) => t.includes(w));
const PRINT = ['طرح‌دار', 'طرحدار', 'گل‌دار', 'گلدار', 'چاپ', 'راه راه', 'راه‌راه', 'چهارخانه', 'پلنگی', 'print', 'floral'];
const RULES: { style: string; words: string[] }[] = [
  { style: 'رسمی', words: ['کت و شلوار', 'کت تک', 'شلوار پارچه', 'کراوات', 'مجلسی', 'کفش رسمی', 'کفش چرم', 'پیراهن مردانه آستین بلند', 'blazer', 'suit'] },
  { style: 'کلاسیک', words: ['بارانی', 'پالتو', 'لوفر', 'شومیز', 'کت', 'یقه انگلیسی', 'ژاکت', 'دامن مدی', 'دامن میدی', 'trench', 'loafer'] },
  { style: 'اسپرت', words: ['کتانی', 'اسنیکر', 'سویشرت', 'هودی', 'ورزشی', 'اسلش', 'تی شرت', 'تی‌شرت', 'تیشرت', 'شلوارک', 'sneaker', 'hoodie'] },
  { style: 'خیابانی', words: ['هودی', 'اورسایز', 'اوورسایز', 'کارگو', 'جین', 'بمبر', 'oversize', 'cargo'] },
];
const OCC: { o: Occasion; words: string[] }[] = [
  { o: 'work', words: ['کت', 'شلوار پارچه', 'شومیز', 'پیراهن', 'لوفر', 'کفش چرم', 'دامن', 'مانتو'] },
  { o: 'party', words: ['مجلسی', 'پاشنه', 'ساتن', 'مخمل', 'پولک', 'شب'] },
  { o: 'gym', words: ['ورزشی', 'لگ', 'کتانی دویدن', 'تمرین'] },
  { o: 'travel', words: ['کتانی', 'کوله', 'هودی', 'جین', 'شلوارک'] },
];

/**
 * Type, colour, occasions and styles from a product title. `colorHint` is the shop's own colour (a key or words like
 * «بژ»). Undefined when it is not clothing or no colour is known: a colour is never guessed.
 */
export function tagProduct(rawTitle: string, colorHint?: string): Pick<ShopProduct, 'category' | 'color' | 'occasions' | 'styles'> | undefined {
  const title = rawTitle.replace(/\s+(ای)(?=\s|$)/g, '\u200c$1'); // «قهوه ای» → «قهوه‌ای»
  const category = categoryFromText(title);
  if (!category) return undefined;
  const t = title.toLowerCase();
  const hint = colorHint ? (COLORS[colorHint] ? colorHint : colorFromText(colorHint.replace(/\s+(ای)(?=\s|$)/g, '\u200c$1'))) : undefined;
  const color = hint ?? colorFromText(title);
  if (!color) return undefined;
  const printed = has(t, PRINT);
  const styles = RULES.filter((r) => has(t, r.words)).map((r) => r.style);
  styles.push(printed || !COLORS[color]?.neutral ? 'رنگی' : 'مینیمال');
  const occasions: Occasion[] = ['daily', ...OCC.filter((x) => has(t, x.words)).map((x) => x.o)];
  if (styles.includes('رسمی') && !occasions.includes('work')) occasions.push('work');
  return { category, color, occasions: [...new Set(occasions)], styles: [...new Set(styles)] };
}

const SHOP_CATS: Category[] = ['top', 'bottom', 'dress', 'layer', 'shoes', 'bag', 'accessory'];

/**
 * B5's reading of a title the word rules could not tag (`tagProduct` gave nothing). Kept when B5 is 60%+ sure of a
 * clothing category the shops list; the colour is the shop's own when it gave one, else the colour B5 read in the title
 * (50%+), else the product is left out: a listing is never given a guessed colour. Styles need garment words, so only
 * colourful or minimal is set; occasions: daily.
 */
export function tagFromAgent(rawTitle: string, colorHint: string | undefined, out: { category: { value: string; p: number }; color: { value: string; p: number } }):
  (Pick<ShopProduct, 'category' | 'color' | 'occasions' | 'styles'> & { taggedBy: 'b5' }) | undefined {
  const category = out.category.value as Category;
  if (!SHOP_CATS.includes(category) || out.category.p < 0.6) return undefined;
  const hint = colorHint ? (COLORS[colorHint] ? colorHint : colorFromText(colorHint.replace(/\s+(ای)(?=\s|$)/g, '\u200c$1'))) : undefined;
  const color = hint ?? (COLORS[out.color.value] && out.color.p >= 0.5 ? out.color.value : undefined);
  if (!color) return undefined;
  const printed = has(rawTitle.toLowerCase(), PRINT);
  return { category, color, occasions: ['daily'], styles: [printed || !COLORS[color]?.neutral ? 'رنگی' : 'مینیمال'], taggedBy: 'b5' };
}

/** robots.txt rules for user-agent * (Allow/Disallow with * and $; the longest matching rule wins, Allow on a tie). */
export function robotsAllowed(robots: string, path: string): boolean {
  const rules: { allow: boolean; re: RegExp; len: number }[] = [];
  let mine = false, inGroup = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const [k, v] = [m[1].toLowerCase(), m[2].trim()];
    if (k === 'user-agent') { if (!inGroup) mine = false; inGroup = true; if (v === '*') mine = true; continue; }
    inGroup = false;
    if (!mine || (k !== 'allow' && k !== 'disallow') || !v) continue;
    const re = new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$'));
    rules.push({ allow: k === 'allow', re, len: v.length });
  }
  const hit = rules.filter((r) => r.re.test(path)).sort((a, b) => b.len - a.len || Number(b.allow) - Number(a.allow))[0];
  return !hit || hit.allow;
}

/** The labelled sample catalogue as shop products, for when no real shop has been collected. */
export function sampleProducts(): ShopProduct[] {
  return SAMPLE_SHOP.map((x) => ({ id: x.id, shop: 'sample', shopLabel: 'فروشگاه نمونه', url: '', title: x.name, brand: 'برند نمونه', brandSlug: 'sample',
    available: true, collectedAt: '', sample: true, ...(tagProduct(x.name, x.color) ?? { category: x.category, color: x.color, occasions: ['daily'], styles: [] }), category: x.category, color: x.color }));
}

export function brandsOf(products: ShopProduct[]): Brand[] {
  const m = new Map<string, Brand>();
  for (const p of products) {
    const k = p.shop + ':' + p.brandSlug;
    const b = m.get(k) ?? { slug: p.brandSlug, name: p.brand, shop: p.shop, shopLabel: p.shopLabel, count: 0, image: p.image };
    b.count++; m.set(k, b);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}

/** "2026-12-14" → "۲۳ آذر ۱۴۰۵"; other text is shown as it is. */
export const faDate = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return d;
  try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(d.slice(0, 10) + 'T12:00:00Z')); } catch { return d; }
};

export const asWish = (p: ShopProduct): Omit<Wish, 'addedAt'> => ({
  brand:p.brand, id: 'shop:' + p.shop + ':' + p.id, name: p.title.slice(0, 60), category: p.category, color: p.color, occasions: p.occasions, image: p.image,
  url: p.url || undefined, price: p.priceFinal, merchant: `${p.shopLabel}${p.brand ? ' · ' + p.brand : ''}`, sample: p.sample,
  note: p.priceFinal && p.collectedAt ? `قیمت ${p.shopLabel} در ${faDate(p.collectedAt)}؛ ممکن است تغییر کرده باشد.` : undefined,
});
/** Bookmark a product to buy later: it joins the wishlist with its shop link and the listed price and date. */
export const bookmark = (s: State, p: ShopProduct) => addWish(s, asWish(p));
export const isBookmarked = (s: State, p: ShopProduct) => (s.wishlist ?? []).some((w) => w.id === asWish(p).id || (!!p.url && w.url === p.url));

export interface ShopPick { product: ShopProduct; fit: Fit; score: number; why: string }
/**
 * Products worth buying for this closet: available, not a near-copy of something owned, ranked by the complete looks
 * they make with owned pieces, the user's chosen styles, and gaps in the closet.
 */
export function recommend(products: ShopProduct[], wardrobe: Garment[], styles: string[], n = 12): ShopPick[] {
  const owned = wardrobe.filter((g) => !g.sample);
  const count = (c: Category) => owned.filter((g) => g.category === c).length;
  const picks: ShopPick[] = [];
  for (const p of products) {
    if (!p.available) continue;
    if (owned.some((g) => g.category === p.category && colorDistance(g.color, p.color) <= 8)) continue;
    const fit = fitWithCloset(owned, { ...asWish(p), addedAt: '' });
    if (!fit.looks.length) continue;
    const liked = p.styles.filter((x) => styles.includes(x));
    const gap = count(p.category) <= 1;
    const score = fit.looks.length * 2 + Math.min(fit.pairs, 6) * 0.5 + liked.length * 2 + (gap ? 1.5 : 0) + (p.discount ? Math.min(p.discount, 50) / 50 : 0);
    const why = [`با ${fit.pairs.toLocaleString('fa')} تکه از کمدت ${fit.looks.length.toLocaleString('fa')} استایل می‌سازد`, liked.length ? `به سبک ${liked.join('، ')} تو می‌خورد` : '', gap ? 'از این دسته کم داری' : ''].filter(Boolean).join(' · ');
    picks.push({ product: p, fit, score, why });
  }
  // One per category-colour so the list is varied.
  const seen = new Set<string>();
  return picks.sort((a, b) => b.score - a.score).filter((x) => { const k = x.product.category + x.product.color; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
}

export const priceText = (p: ShopProduct) => !p.priceFinal ? '' : `${p.priceFinal.toLocaleString('fa')} تومان${p.discount ? ` (${p.discount.toLocaleString('fa')}٪ تخفیف)` : ''}`;
export const sourceText = (p: ShopProduct) => (p.sample ? 'فروشگاه نمونه؛ محصول واقعی نیست' : `${p.shopLabel} · قیمت و موجودی در ${faDate(p.collectedAt)}؛ ممکن است تغییر کرده باشد`);
