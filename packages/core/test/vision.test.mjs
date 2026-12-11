import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, cutout } from '../src/vision.ts';
import { cases, render, CAT } from './synthetic.mjs';

test('vision on 30 synthetic photos: cut-out IoU, colour and category', () => {
  let iouSum = 0, colorOk = 0, catOk = 0, failed = 0;
  const rows = [];
  for (const c of cases()) {
    const { img, truth } = render(c);
    const a = analyze(img);
    if (!a.cutout.ok) { failed++; rows.push(`${c.shape}/${c.fabric}/bg${c.bg}: FAILED ${a.cutout.reason}`); continue; }
    let inter = 0, uni = 0;
    for (let i = 0; i < truth.length; i++) { const p = a.cutout.mask[i]; inter += p & truth[i]; uni += p | truth[i]; }
    const iou = inter / uni; iouSum += iou;
    if (iou < 0.8) assert.ok(a.cutout.confidence < 0.5, `${c.shape}/${c.fabric}/bg${c.bg}: a bad cut-out must say it is unsure`);
    if (a.color === c.fabric) colorOk++;
    if (a.category === CAT[c.shape]) catOk++;
    rows.push(`${c.shape}/${c.fabric}/bg${c.bg}: iou ${iou.toFixed(2)} colour ${a.color} cat ${a.category} (${a.categoryConfidence.toFixed(2)})`);
  }
  const n = 30, ok = n - failed;
  const summary = { cutoutOk: ok, meanIoU: +(iouSum / Math.max(1, ok)).toFixed(3), colour: colorOk, category: catOk };
  console.log(rows.join('\n') + '\n' + JSON.stringify(summary));
  assert.ok(ok >= 28, 'cut-out succeeds on plain backgrounds');
  assert.ok(summary.meanIoU >= 0.9, 'cut-out matches the garment');
  assert.ok(colorOk >= 26, 'colour named correctly');
  assert.ok(catOk >= 21, 'category guess right in most cases');
});

test('busy background is refused honestly', () => {
  const W = 200, H = 200, data = new Uint8ClampedArray(W * H * 4);
  let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 255;
  for (let i = 0; i < W * H; i++) { data[i * 4] = r(); data[i * 4 + 1] = r(); data[i * 4 + 2] = r(); data[i * 4 + 3] = 255; }
  const c = cutout({ width: W, height: H, data });
  assert.equal(c.ok, false);
  assert.ok(c.reason);
});
