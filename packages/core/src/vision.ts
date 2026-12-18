// On-device garment photo processing for web (canvas) and mobile (decoded PNG): background removal,
// dominant colour, and a shape-based category guess. Classical image processing only: no model weights,
// no network. Works best on a garment laid flat or hung against a plain-ish background; when the background
// is too busy it says so instead of returning a bad cut-out. Category from shape is a guess the user confirms.

import { COLORS, type Category } from './index.ts';

export interface Rgba { width: number; height: number; data: Uint8ClampedArray | Uint8Array }

export interface Cutout {
  ok: boolean;
  reason?: string; // Persian, when ok is false
  mask: Uint8Array; // 1 = garment, full image size
  bbox: { x: number; y: number; w: number; h: number };
  fg: number; // foreground fraction of the image
  confidence: number; // 0..1
}

export interface Analysis {
  cutout: Cutout;
  image: Rgba | null; // cropped RGBA with transparent background (null when cut-out failed)
  color: string; // key of COLORS
  colorShare: number;
  category: Category;
  categoryConfidence: number; // 0..1; below 0.6 the review screen asks the user to check
}

// ---------- colour science ----------
type Lab = [number, number, number];
const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const hexLab = (h: string): Lab => rgbToLab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

function kmeans(points: Lab[], k: number, iters = 8): { c: Lab; n: number }[] {
  if (!points.length) return [];
  const cs: Lab[] = [points[0]];
  while (cs.length < k) { // farthest-point init, deterministic
    let best = points[0], bd = -1;
    for (const p of points) { const d = Math.min(...cs.map((c) => d2(p, c))); if (d > bd) { bd = d; best = p; } }
    if (bd <= 1) break;
    cs.push(best);
  }
  let n = cs.map(() => 0);
  for (let it = 0; it < iters; it++) {
    const sum = cs.map(() => [0, 0, 0]); n = cs.map(() => 0);
    for (const p of points) {
      let j = 0, bd = Infinity;
      for (let i = 0; i < cs.length; i++) { const d = d2(p, cs[i]); if (d < bd) { bd = d; j = i; } }
      sum[j][0] += p[0]; sum[j][1] += p[1]; sum[j][2] += p[2]; n[j]++;
    }
    for (let i = 0; i < cs.length; i++) if (n[i]) cs[i] = [sum[i][0] / n[i], sum[i][1] / n[i], sum[i][2] / n[i]];
  }
  return cs.map((c, i) => ({ c, n: n[i] })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
}

// ---------- background removal ----------
export function cutout(img: Rgba): Cutout {
  const { width: W, height: H, data } = img;
  const N = W * H;
  const lab: Lab[] = new Array(N);
  for (let i = 0; i < N; i++) lab[i] = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const fail = (reason: string): Cutout => ({ ok: false, reason, mask: new Uint8Array(N).fill(1), bbox: { x: 0, y: 0, w: W, h: H }, fg: 1, confidence: 0 });

  // Background model: clusters of a 3-pixel border ring.
  const ring: Lab[] = [];
  const step = Math.max(1, Math.floor((W + H) / 400));
  for (let b = 0; b < 3; b++) {
    for (let x = 0; x < W; x += step) { ring.push(lab[b * W + x], lab[(H - 1 - b) * W + x]); }
    for (let y = 0; y < H; y += step) { ring.push(lab[y * W + b], lab[y * W + W - 1 - b]); }
  }
  const bg = kmeans(ring, 4).filter((c) => c.n > ring.length * 0.04).map((c) => c.c);
  const nearest = (p: Lab) => { let m = Infinity, b = bg[0]; for (const c of bg) { const d = d2(p, c); if (d < m) { m = d; b = c; } } return b; };
  const near = (p: Lab) => Math.sqrt(d2(p, nearest(p)));
  // A cast shadow is the background, darker by a little, with about the same hue.
  const shadowLike = (p: Lab) => { const c = nearest(p), dL = c[0] - p[0]; return dL > 1 && dL < 18 && Math.hypot(c[1] - p[1], c[2] - p[2]) < 4 + dL * 0.25; };
  const ringDist = ring.map(near).sort((a, b) => a - b);
  const spread = ringDist[Math.floor(ringDist.length * 0.9)];
  if (spread > 22) return fail('پس‌زمینه شلوغ است؛ لباس را روی یک سطح ساده بگذار.');
  const T = Math.max(9, spread * 1.8 + 4);

  // Flood fill from the border over background-like pixels, also following small local steps (soft shadows, gradients).
  const isBg = new Uint8Array(N);
  const stack: number[] = [];
  const dist = new Float32Array(N);
  for (let i = 0; i < N; i++) dist[i] = near(lab[i]);
  const push = (i: number) => { if (!isBg[i] && dist[i] < T) { isBg[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop()!, x = i % W, y = (i - x) / W;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of nb) {
      if (j < 0 || isBg[j]) continue;
      if (dist[j] < T || shadowLike(lab[j])) { isBg[j] = 1; stack.push(j); }
    }
  }

  // Keep the main component(s); enclosed background-coloured holes stay garment except large ones (bag handles, trouser gaps reach the border anyway).
  const mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) mask[i] = isBg[i] ? 0 : 1;
  const comp = new Int32Array(N).fill(-1);
  const sizes: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!mask[i] || comp[i] >= 0) continue;
    const id = sizes.length; let n = 0; stack.push(i); comp[i] = id;
    while (stack.length) {
      const k = stack.pop()!; n++;
      const x = k % W, y = (k - x) / W;
      for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, y > 0 ? k - W : -1, y < H - 1 ? k + W : -1]) if (j >= 0 && mask[j] && comp[j] < 0) { comp[j] = id; stack.push(j); }
    }
    sizes.push(n);
  }
  if (!sizes.length) return fail('لباسی در عکس پیدا نشد.');
  const biggest = Math.max(...sizes);
  const keep = sizes.map((n) => n >= biggest * 0.15); // pairs of shoes, separated sleeves
  let minX = W, minY = H, maxX = 0, maxY = 0, fgN = 0;
  for (let i = 0; i < N; i++) {
    if (mask[i] && !keep[comp[i]]) mask[i] = 0;
    if (mask[i]) { fgN++; const x = i % W, y = (i - x) / W; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const fg = fgN / N;
  if (fg < 0.03) return fail('لباس از پس‌زمینه جدا نشد؛ روی سطحی با رنگ متفاوت و کمی نزدیک‌تر عکس بگیر.');
  if (fg > 0.93) return fail('لبه‌ی لباس پیدا نشد؛ کمی دورتر و روی سطح ساده عکس بگیر.');
  const touches = (minX === 0 ? 1 : 0) + (minY === 0 ? 1 : 0) + (maxX === W - 1 ? 1 : 0) + (maxY === H - 1 ? 1 : 0);
  // Low contrast (white shirt on a pale table): the garment's own colour sits close to the background, so the edge is a guess.
  const pts: Lab[] = [];
  for (let i = 0; i < N; i += 7) if (mask[i]) pts.push(lab[i]);
  const body = kmeans(pts, 2)[0]?.c ?? [50, 0, 0] as Lab;
  const contrast = near(body) / T;
  const confidence = Math.max(0, Math.min(1, 1 - spread / 30 - touches * 0.2 - (fg > 0.8 ? 0.2 : 0) - (contrast < 2.2 ? 0.6 : 0)));
  return { ok: true, mask, bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }, fg, confidence };
}

