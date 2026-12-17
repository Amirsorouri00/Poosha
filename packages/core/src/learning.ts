import type { Category } from './index.ts';
import { guessCategory, type Cutout } from './vision.ts';

// Small, device-only nearest-neighbour classifier. Store shape, never pixels.
// Only learn from explicit category confirmations, not the model's own guesses.
export interface Example {
  features: number[];
  category: Category;
}

export function shape(c: Cutout, width: number) {
  if (!c.ok || c.confidence < 0.45) return;
  const f = guessCategory(c, width).features;
  const vector = [Math.log(f.aspect), f.fill, f.top, f.upper, f.mid, f.low, f.legs / 2, f.sleevesApart, f.shoesGap];
  return vector.every(Number.isFinite) ? vector : undefined;
}

export function teach(list: Example[] = [], record: Example) {
  return [record, ...list.filter((x) => x.features.join() !== record.features.join())].slice(0, 160);
}

export function predict(list: Example[] = [], features?: number[]): Category | undefined {
  if (!features) return;
  const near = list
    .map((x) => ({ ...x, d: Math.sqrt(x.features.reduce((sum, v, i) => sum + (features[i] - v) ** 2, 0)) }))
    .filter((x) => x.d < 0.38)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  if (!near.length || (near[0].d > 0.045 && near.length < 2)) return;
  if (near[0].d < 0.001 || near.every((x) => x.category === near[0].category)) return near[0].category;
}
