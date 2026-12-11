// Product-link import: read what a shop's product page itself says about the item (schema.org Product
// JSON-LD first, then Open Graph / product meta tags). Prices and stock are deliberately ignored: Poosha
// only stores what the user enters. Category and colour come from the page's own words and are a guess
// the user confirms in review; the photo's on-device analysis fills any gap.

import { COLORS, type Category } from './index.ts';

export interface ProductInfo {
  ok: boolean;
  reason?: string; // Persian, when ok is false
  name: string;
  brand?: string;
  image?: string; // absolute http(s) URL
  color?: string; // key of COLORS, only when the page names it
  category?: Category; // only when the page's words say so
  host: string;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', zwnj: '‌' };
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m);

const clean = (s: unknown) => (typeof s === 'string' ? decodeEntities(s).replace(/\s+/g, ' ').trim() : '');

function absolute(u: string, base: string): string | undefined {
  try { const x = new URL(decodeEntities(u.trim()), base); return /^https?:$/.test(x.protocol) ? x.href : undefined; } catch { return undefined; }
}

function firstImage(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) { for (const x of v) { const r = firstImage(x); if (r) return r; } return undefined; }
  if (v && typeof v === 'object') { const o = v as Record<string, unknown>; return firstImage(o.contentUrl ?? o.url); }
  return undefined;
}

const isType = (o: Record<string, unknown>, t: string) => { const v = o['@type']; return v === t || (Array.isArray(v) && v.includes(t)); };

/** Depth-first search of parsed JSON-LD for a Product (or a ProductGroup's first variant). */
function findProduct(v: unknown, depth = 0): Record<string, unknown> | undefined {
  if (!v || typeof v !== 'object' || depth > 6) return undefined;
  if (Array.isArray(v)) { for (const x of v) { const r = findProduct(x, depth + 1); if (r) return r; } return undefined; }
  const o = v as Record<string, unknown>;
  if (isType(o, 'Product')) return o;
  if (isType(o, 'ProductGroup')) {
    const variant = findProduct(o.hasVariant, depth + 1);
    return { ...variant, ...Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined && x !== null)), image: o.image ?? variant?.image, color: variant?.color ?? o.color };
  }
  for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) { const r = findProduct(o[k], depth + 1); if (r) return r; }
  return undefined;
}

function metas(html: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (n: string) => new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
    const k = attr('property') ?? attr('name') ?? attr('itemprop');
    const c = attr('content');
    if (!k || !c) continue;
    const key = (k[2] ?? k[3] ?? k[4]).toLowerCase();
    if (!m.has(key)) m.set(key, c[2] ?? c[3] ?? c[4]);
  }
  return m;
}

const norm = (s: string) => s.toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[ً-ْ]/g, '');

// Persian words are matched as whole tokens (so «کت» does not match «کتونی»), English words on word boundaries.
const WORDS: [Category, string[]][] = [
  ['shoes', ['کفش', 'کتونی', 'اسنیکر', 'بوت', 'نیم‌بوت', 'صندل', 'دمپایی', 'لوفر', 'sneaker', 'sneakers', 'shoe', 'shoes', 'boot', 'boots', 'loafer', 'loafers', 'sandal', 'sandals', 'heels', 'trainers', 'mule', 'mules', 'oxford', 'oxfords']],
  ['bag', ['کیف', 'کوله', 'کوله‌پشتی', 'ساک', 'bag', 'tote', 'backpack', 'clutch', 'handbag', 'crossbody', 'purse']],
  ['dress', ['dress', 'gown', 'jumpsuit', 'سارافون', 'پیراهن‌مجلسی', 'لباس‌مجلسی']],
  ['layer', ['کت', 'کاپشن', 'پالتو', 'بارانی', 'مانتو', 'ژاکت', 'کاردیگان', 'jacket', 'coat', 'blazer', 'trench', 'parka', 'cardigan', 'overcoat', 'gilet', 'vest']],
  ['bottom', ['شلوار', 'دامن', 'شلوارک', 'جین', 'pants', 'trousers', 'jeans', 'skirt', 'shorts', 'chinos', 'joggers', 'leggings']],
  ['top', ['پیراهن', 'تی‌شرت', 'تیشرت', 'بلوز', 'شومیز', 'هودی', 'سویشرت', 'پلیور', 'تاپ', 'shirt', 't-shirt', 'tee', 'blouse', 'top', 'sweater', 'hoodie', 'polo', 'sweatshirt', 'jumper', 'knit']],
  ['accessory', ['شال', 'روسری', 'کلاه', 'کمربند', 'عینک', 'ساعت', 'دستبند', 'گردنبند', 'scarf', 'hat', 'cap', 'beanie', 'belt', 'sunglasses', 'watch', 'necklace', 'bracelet', 'earrings']],
];