/** Crop to the garment with padding; background becomes transparent with a 1px soft edge. */
export function applyCutout(img: Rgba, c: Cutout, pad = 0.06): Rgba {
  const { width: W, data } = img;
  const p = Math.round(Math.max(c.bbox.w, c.bbox.h) * pad);
  const x0 = Math.max(0, c.bbox.x - p), y0 = Math.max(0, c.bbox.y - p);
  const x1 = Math.min(W, c.bbox.x + c.bbox.w + p), y1 = Math.min(img.height, c.bbox.y + c.bbox.h + p);
  const w = x1 - x0, h = y1 - y0;
  const out = new Uint8ClampedArray(w * h * 4);
  const m = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= img.height ? 0 : c.mask[y * W + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x + x0, sy = y + y0, si = (sy * W + sx) * 4, di = (y * w + x) * 4;
    let a = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += m(sx + dx, sy + dy);
    out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2];
    out[di + 3] = m(sx, sy) ? Math.round(255 * Math.min(1, a / 6)) : Math.round(255 * Math.max(0, a - 4) / 9);
  }
  return { width: w, height: h, data: out };
}

// ---------- colour ----------
const PALETTE = Object.entries(COLORS).map(([k, v]) => ({ k, lab: hexLab(v.hex) }));
// Extra anchors so real fabrics land on the right name (lighter navy, washed denim, camel, khaki...).
const ANCHORS: { k: string; lab: Lab }[] = [
  ['navy', '#2B3550'], ['navy', '#18213A'], ['denim', '#5A7AA6'], ['denim', '#2F4A6E'], ['beige', '#C8AE88'], ['beige', '#BFA27A'],
  ['beige', '#C4B6A6'], ['beige', '#A89584'], // taupe / greige (b* about 10): called beige; true greys stay below b* 5
  ['brown', '#8A5A3A'], ['olive', '#7A7A4A'], ['grey', '#B5B5B5'], ['grey', '#5E5E60'], ['black', '#2E2E30'], ['white', '#E9E9E6'], ['cream', '#E4D9C2'],
].map(([k, h]) => ({ k, lab: hexLab(h) }));

