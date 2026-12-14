// Avatar try-on (M6): which pieces of a look the try-on model can dress, in order, with honest notes.
// The person photo stays on this device and goes only to the user's own Poosha server; renders are kept locally.
import { CATEGORIES, type Category, type Garment } from './index.ts';

export type Kind = 'upper' | 'lower' | 'overall';
export const KIND: Partial<Record<Category, Kind>> = { top: 'upper', layer: 'upper', bottom: 'lower', dress: 'overall' };
export interface TryPlan { garments: { id: string; image: string; kind: Kind }[]; skipped: string[] }

/** Dress first (or top, then bottom); a layer replaces the top only when there is no top. Shoes, bags, accessories are not drawn. */
export function tryOnPlan(ids: string[], byId: (id: string) => Garment | undefined): TryPlan {
  const items = ids.map(byId).filter((g): g is Garment => !!g);
  const skipped: string[] = [];
  const pick = (c: Category) => items.find((g) => g.category === c);
  const dress = pick('dress'), top = pick('top') ?? pick('layer'), bottom = pick('bottom');
  const chosen = dress ? [dress] : [top, bottom].filter((g): g is Garment => !!g);
  const out: TryPlan['garments'] = [];
  for (const g of chosen) {
    if (!g.image?.startsWith('data:image/')) { skipped.push(`${g.name}: عکس ندارد`); continue; }
    out.push({ id: g.id, image: g.image, kind: KIND[g.category]! });
  }
  for (const g of items) if (!chosen.includes(g)) skipped.push(`${g.name} (${CATEGORIES[g.category]}): ${g.category === 'layer' ? 'فعلاً یک بالاتنه در هر پرو' : 'در پرو کشیده نمی‌شود'}`);
  return { garments: out, skipped };
}

export interface Render { id: string; lookIds: string[]; image: string; at: string; ms: number }
/** Keeps the newest renders only (they are large images on the device). */
export const keepRenders = (list: Render[], r: Render, max = 12): Render[] => [r, ...list.filter((x) => x.id !== r.id)].slice(0, max);