function tokens(s: string) { return norm(s).split(/[\s,.;:|/()[\]«»"'!?،؛\-–—_+]+/).filter(Boolean); }

/**
 * Category named in the product's own words; undefined when the text names none. The garment noun leads in
 * Persian («کت تک پشمی») and comes last in English ("oxford shirt", "knit scarf"), so the earliest Persian
 * garment word wins, otherwise the last English one.
 */
export function categoryFromText(text: string): Category | undefined {
  const t = tokens(text.replace(/t-shirt/gi, 'tshirt'));
  let fa: { i: number; c: Category } | undefined, en: { i: number; c: Category } | undefined;
  for (const [c, ws] of WORDS) for (const w of ws) {
    const k = norm(w === 't-shirt' ? 'tshirt' : w);
    if (/[a-z]/.test(k)) { const i = t.lastIndexOf(k); if (i >= 0 && (!en || i > en.i)) en = { i, c }; }
    else { const i = t.indexOf(k); if (i >= 0 && (!fa || i < fa.i)) fa = { i, c }; }
  }
  const best = fa ?? en;
  // Two-word Persian names that would otherwise read as their first word.
  if (/پیراهن\s*(بلند|مجلسی|زنانه\s*بلند)/.test(norm(text))) return 'dress';
  return best?.c;
}

const EN_COLORS: [string, string[]][] = [
  ['black', ['black', 'jet', 'onyx']], ['white', ['white', 'optic white', 'off white', 'off-white', 'ivory']], ['cream', ['cream', 'ecru']],
  ['beige', ['beige', 'sand', 'stone', 'camel', 'taupe', 'nude', 'khaki']], ['grey', ['grey', 'gray', 'charcoal', 'heather', 'silver']],
  ['navy', ['navy', 'midnight', 'dark blue']], ['brown', ['brown', 'chocolate', 'tan', 'cognac', 'mocha', 'coffee']],
  ['denim', ['denim', 'indigo', 'washed blue', 'mid blue', 'light wash']], ['olive', ['olive', 'khaki green', 'army']],
  ['burgundy', ['burgundy', 'wine', 'maroon', 'oxblood', 'bordeaux']], ['red', ['red', 'scarlet', 'crimson']],
  ['pink', ['pink', 'rose', 'blush', 'fuchsia']], ['green', ['green', 'emerald', 'sage', 'mint', 'forest']],
  ['blue', ['blue', 'sky', 'cobalt', 'royal', 'teal', 'turquoise']], ['yellow', ['yellow', 'mustard', 'lemon']],
  ['orange', ['orange', 'rust', 'terracotta', 'coral']], ['purple', ['purple', 'lilac', 'lavender', 'violet', 'plum']],
];
const FA_EXTRA: [string, string][] = [['نوک مدادی', 'grey'], ['خاکستری', 'grey'], ['ذغالی', 'grey'], ['شیری', 'cream'], ['استخوانی', 'cream'], ['کالباسی', 'pink'], ['یشمی', 'green'], ['خردلی', 'yellow'], ['آجری', 'orange'], ['شتری', 'beige'], ['کرمی', 'cream'], ['یاسی', 'purple'], ['مشکی', 'black'], ['سیاه', 'black']];

/** Colour key from a page's colour words (Persian or English); undefined when none is named. */
export function colorFromText(text: string): string | undefined {
  const t = norm(text);
  const fa = Object.entries(COLORS).sort((a, b) => b[1].label.length - a[1].label.length).find(([, c]) => t.includes(norm(c.label)));
  if (fa) return fa[0];
  const extra = FA_EXTRA.find(([w]) => t.includes(w));
  if (extra) return extra[1];
  let best: { i: number; k: string; len: number } | undefined;
  for (const [k, ws] of EN_COLORS) for (const w of ws) {
    const m = new RegExp(`\\b${w}\\b`).exec(t);
    if (m && (!best || m.index < best.i || (m.index === best.i && w.length > best.len))) best = { i: m.index, k, len: w.length };
  }
  return best?.k;
}

/** Reads a product page's HTML. `url` is the page address (used for relative image links and the host label). */
export function parseProductPage(html: string, url: string): ProductInfo {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* keep empty */ }
  let p: Record<string, unknown> | undefined;
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { p = findProduct(JSON.parse(m[1].trim())); } catch { /* malformed block: skip */ }
    if (p) break;
  }
  const meta = metas(html);
  const title = clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]);
  const brandRaw = p?.brand;
  const brand = clean(typeof brandRaw === 'object' && brandRaw ? (brandRaw as Record<string, unknown>).name : brandRaw) || clean(meta.get('product:brand') ?? meta.get('og:brand'));
  let name = clean(p?.name) || clean(meta.get('og:title')) || clean(meta.get('twitter:title')) || title;
  name = name.split(/\s+[|｜]\s+/)[0].trim(); // drop « | Shop name» suffixes
  if (brand && name.toLowerCase().startsWith(brand.toLowerCase() + ' ')) name = name.slice(brand.length).trim();
  const imgRaw = firstImage(p?.image) ?? meta.get('og:image:secure_url') ?? meta.get('og:image') ?? meta.get('twitter:image') ?? meta.get('twitter:image:src');
  const image = imgRaw ? absolute(imgRaw, url) : undefined;
  const colorText = [clean(p?.color), clean(meta.get('product:color'))].filter(Boolean).join(' ');
  const desc = clean(p?.category) + ' ' + clean(meta.get('product:category'));
  const color = colorFromText(colorText) ?? colorFromText(name);
  const category = categoryFromText(name) ?? categoryFromText(desc);
  if (!image) return { ok: false, reason: 'عکس محصول در این صفحه پیدا نشد.', name, brand: brand || undefined, color, category, host };
  return { ok: true, name: name.slice(0, 80), brand: brand ? brand.slice(0, 60) : undefined, image, color, category, host };
}