export function nameColor(l: Lab): string {
  let best = 'black', bd = Infinity;
  for (const p of [...PALETTE, ...ANCHORS]) { const d = d2(l, p.lab); if (d < bd) { bd = d; best = p.k; } }
  return best;
}

export function dominantColor(img: Rgba, mask?: Uint8Array): { color: string; share: number; lab: Lab } {
  const pts: Lab[] = [];
  const { width: W, height: H, data } = img;
  const stride = Math.max(1, Math.floor(Math.sqrt((W * H) / 6000)));
  for (let y = 1; y < H - 1; y += stride) for (let x = 1; x < W - 1; x += stride) {
    const i = y * W + x;
    const inside = mask ? mask[i] && mask[i - 1] && mask[i + 1] && mask[i - W] && mask[i + W] : data[i * 4 + 3] > 200;
    if (inside) pts.push(rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
  }
  const cl = kmeans(pts, 3);
  if (!cl.length) return { color: 'grey', share: 0, lab: [50, 0, 0] };
  // Merge clusters that name the same colour (shading of one fabric).
  const by: Record<string, { n: number; lab: Lab }> = {};
  for (const c of cl) { const k = nameColor(c.c); (by[k] ??= { n: 0, lab: c.c }).n += c.n; }
  const [color, v] = Object.entries(by).sort((a, b) => b[1].n - a[1].n)[0];
  return { color, share: v.n / pts.length, lab: v.lab };
}

/**
 * Colour of the garment in a box when the cut-out failed (beige on a light floor): the background is estimated from the
 * crop's edge, pixels close to it are ignored, and the box centre counts most (that is where its garment is; a
 * neighbouring piece reaches only into the edges). null when too little differs from the background.
 */
export function boxColor(img: Rgba): { color: string; share: number; ranked: { color: string; share: number }[] } | null {
  const { width: W, height: H, data } = img;
  const at = (x: number, y: number): Lab => { const i = (y * W + x) * 4; return rgbToLab(data[i], data[i + 1], data[i + 2]); };
  const edge: Lab[] = [];
  const e = Math.max(1, Math.round(Math.min(W, H) * 0.04)), step = Math.max(1, Math.floor((W + H) / 400));
  for (let x = 0; x < W; x += step) for (let y = 0; y < e; y++) { edge.push(at(x, y)); edge.push(at(x, H - 1 - y)); }
  for (let y = 0; y < H; y += step) for (let x = 0; x < e; x++) { edge.push(at(x, y)); edge.push(at(W - 1 - x, y)); }
  const bgs = kmeans(edge, 2).filter((c) => c.n >= edge.length * 0.25).map((c) => c.c); // the floor, maybe a second surface
  const stride = Math.max(1, Math.floor(Math.sqrt((W * H) / 6000)));
  const pts: Lab[] = [], wts: number[] = [];
  let all = 0;
  for (let y = 0; y < H; y += stride) for (let x = 0; x < W; x += stride) {
    all++;
    const l = at(x, y);
    if (bgs.some((b) => d2(l, b) < 12 ** 2)) continue;
    const dx = (x / W - 0.5) / 0.3, dy = (y / H - 0.5) / 0.3;
    pts.push(l);
    wts.push(Math.exp(-(dx * dx + dy * dy) / 2));
  }
  if (pts.length < all * 0.08) return null;
  const cl = kmeans(pts, 3);
  const by: Record<string, number> = {};
  for (const [i, p] of pts.entries()) {
    let best = 0, bd = Infinity;
    for (const [k, c] of cl.entries()) { const d = d2(p, c.c); if (d < bd) { bd = d; best = k; } }
    const k = nameColor(cl[best].c);
    by[k] = (by[k] ?? 0) + wts[i];
  }
  const total = Object.values(by).reduce((x, y) => x + y, 0);
  const ranked = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([color, w]) => ({ color, share: w / total }));
  return { ...ranked[0], ranked };
}

