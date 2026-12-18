import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutoutFromAlpha, maskColors } from '../src/vision.ts';

const W = 40, H = 40;
const paint = (fn) => {
  const data = new Uint8ClampedArray(W * H * 4), alpha = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, [r, g, b, a] = fn(x, y);
    data.set([r, g, b, 255], i * 4); alpha[i] = a;
  }
  return { img: { width: W, height: H, data }, alpha };
};

test('a mask from alpha gives the box and the share of the photo', () => {
  const { alpha } = paint((x, y) => [0, 0, 0, x >= 10 && x < 30 && y >= 5 && y < 35 ? 255 : 0]);
  const c = cutoutFromAlpha(alpha, W, H);
  assert.equal(c.ok, true);
  assert.deepEqual(c.bbox, { x: 10, y: 5, w: 20, h: 30 });
  assert.equal(c.fg, (20 * 30) / (W * H));
});

test('an empty or full mask is not a cut-out', () => {
  assert.equal(cutoutFromAlpha(new Uint8Array(W * H), W, H).ok, false);
  assert.equal(cutoutFromAlpha(new Uint8Array(W * H).fill(255), W, H).ok, false);
});

test('colours under the mask ignore the floor and list straps and insole', () => {
  // grey floor; inside the mask black straps (top half) and a beige insole (bottom half)
  const { img, alpha } = paint((x, y) => {
    const inside = x >= 8 && x < 32 && y >= 8 && y < 32;
    if (!inside) return [173, 177, 176, 0];
    return y < 20 ? [20, 20, 22, 255] : [216, 195, 165, 255];
  });
  const c = cutoutFromAlpha(alpha, W, H);
  const names = maskColors(img, c.mask).map((x) => x.color);
  assert.deepEqual(names.slice(0, 2).sort(), ['beige', 'black']);
  assert.ok(!names.includes('grey'));
});
