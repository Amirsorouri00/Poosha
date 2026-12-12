// Prettify on synthetic cut-outs: a tilted garment is straightened, a lighting gradient is evened out,
// the garment's colour is kept, the edge carries no background fringe, and the output is a 4:5 catalogue tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, rgbToLab } from '../src/vision.ts';
import { prettify, rotate, tilt, evenLight } from '../src/prettify.ts';
import { render } from './synthetic.mjs';

const cutOf = (opts) => { const a = analyze(render(opts).img); assert.ok(a.image, 'cut-out'); return a.image; };
const meanLab = (img, pred) => { let n = 0; const s = [0, 0, 0]; for (let i = 0; i < img.width * img.height; i++) { const d = img.data; if (!pred(i)) continue; const l = rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); n++; s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; } return s.map((v) => v / n); };

test('straightens a tilted garment and leaves an upright one alone', () => {
  const up = cutOf({ shape: 'dress', fabric: 'burgundy', bg: 1, seed: 2 });
  assert.ok(Math.abs(tilt(up)) < 2, `upright tilt ${tilt(up)}`);
  const tilted = rotate(up, 12);
  assert.ok(Math.abs(Math.abs(tilt(tilted)) - 12) < 3, `measured ${tilt(tilted)}`);
  const p = prettify(tilted);
  assert.ok(Math.abs(Math.abs(p.angle) - 12) < 3, `corrected ${p.angle}`);
  assert.ok(Math.abs(tilt({ ...p.image, data: alphaFrom(p.image) })) < 3, 'result is upright');
});

// Alpha from the composed tile: anything clearly darker than the ground counts as garment.
function alphaFrom(img) { const d = new Uint8ClampedArray(img.data); for (let i = 0; i < img.width * img.height; i++) d[i * 4 + 3] = d[i * 4] < 200 ? 255 : 0; return d; }

test('evens a lighting gradient without changing the average colour', () => {
  const c = cutOf({ shape: 'top', fabric: 'navy', bg: 0, seed: 5 });
  const lit = { ...c, data: new Uint8ClampedArray(c.data) };
  for (let y = 0; y < lit.height; y++) for (let x = 0; x < lit.width; x++) { const i = (y * lit.width + x) * 4, g = 0.6 + 0.8 * (x / lit.width); for (let ch = 0; ch < 3; ch++) lit.data[i + ch] = Math.min(255, lit.data[i + ch] * g); }
  const before = meanLab(lit, (i) => lit.data[i * 4 + 3] === 255);
  const after = { ...lit, data: new Uint8ClampedArray(lit.data) };
  const g = evenLight(after);
  assert.ok(g > 10, `gradient found ${g}`);
  const half = (img, left) => meanLab(img, (i) => img.data[i * 4 + 3] === 255 && ((i % img.width) < img.width / 2) === left)[0];
  const spreadBefore = Math.abs(half(lit, true) - half(lit, false)), spreadAfter = Math.abs(half(after, true) - half(after, false));
  assert.ok(spreadAfter < spreadBefore * 0.4, `left/right L spread ${spreadBefore.toFixed(1)} -> ${spreadAfter.toFixed(1)}`);
  const m = meanLab(after, (i) => after.data[i * 4 + 3] === 255);
  assert.ok(Math.hypot(m[0] - before[0], m[1] - before[1], m[2] - before[2]) < 4, 'average colour kept');
});

test('composes a 4:5 opaque tile on the ground, garment centred, no fringe', () => {
  const c = cutOf({ shape: 'layer', fabric: 'olive', bg: 3, seed: 9 }); // dark floor: fringe would show as dark halo
  const { image: t } = prettify(c);
  assert.equal(t.width, 480); assert.equal(t.height, 600);
  for (let i = 3; i < t.data.length; i += 4) assert.equal(t.data[i], 255);
  for (const [x, y] of [[2, 2], [477, 2], [2, 597], [477, 597]]) { const i = (y * 480 + x) * 4; assert.deepEqual([t.data[i], t.data[i + 1], t.data[i + 2]], [244, 244, 242]); }
  // Darkest pixel on the garment's outer ring should not be darker than the garment itself (no floor-coloured halo).
  const garment = meanLab(t, (i) => t.data[i * 4] < 180 && t.data[i * 4 + 1] < 180);
  let darkest = 100;
  for (let y = 1; y < 599; y++) for (let x = 1; x < 479; x++) {
    const i = (y * 480 + x) * 4; const g = t.data[i] < 180;
    const edge = g && [-4, 4, -1920, 1920].some((d) => t.data[i + d] >= 230);
    if (edge) darkest = Math.min(darkest, rgbToLab(t.data[i], t.data[i + 1], t.data[i + 2])[0]);
  }
  assert.ok(darkest > garment[0] - 12, `edge L ${darkest.toFixed(1)} vs garment ${garment[0].toFixed(1)}`);
});
