// A1 box clean-up (tidyBoxes) on detector outputs shaped like a real flat-lay: a dress, a jacket, a pair of sandals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyBoxes } from '../src/agents.ts';

const box = (x, y, w, h, category, p) => ({ x, y, w, h, category, p });

test('a box several categories agree on is kept even when each score is low', () => {
  const sandals = [box(0.07, 0.61, 0.25, 0.2, 'accessory', 0.26), box(0.07, 0.61, 0.25, 0.2, 'shoes', 0.25), box(0.07, 0.61, 0.24, 0.2, 'bag', 0.22)];
  const out = tidyBoxes([box(0.38, 0.07, 0.53, 0.88, 'dress', 0.47), ...sandals]);
  assert.equal(out.length, 2);
  assert.deepEqual(out.map((b) => b.category), ['dress', 'accessory']);
});

test('a lone weak box is still dropped', () => {
  const out = tidyBoxes([box(0.38, 0.07, 0.53, 0.88, 'dress', 0.47), box(0.1, 0.1, 0.2, 0.2, 'bag', 0.25)]);
  assert.deepEqual(out.map((b) => b.category), ['dress']);
});

test('the same piece called a top and a layer becomes one box; two shoes become a pair', () => {
  const out = tidyBoxes([
    box(0.1, 0.1, 0.5, 0.4, 'top', 0.6), box(0.11, 0.1, 0.5, 0.41, 'layer', 0.5),
    box(0.1, 0.8, 0.1, 0.1, 'shoes', 0.5), box(0.25, 0.8, 0.1, 0.1, 'shoes', 0.45),
  ]);
  assert.equal(out.length, 2);
  const pair = out.find((b) => b.category === 'shoes');
  assert.ok(pair && Math.abs(pair.w - 0.25) < 1e-9);
});

test('a kept box lists the other categories proposed for it', () => {
  const out = tidyBoxes([box(0.07, 0.61, 0.25, 0.19, 'shoes', 0.31), box(0.07, 0.61, 0.25, 0.19, 'accessory', 0.308), box(0.3, 0.1, 0.6, 0.8, 'dress', 0.39)]);
  const shoes = out.find((b) => b.category === 'shoes');
  assert.deepEqual(shoes.also, ['accessory']);
  assert.deepEqual(out.find((b) => b.category === 'dress').also, []);
});

test('an overlapping box with another guess is not an alternative for the same spot', () => {
  const out = tidyBoxes([box(0.2767, 0.0929, 0.6078, 0.8356, 'dress', 0.387), box(0.2137, 0.1009, 0.6779, 0.8223, 'top', 0.316)]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].also, []);
});
