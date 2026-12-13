import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '../src/index.ts';
import { SAMPLE_SHOP, matchCloset, noMatchText, parsePieces, piecesFromPhoto, recreate, shopMatches } from '../src/inspo.ts';

// Synthetic full-length outfit on an off-white wall: navy top, grey trousers, black shoes.
function outfit(top, bottom, shoes) {
  const W = 200, H = 400, data = new Uint8ClampedArray(W * H * 4);
  let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 8;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [236, 233, 226];
    if (y > 60 && y < 190 && x > 55 && x < 145) c = top;
    else if (y >= 190 && y < 340 && ((x > 62 && x < 96) || (x > 104 && x < 138))) c = bottom;
    else if (y >= 345 && y < 370 && ((x > 55 && x < 96) || (x > 104 && x < 145))) c = shoes;
    const i = (y * W + x) * 4; data[i] = c[0] + r(); data[i + 1] = c[1] + r(); data[i + 2] = c[2] + r(); data[i + 3] = 255;
  }
  return { width: W, height: H, data };
}

test('inspo photo → pieces → closet matches with honest no-match → labelled sample shop items', () => {
  const pieces = piecesFromPhoto(outfit([31, 42, 68], [140, 140, 145], [28, 28, 30]));
  assert.deepEqual(pieces.map((p) => [p.category, p.color]), [['top', 'navy'], ['bottom', 'grey'], ['shoes', 'black']]);
  const w = sampleCloset();
  const m = matchCloset(pieces, w);
  assert.ok(m.every((x) => !x.best || w.includes(x.best)), 'owned only');
  assert.equal(m[2].best.category, 'shoes');
  const r = recreate(m);
  assert.ok(r.ids.length >= 2);
  // A colour the closet lacks: honest no-match, sample shop still offers similar (never exact, never priced).
  const red = matchCloset([{ category: 'bottom', color: 'red', confidence: 1 }], w)[0];
  assert.equal(red.quality, 'none');
  assert.match(noMatchText(red), /نیست/);
  const shop = shopMatches(red.piece);
  assert.ok(shop.length > 0 && shop.every((x) => x.sample && x.category === 'bottom' && !('price' in x)));
  assert.ok(SAMPLE_SHOP.every((x) => x.merchant === 'فروشگاه نمونه'));
  assert.deepEqual(recreate([red]).missing.length, 2);
});

test('vision model piece list is validated', () => {
  assert.deepEqual(parsePieces({ pieces: [{ category: 'top', color: 'navy' }, { category: 'hat', color: 'navy' }, { category: 'shoes', color: 'neon' }] }).map((p) => p.category), ['top']);
  assert.deepEqual(parsePieces('nope'), []);
});