// ---------- category from silhouette ----------
export function guessCategory(c: Cutout, W: number): { category: Category; confidence: number; features: Record<string, number> } {
  const { x, y, w, h } = c.bbox;
  const at = (xx: number, yy: number) => c.mask[(y + yy) * W + x + xx];
  const rowWidth = (fy: number) => { const yy = Math.min(h - 1, Math.floor(fy * h)); let n = 0; for (let xx = 0; xx < w; xx++) n += at(xx, yy); return n / w; };
  // Does the lower part split into two columns (trouser legs / two shoes)?
  // Number of separate garment runs across a row, and whether there are exactly two split near the centre.
  const runsAt = (fy: number) => {
    const yy = Math.min(h - 1, Math.floor(fy * h)); const rs: [number, number][] = []; let start = -1;
    for (let xx = 0; xx <= w; xx++) { const v = xx < w && at(xx, yy); if (v && start < 0) start = xx; if (!v && start >= 0) { if (xx - start > w * 0.04) rs.push([start, xx]); start = -1; } }
    return rs;
  };
  const gapAt = (fy: number) => runsAt(fy).length;
  const centralPair = (fy: number) => { const r = runsAt(fy); if (r.length !== 2) return 0; const mid = (r[0][1] + r[1][0]) / 2 / w; return mid > 0.35 && mid < 0.65 ? 1 : 0; };
  let fill = 0; for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) fill += at(xx, yy);
  const F = {
    aspect: h / w, fill: fill / (w * h),
    top: (rowWidth(0.08) + rowWidth(0.15)) / 2, upper: (rowWidth(0.25) + rowWidth(0.32)) / 2, mid: rowWidth(0.5), low: (rowWidth(0.8) + rowWidth(0.92)) / 2,
    legs: centralPair(0.75) + centralPair(0.9), sleevesApart: gapAt(0.7) >= 3 ? 1 : 0, shoesGap: gapAt(0.5) >= 2 ? 1 : 0,
  };
  const score: Record<Category, number> = { top: 0, bottom: 0, dress: 0, layer: 0, shoes: 0, bag: 0, accessory: 0 };
  // shoes: wide and low, or a pair side by side
  score.shoes += (F.aspect < 0.75 ? 2 : F.aspect < 0.95 && F.shoesGap ? 1.5 : 0) + (F.low > F.top + 0.25 ? 1 : 0);
  // trousers: two legs at the bottom, narrow-ish top band without sleeves
  score.bottom += F.legs * 1.4 + (F.aspect > 1.3 ? 0.6 : 0) + (F.top > 0.75 && F.upper > 0.6 ? 0.4 : 0);
  // skirt: widens downward, short
  if (!F.legs && F.low > F.top + 0.2 && F.aspect < 1.4 && F.aspect > 0.7 && F.upper < 0.9) score.bottom += 1.6;
  // dress: long, single piece, widens to the hem
  score.dress += (F.aspect > 1.45 ? 1.2 : 0) + (F.low > F.mid + 0.08 ? 1 : 0) + (F.legs ? -2 : 0) + (F.upper < 0.75 ? 0.4 : 0);
  // tops and jackets: sleeves make the upper band much wider than the body
  const sleeves = F.upper - F.low > 0.18 || (F.upper > 0.85 && F.mid < 0.75) || F.sleevesApart > 0;
  score.top += (sleeves ? 1.8 : 0) + (F.aspect < 1.25 ? 0.6 : 0) + (F.legs ? -2 : 0);
  score.layer += (sleeves ? 1.4 : 0) + (F.aspect >= 1.15 ? 1 : 0) + (F.legs ? -2 : 0);
  // bag: compact block with a handle (sparse top band)
  score.bag += (F.aspect > 0.7 && F.aspect < 1.4 && F.top < 0.45 && F.low > 0.8 ? 2.2 : 0);
  score.accessory += F.fill < 0.35 ? 1 : 0;
  const ranked = (Object.entries(score) as [Category, number][]).sort((a, b) => b[1] - a[1]);
  const [best, s1] = ranked[0], s2 = ranked[1][1];
  const confidence = Math.max(0, Math.min(1, s1 <= 0 ? 0 : (s1 - s2) / 2 + 0.35 * Math.min(1, s1 / 2.5)));
  return { category: s1 <= 0 ? 'top' : best, confidence, features: F };
}

export function analyze(img: Rgba): Analysis {
  const c = cutout(img);
  if (!c.ok) {
    const dc = boxColor(img) ?? dominantColor(img);
    return { cutout: c, image: null, color: dc.color, colorShare: dc.share, category: 'top', categoryConfidence: 0 };
  }
  const dc = dominantColor(img, c.mask);
  const g = guessCategory(c, img.width);
  return { cutout: c, image: applyCutout(img, c), color: dc.color, colorShare: dc.share, category: g.category, categoryConfidence: g.confidence };
}

