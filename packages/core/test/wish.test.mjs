import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../src/index.ts';
import { PRICE_ALERTS, addWish, buyWish, fitWithCloset } from '../src/wish.ts';

test('wishlist: styled with owned pieces only, similar owned flagged, buy moves to closet, alerts off', () => {
  let s = initialState();
  s = addWish(s, { id: 'w1', name: 'بلوز قرمز', category: 'top', color: 'red', occasions: ['work', 'party'], price: 1200000 });
  s = addWish(s, { id: 'w1', name: 'dup', category: 'top', color: 'red', occasions: [] });
  assert.equal(s.wishlist.length, 1);
  const f = fitWithCloset(s.wardrobe, s.wishlist[0]);
  assert.ok(f.looks.length > 0 && f.pairs > 0);
  assert.deepEqual([...new Set(f.looks.map((l) => l.occasion))].sort(), ['party', 'work'], 'looks for each occasion');
  const owned = new Set(s.wardrobe.map((g) => g.id));
  assert.ok(f.looks.every((l) => l.ids.includes('wish:w1') && l.ids.filter((i) => i !== 'wish:w1').every((i) => owned.has(i))));
  const navy = s.wardrobe.find((g) => g.color === 'navy');
  assert.ok(fitWithCloset(s.wardrobe, { id: 'w2', name: 'x', category: navy.category, color: 'navy', occasions: ['work'], addedAt: '' }).similar.length > 0);
  const n = s.wardrobe.length;
  s = buyWish(s, 'w1', 'g-new');
  assert.equal(s.wishlist.length, 0); assert.equal(s.wardrobe.length, n + 1); assert.equal(s.wardrobe[0].price, 1200000);
  assert.equal(PRICE_ALERTS.enabled, false);
});
