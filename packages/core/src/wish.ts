// Wishlist: pieces the user is thinking of buying, styled with their closet before buying.
// Prices are only what the user typed (or an authorised feed, none yet). Price-drop alerts stay off without a feed.
import { CATEGORIES, colorLabel, styleRules, today, type Category, type Garment, type Look, type Occasion, type State } from './index.ts';
import { colorDistance } from './inspo.ts';

export interface Wish {
  id: string; name: string; category: Category; detail?: Garment['detail']; color: string; occasions: Occasion[];
  brand?: string; image?: string; url?: string; price?: number; merchant?: string; note?: string; addedAt: string;
  /** From the labelled sample shop: never a real product. */
  sample?: boolean;
}

export const PRICE_ALERTS = { enabled: false, why: 'هشدار کاهش قیمت فقط با فید مجاز فروشگاه روشن می‌شود؛ هنوز فیدی وصل نیست.' };

export function addWish(s: State, w: Omit<Wish, 'addedAt'>): State {
  const list = s.wishlist ?? [];
  if (list.some((x) => x.id === w.id || (w.url && x.url === w.url))) return s;
  return { ...s, wishlist: [{ ...w, name: w.name.trim().slice(0, 60) || `${CATEGORIES[w.category]} ${colorLabel(w.color)}`, addedAt: today() }, ...list] };
}
export const removeWish = (s: State, id: string): State => ({ ...s, wishlist: (s.wishlist ?? []).filter((w) => w.id !== id) });
export const updateWish = (s: State, w: Wish): State => ({ ...s, wishlist: (s.wishlist ?? []).map((x) => (x.id === w.id ? w : x)) });

export const asGarment = (w: Wish): Garment => ({ id: 'wish:' + w.id, brand:w.brand, detail:w.detail, name: w.name, category: w.category, color: w.color, occasions: w.occasions.length ? w.occasions : ['daily'], season: 'all', image: w.image, wearCount: 0, createdAt: w.addedAt });

export interface Fit { looks: Look[]; pairs: number; similar: Garment[]; occasions: Occasion[] }
/**
 * How a wished piece fits the closet: up to 3 looks with it locked (only owned pieces around it), how many owned
 * pieces it combines with, and owned pieces that are already similar (same category, close colour).
 */
export function fitWithCloset(wardrobe: Garment[], w: Wish): Fit {
  const g = asGarment(w), pool = [...wardrobe, g];
  const looks: Look[] = [], seen = new Set<string>(), occasions: Occasion[] = [];
  const per = Math.max(1, Math.ceil(3 / g.occasions.length));
  for (const occasion of g.occasions) {
    let n = 0;
    const r = styleRules(pool, { occasion, locked: [g.id], excluded: [] }, 3);
    if (!r.ok) continue;
    for (const l of r.looks) {
      if (!l.ids.includes(g.id) || n >= per) continue;
      const k = [...l.ids].sort().join(); if (seen.has(k)) continue;
      seen.add(k); looks.push(l); n++; if (!occasions.includes(occasion)) occasions.push(occasion);
    }
  }
  const pairs = new Set(looks.flatMap((l) => l.ids.filter((i) => i !== g.id))).size;
  const similar = wardrobe.filter((x) => x.category === w.category && colorDistance(x.color, w.color) <= 12);
  return { looks: looks.slice(0, 3), pairs, similar, occasions };
}
/** Prices typed with Persian or Latin digits and separators → toman, or undefined. */
export const parsePrice = (t: string) => { const n = Number([...t].map((c) => { const i = '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); return i >= 0 ? String(i) : c; }).join('').replace(/[^\d]/g, '')); return n > 0 ? n : undefined; };
/** Bought: the wish becomes a closet piece (user-entered price kept), and leaves the wishlist. */
export function buyWish(s: State, id: string, newId: string): State {
  const w = (s.wishlist ?? []).find((x) => x.id === id); if (!w) return s;
  const g: Garment = { ...asGarment(w), id: newId, createdAt:today(), price: w.sample ? undefined : w.price, notes: w.note };
  return { ...removeWish(s, id), wardrobe: [g, ...s.wardrobe] };
}
export const isWishId = (id: string) => id.startsWith('wish:');
