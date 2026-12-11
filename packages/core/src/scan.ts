// Closet video scan: the user films garments one after another; every sampled frame is analysed on the
// device, unusable frames (no clear garment, cut off at the edge, blurred) are dropped, frames of the same
// garment are grouped by shape and colour, and the sharpest, most confident frame of each group goes to
// review. Classical processing only, like vision.ts; nothing leaves the device.

import { analyze, dominantColor, rgbToLab, type Analysis, type Rgba } from './vision.ts';

const G = 10; // shape signature grid

export interface ScanFrame {
  t: number; // seconds into the video
  analysis: Analysis;
  shape: Float32Array; // G×G mask occupancy inside the bounding box
  lab: [number, number, number]; // garment colour
  aspect: number; // bbox h / w
  sharp: number; // 0..1
  score: number; // 0..1, higher is a better picture of the garment
}

export interface Skip { t: number; why: 'none' | 'edge' | 'small' | 'unsure' }

/** Variance of the Laplacian of luminance inside the garment, squashed to 0..1 (1 = crisp). */
function sharpness(img: Rgba, mask: Uint8Array, b: { x: number; y: number; w: number; h: number }): number {
  const { width: W, data } = img;
  const L = (i: number) => 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  let n = 0, s = 0, s2 = 0;
  const step = Math.max(1, Math.floor(Math.sqrt((b.w * b.h) / 12000)));
  for (let y = b.y + 1; y < b.y + b.h - 1; y += step) for (let x = b.x + 1; x < b.x + b.w - 1; x += step) {
    const i = y * W + x;
    if (!mask[i]) continue;
    const v = 4 * L(i) - L(i - 1) - L(i + 1) - L(i - W) - L(i + W);
    n++; s += v; s2 += v * v;
  }
  if (n < 20) return 0;
  const variance = s2 / n - (s / n) ** 2;
  return variance / (variance + 150);
}

/** Analyses one frame. Returns a ScanFrame, or why the frame was skipped. */
export function scanFrame(img: Rgba, t: number): ScanFrame | Skip {
  const a = analyze(img);
  const c = a.cutout;
  if (!c.ok) return { t, why: 'none' };
  const { x, y, w, h } = c.bbox;
  const m = 2;
  if (x <= m || y <= m || x + w >= img.width - m || y + h >= img.height - m) return { t, why: 'edge' };
  if (c.fg < 0.05) return { t, why: 'small' };
  if (c.confidence < 0.45) return { t, why: 'unsure' };
  const shape = new Float32Array(G * G), cnt = new Float32Array(G * G);
  for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) {
    const k = Math.min(G - 1, Math.floor(((py - y) / h) * G)) * G + Math.min(G - 1, Math.floor(((px - x) / w) * G));
    cnt[k]++; shape[k] += c.mask[py * img.width + px];
  }
  for (let k = 0; k < shape.length; k++) shape[k] /= Math.max(1, cnt[k]);
  const lab = dominantColor(img, c.mask).lab as [number, number, number];
  const sharp = sharpness(img, c.mask, c.bbox);
  const cx = (x + w / 2) / img.width - 0.5, cy = (y + h / 2) / img.height - 0.5;
  const centred = 1 - Math.min(1, Math.hypot(cx, cy) * 1.5);
  const score = c.confidence * (0.35 + 0.65 * sharp) * (0.7 + 0.3 * centred) * Math.min(1, c.fg / 0.12);
  return { t, analysis: a, shape, lab, aspect: h / w, sharp, score };
}

export const isFrame = (f: ScanFrame | Skip): f is ScanFrame => 'analysis' in f;

const shapeDist = (a: Float32Array, b: Float32Array) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
const labDist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface ScanGroup { best: ScanFrame; frames: number; first: number; last: number; times: number[] }

/**
 * Groups frames of the same garment (same category, close shape, aspect and colour; a garment shown again
 * later joins its earlier group) and keeps groups seen in at least `minFrames` frames, in order of first sight.
 * Sharpness is a ranking signal within a group, not an absolute threshold.
 */
export function groupFrames(frames: ScanFrame[], minFrames = 2): ScanGroup[] {
  const groups: (ScanGroup & { ref: ScanFrame })[] = [];
  for (const f of [...frames].sort((a, b) => a.t - b.t)) {
    let bestG: (typeof groups)[number] | undefined, bestD = Infinity;
    for (const g of groups) {
      const r = g.ref;
      if (r.analysis.category !== f.analysis.category) continue;
      const ds = shapeDist(r.shape, f.shape), dc = labDist(r.lab, f.lab), da = Math.abs(Math.log(r.aspect / f.aspect));
      if (ds > 0.16 || dc > 14 || da > 0.2) continue;
      const d = ds / 0.16 + dc / 14 + da / 0.2;
      if (d < bestD) { bestD = d; bestG = g; }
    }
    if (bestG) {
      bestG.frames++; bestG.last = f.t; bestG.times.push(f.t);
      if (f.score > bestG.best.score) bestG.best = f;
    } else groups.push({ best: f, ref: f, frames: 1, first: f.t, last: f.t, times: [f.t] });
  }
  // A short, similar-coloured group in the middle of a longer group's continuous run (frames of the longer one
  // just before and just after it) is a misread of that garment: motion blur, a fold. Gaps over `gap` seconds break a run.
  const gap = 1.5;
  const near = (ts: number[], lo: number, hi: number) => ts.some((t) => t >= lo && t <= hi);
  const nested = (g: ScanGroup) => groups.some((h) => h !== g && h.frames >= 2 * g.frames && labDist(h.best.lab, g.best.lab) < 20 && near(h.times, g.first - gap, g.first) && near(h.times, g.last, g.last + gap));
  return groups.filter((g) => g.frames >= minFrames && !nested(g)).map(({ best, frames, first, last, times }) => ({ best, frames, first, last, times }));
}

/** Times (seconds) to sample from a video of `duration` seconds: `fps` per second, at most `max` frames. */
export function sampleTimes(duration: number, fps = 2, max = 120): number[] {
  if (!(duration > 0)) return [0];
  const n = Math.max(1, Math.min(max, Math.floor(duration * fps)));
  return Array.from({ length: n }, (_, i) => +(((i + 0.5) * duration) / n).toFixed(3));
}

export { rgbToLab };