/**
 * A cut-out from a mask made elsewhere (Apple's subject lift on the phone): 1 where alpha >= 128. Not ok when the mask
 * is (almost) empty or covers (almost) everything.
 */
export function cutoutFromAlpha(alpha: Uint8Array, W: number, H: number): Cutout {
  const N = W * H, mask = new Uint8Array(N);
  let n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < N; i++) {
    if (alpha[i] < 128) continue;
    mask[i] = 1; n++;
    const x = i % W, y = (i / W) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const fg = n / N;
  if (fg < 0.02 || fg > 0.98)
    return { ok: false, reason: 'لباس از پس‌زمینه جدا نشد.', mask: new Uint8Array(N).fill(1), bbox: { x: 0, y: 0, w: W, h: H }, fg: 1, confidence: 0 };
  return { ok: true, mask, bbox: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, fg, confidence: 0.9 };
}

/**
 * A2's mask of one piece (size x size probabilities 0-255, for a crop stretched to a square) brought to the crop's
 * W x H, and combined with a whole-photo cut-out when there is one: Apple's lift has sharp edges but keeps every subject
 * (the dress reaching into the jacket's crop), A2 knows which piece the crop is about but is coarse. The lift's pixels
 * are kept where A2 agrees; when that keeps under half of A2's piece the lift missed it, and A2 alone is used.
 */
export function pieceCutout(a2: Uint8Array, size: number, W: number, H: number, lift?: Cutout | null): Cutout {
  const own = new Uint8Array(W * H);
  let nOwn = 0;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(size - 1, Math.max(0, ((y + 0.5) * size) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(size - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(size - 1, Math.max(0, ((x + 0.5) * size) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(size - 1, x0 + 1), tx = fx - x0;
      const v = (a2[y0 * size + x0] * (1 - tx) + a2[y0 * size + x1] * tx) * (1 - ty) + (a2[y1 * size + x0] * (1 - tx) + a2[y1 * size + x1] * tx) * ty;
      if (v >= 128) { own[y * W + x] = 255; nOwn++; }
    }
  }
  if (lift?.ok) {
    const both = new Uint8Array(W * H);
    let n = 0;
    for (let i = 0; i < W * H; i++) if (own[i] && lift.mask[i]) { both[i] = 255; n++; }
    if (n >= 0.5 * nOwn) return cutoutFromAlpha(both, W, H);
  }
  return cutoutFromAlpha(own, W, H);
}

/** analyze() with a cut-out that is already known. */
export function analyzeWith(img: Rgba, c: Cutout): Analysis {
  const dc = dominantColor(img, c.mask);
  const g = guessCategory(c, img.width);
  return { cutout: c, image: applyCutout(img, c), color: dc.color, colorShare: dc.share, category: g.category, categoryConfidence: g.confidence };
}

/** Colours under a mask, ranked by share (black straps vs a beige insole: both listed). */
export function maskColors(img: Rgba, mask: Uint8Array): { color: string; share: number }[] {
  const { width: W, height: H, data } = img;
  const stride = Math.max(1, Math.floor(Math.sqrt((W * H) / 6000)));
  const pts: Lab[] = [];
  for (let y = 0; y < H; y += stride) for (let x = 0; x < W; x += stride) {
    const i = y * W + x;
    if (mask[i]) pts.push(rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
  }
  if (!pts.length) return [];
  const cl = kmeans(pts, 3);
  const by: Record<string, number> = {};
  for (const p of pts) {
    let best = 0, bd = Infinity;
    for (const [k, c] of cl.entries()) { const d = d2(p, c.c); if (d < bd) { bd = d; best = k; } }
    const k = nameColor(cl[best].c);
    by[k] = (by[k] ?? 0) + 1;
  }
  return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([color, n]) => ({ color, share: n / pts.length }));
}

/** Default Persian name from category + colour, e.g. «بالاتنه سرمه‌ای». */
export const NOUN: Record<Category, string> = { top: 'بالاتنه', bottom: 'شلوار', dress: 'پیراهن بلند', layer: 'کت', shoes: 'کفش', bag: 'کیف', accessory: 'اکسسوری' };
export const draftName = (cat: Category, color: string, detail?: string) =>
  `${cat === 'shoes' && detail === 'sandals' ? 'صندل' : NOUN[cat]} ${COLORS[color]?.label ?? ''}`.trim();
