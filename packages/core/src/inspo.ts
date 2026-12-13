// "Recreate this look": pieces from an inspiration photo → closet matches (honest no-match) → labelled sample shop items.
// On the device the pieces are a rough guess from colour bands of a full-length outfit photo; the user edits them,
// or (with consent) a vision engine on the Poosha server lists them. Shop items here are SAMPLE data: no prices,
// no stock, never "exact".
import { CATEGORIES, COLORS, colorLabel, type Category, type Garment } from './index.ts';
import { dominantColor, rgbToLab, type Rgba } from './vision.ts';

export interface Piece { category: Category; color: string; confidence: number }
type Lab = [number, number, number];
const hexLab = (h: string): Lab => rgbToLab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)) as Lab;
const dist = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const colorDistance = (a: string, b: string) => (a === b ? 0 : dist(hexLab(COLORS[a]?.hex ?? '#888888'), hexLab(COLORS[b]?.hex ?? '#888888')));

/** Rough pieces from a standing/flat-lay outfit photo: foreground vs border colour, then top / bottom / shoes bands. */
export function piecesFromPhoto(img: Rgba): Piece[] {
  const { width: W, height: H, data } = img;
  const px = (i: number): Lab => rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) as Lab;
  const border: Lab[] = [];
  for (let x = 0; x < W; x += 4) { border.push(px(x), px((H - 1) * W + x)); }
  for (let y = 0; y < H; y += 4) { border.push(px(y * W), px(y * W + W - 1)); }
  const bg = [0, 1, 2].map((k) => border.map((b) => b[k]).sort((a, b) => a - b)[border.length >> 1]) as Lab;
  const fg = new Uint8Array(W * H);
  let y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = Math.floor(W * 0.15); x < W * 0.85; x++) {
    const i = y * W + x;
    if (dist(px(i), bg) > 16) { fg[i] = 1; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (y1 - y0 < H * 0.3) return [];
  const h = y1 - y0;
  const bands: [Category, number, number][] = [['top', 0.12, 0.45], ['bottom', 0.52, 0.84], ['shoes', 0.9, 1]];
  const out: Piece[] = [];
  for (const [category, a, b] of bands) {
    const m = new Uint8Array(W * H);
    let n = 0;
    for (let y = Math.floor(y0 + h * a); y <= Math.min(y1, y0 + h * b); y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (fg[i]) { m[i] = 1; n++; } }
    if (n < W * H * 0.005) continue;
    const d = dominantColor(img, m);
    out.push({ category, color: d.color, confidence: Math.min(1, d.share) * (category === 'shoes' ? 0.6 : 0.8) });
  }
  return out;
}

export type Quality = 'same' | 'close' | 'none';
export interface Match { piece: Piece; best?: Garment; quality: Quality; others: Garment[] }
const CLOSE = 24;

/** For each piece: an owned garment of that category with the same or a close colour, otherwise an honest no-match. */
export function matchCloset(pieces: Piece[], wardrobe: Garment[]): Match[] {
  return pieces.map((piece) => {
    const cands = wardrobe.filter((g) => g.category === piece.category).map((g) => ({ g, d: colorDistance(g.color, piece.color) })).sort((a, b) => a.d - b.d);
    const ok = cands.filter((c) => c.d <= CLOSE);
    if (!ok.length) return { piece, quality: 'none' as const, others: [] };
    return { piece, best: ok[0].g, quality: ok[0].d === 0 ? 'same' as const : 'close' as const, others: ok.slice(1, 4).map((c) => c.g) };
  });
}
/** The recreated look from matched pieces, and what it still lacks to be wearable. */
export function recreate(matches: Match[]): { ids: string[]; missing: string[] } {
  const ids = matches.filter((m) => m.best).map((m) => m.best!.id);
  const cats = new Set(matches.filter((m) => m.best).map((m) => m.piece.category));
  const missing: string[] = [];
  if (!cats.has('dress') && !(cats.has('top') && cats.has('bottom'))) missing.push(cats.has('top') ? CATEGORIES.bottom : CATEGORIES.top);
  if (!cats.has('shoes')) missing.push(CATEGORIES.shoes);
  return { ids, missing };
}
export const noMatchText = (m: Match) => `در کمدت ${CATEGORIES[m.piece.category]} ${colorLabel(m.piece.color)} یا رنگ نزدیکش نیست.`;

// ---------- sample shop (labelled, synthetic) ----------
export interface ShopItem { id: string; name: string; category: Category; color: string; merchant: string; sample: true }
const NAMES: Record<Category, string[]> = {
  top: ['پیراهن', 'تی‌شرت', 'بافت'], bottom: ['شلوار پارچه‌ای', 'جین', 'دامن'], dress: ['پیراهن بلند'], layer: ['کت', 'بارانی'],
  shoes: ['کفش چرم', 'کتانی'], bag: ['کیف دوشی'], accessory: ['شال'],
};
/** Synthetic catalogue for the demo: every category in every colour. Not a real merchant; no prices or stock. */
export const SAMPLE_SHOP: ShopItem[] = (Object.keys(NAMES) as Category[]).flatMap((c) => Object.keys(COLORS).flatMap((col) =>
  NAMES[c].map((n, i) => ({ id: `shop-${c}-${col}-${i}`, name: `${n} ${COLORS[col].label}`, category: c, color: col, merchant: 'فروشگاه نمونه', sample: true as const }))));
/** Similar sample items for a piece: same category, nearest colours. Always labelled «مشابه» and «نمونه». */
export function shopMatches(piece: Piece, catalog: ShopItem[] = SAMPLE_SHOP, n = 3): ShopItem[] {
  return catalog.filter((x) => x.category === piece.category).map((x) => ({ x, d: colorDistance(x.color, piece.color) })).filter((c) => c.d <= CLOSE)
    .sort((a, b) => a.d - b.d).slice(0, n).map((c) => c.x);
}
/** Parses a vision model's piece list; unknown categories/colours are dropped. */
export function parsePieces(j: unknown): Piece[] {
  const arr = (j as { pieces?: unknown })?.pieces;
  if (!Array.isArray(arr)) return [];
  return arr.flatMap((p) => {
    const c = (p as { category?: string }).category, col = (p as { color?: string }).color;
    return c && c in CATEGORIES && col && col in COLORS ? [{ category: c as Category, color: col, confidence: 0.9 }] : [];
  }).slice(0, 8);
}
