import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceCutout } from '../src/vision.ts';

// A2 says: the left half of the crop is the piece. Lift says: everything except a 2 px border is a subject.
const size = 4, W = 40, H = 20;
const a2 = new Uint8Array(size * size).map((_, i) => (i % size < 2 ? 255 : 0));
const liftMask = new Uint8Array(W * H).map((_, i) => { const x = i % W, y = (i / W) | 0; return x >= 2 && x < W - 2 && y >= 2 && y < H - 2 ? 1 : 0; });
const lift = { ok: true, mask: liftMask, bbox: { x: 2, y: 2, w: W - 4, h: H - 4 }, fg: 0.8, confidence: 0.9 };

test('keeps only the lift pixels inside A2\'s piece', () => {
  const c = pieceCutout(a2, size, W, H, lift);
  assert.equal(c.ok, true);
  assert.equal(c.bbox.x, 2);
  assert.ok(c.bbox.x + c.bbox.w <= 21, `right edge ${c.bbox.x + c.bbox.w}`);
  assert.equal(c.bbox.y, 2);
});

test('uses A2 alone when the lift missed the piece', () => {
  const right = new Uint8Array(W * H).map((_, i) => (i % W >= 30 ? 1 : 0));
  const c = pieceCutout(a2, size, W, H, { ...lift, mask: right });
  assert.equal(c.bbox.x, 0);
  assert.ok(Math.abs(c.bbox.w - 20) <= 1);
});

test('without a lift, A2 alone', () => {
  const c = pieceCutout(a2, size, W, H, null);
  assert.equal(c.ok, true);
  assert.ok(Math.abs(c.fg - 0.5) < 0.05);
});
