// Closet video scan on a synthetic "video": garments held up one after another with hand jitter,
// empty frames between them, a garment sliding out of frame, a blurred frame, and one garment shown twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupFrames, isFrame, sampleTimes, scanFrame } from '../src/scan.ts';
import { render, CAT } from './synthetic.mjs';

const blur = (img, r) => {
  const { width: W, height: H, data } = img; const o = new Uint8ClampedArray(data);
  for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let k = -r; k <= r; k++) s += data[((y + k) * W + x + k) * 4 + c]; o[(y * W + x) * 4 + c] = s / (2 * r + 1);
  }
  return { width: W, height: H, data: o };
};

function video() {
  const items = [
    { shape: 'layer', fabric: 'navy', bg: 1 }, { shape: 'bottom', fabric: 'denim', bg: 0 },
    { shape: 'dress', fabric: 'burgundy', bg: 1 }, { shape: 'shoes', fabric: 'black', bg: 0 },
    { shape: 'top', fabric: 'beige', bg: 1 }, { shape: 'layer', fabric: 'navy', bg: 1 }, // the blazer again
  ];
  const frames = []; let t = 0, seed = 1;
  for (const [n, it] of items.entries()) {
    frames.push({ t: t++, img: render({ ...it, seed: seed++, dx: 5 }).img, kind: 'empty' });
    frames.push({ t: t++, img: render({ ...it, seed: seed++, dx: 0.42 }).img, kind: 'entering' });
    for (let k = 0; k < 5; k++) {
      const j = { dx: Math.sin(k * 1.7 + n) * 0.025, dy: Math.cos(k * 1.3 + n) * 0.02, scale: 0.92 + 0.04 * Math.sin(k + n) };
      const img = render({ ...it, seed: seed++, ...j }).img;
      frames.push({ t: t++, img: k === 2 ? blur(img, 4) : img, kind: k === 2 ? 'blur' : 'held', item: n });
    }
  }
  return frames;
}

test('video scan picks one sharp frame per distinct garment', () => {
  const v = video();
  const res = v.map((f) => ({ f, r: scanFrame(f.img, f.t) }));
  const skipped = res.filter((x) => !isFrame(x.r));
  assert.ok(res.filter((x) => x.f.kind === 'empty').every((x) => !isFrame(x.r)), 'empty frames are skipped');
  assert.ok(res.filter((x) => x.f.kind === 'entering').every((x) => !isFrame(x.r)), 'garments cut off at the edge are skipped');
  const groups = groupFrames(res.map((x) => x.r).filter(isFrame));
  const kind = (g) => v.find((f) => f.t === g.best.t);
  console.log(groups.map((g) => `${g.best.analysis.category}/${g.best.analysis.color} frames ${g.frames} best t${g.best.t} (${kind(g).kind}) sharp ${g.best.sharp.toFixed(2)}`).join('\n'), `\nskipped ${skipped.length}/${v.length}`);
  assert.equal(groups.length, 5, 'five distinct garments; the blazer shown twice is one');
  assert.deepEqual(groups.map((g) => g.best.analysis.category), ['layer', 'bottom', 'dress', 'shoes', 'top'].map((s) => CAT[s]));
  assert.ok(groups.every((g) => kind(g).kind === 'held'), 'the chosen frame is never the blurred one');
  assert.ok(groups[0].frames >= 8, 'both appearances of the blazer joined one group');
});

test('grouping: a garment shown at the start and end does not hide the ones in between; a misread inside a run is dropped', () => {
  const shape = (v) => new Float32Array(100).fill(v);
  const fr = (t, category, l, sh = 0.6) => ({ t, analysis: { category }, shape: shape(sh), lab: [l, 0, 0], aspect: 1.2, sharp: 0.9, score: 0.9 });
  const frames = [];
  for (let t = 1; t <= 3; t += 0.5) frames.push(fr(t, 'layer', 20));
  for (let t = 4.5; t <= 6; t += 0.5) frames.push(fr(t, 'bottom', 45, 0.5));
  for (let t = 7.5; t <= 10; t += 0.5) frames.push(fr(t, 'layer', 20));
  frames.push(fr(8.6, 'dress', 22, 0.55), fr(8.8, 'dress', 22, 0.55)); // two blurred misreads mid-run
  const g = groupFrames(frames);
  assert.deepEqual(g.map((x) => x.best.analysis.category), ['layer', 'bottom']);
});

test('sample times', () => {
  assert.deepEqual(sampleTimes(2, 2), [0.25, 0.75, 1.25, 1.75]);
  assert.equal(sampleTimes(600).length, 120);
  assert.deepEqual(sampleTimes(0), [0]);
});
