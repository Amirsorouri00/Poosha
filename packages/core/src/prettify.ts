// Prettify on the device: turns a garment cut-out (transparent background, from vision.ts) into a clean,
// catalogue-style picture. Classical image processing, no model weights, no network:
//   1. straighten: rotate so the garment's main axis is upright (only small tilts, 2–20°),
//   2. even lighting: remove the brightness gradient across the garment (keeps its average colour),
//   3. clean edges: replace background colour bleeding into the soft edge with the garment's own colour,
//   4. compose: centre on a light 4:5 ground with a soft contact shadow.
// It cannot redraw creases or hidden parts; the user can always keep the plain cut-out or the original photo.

import type { Rgba } from './vision.ts';

export interface PrettifyOptions { width?: number; height?: number; ground?: [number, number, number]; fill?: number; shadow?: number }
export interface Prettified { image: Rgba; angle: number; gradient: number }

/** Tilt (degrees) of the alpha mask's main axis from the nearest of upright / level. */
export function tilt(img: Rgba): number {
  const { width: W, height: H, data } = img;
  let n = 0, mx = 0, my = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = data[(y * W + x) * 4 + 3] / 255; if (a > 0.5) { n++; mx += x; my += y; } }
  if (n < 50) return 0;
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 127) { const dx = x - mx, dy = y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const theta = (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI; // main axis vs the x axis
  const toAxis = (d: number) => { const r = ((d % 90) + 90) % 90; return r > 45 ? r - 90 : r; };
  // An elongated shape tells its axis; a near-round one (moments almost equal) does not.
  const ecc = Math.sqrt((sxx - syy) ** 2 + 4 * sxy * sxy) / (sxx + syy);
  return ecc < 0.12 ? 0 : toAxis(theta);
}

/** Rotates an RGBA image by `deg` (counter-clockwise positive in image space), expanding the canvas. */
export function rotate(img: Rgba, deg: number): Rgba {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const { width: W, height: H, data } = img;
  const w = Math.ceil(Math.abs(W * c) + Math.abs(H * s)), h = Math.ceil(Math.abs(W * s) + Math.abs(H * c));
  const out = new Uint8ClampedArray(w * h * 4);
  const cx = W / 2, cy = H / 2, ox = w / 2, oy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - ox, dy = y + 0.5 - oy;
    const sx = c * dx + s * dy + cx - 0.5, sy = -s * dx + c * dy + cy - 0.5;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    if (x0 < -1 || y0 < -1 || x0 >= W || y0 >= H) continue;
    const o = (y * w + x) * 4;
    let A = 0; const acc = [0, 0, 0];
    for (const [px, py, wt] of [[x0, y0, (1 - fx) * (1 - fy)], [x0 + 1, y0, fx * (1 - fy)], [x0, y0 + 1, (1 - fx) * fy], [x0 + 1, y0 + 1, fx * fy]] as const) {
      if (px < 0 || py < 0 || px >= W || py >= H || wt === 0) continue;
      const i = (py * W + px) * 4, a = data[i + 3] * wt;
      A += a; acc[0] += data[i] * a; acc[1] += data[i + 1] * a; acc[2] += data[i + 2] * a;
    }
    if (A > 0) { out[o] = acc[0] / A; out[o + 1] = acc[1] / A; out[o + 2] = acc[2] / A; out[o + 3] = Math.min(255, A); }
  }
  return { width: w, height: h, data: out };
}

const lum = (d: ArrayLike<number>, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Removes a linear brightness gradient across the garment; returns the gradient's size (levels across the item). */
export function evenLight(img: Rgba, strength = 0.85): number {
  const { width: W, height: H, data } = img;
  // Least squares L = a + b·u + c·v over opaque pixels (u, v in -0.5..0.5).
  let n = 0, su = 0, sv = 0, sl = 0, suu = 0, svv = 0, suv = 0, sul = 0, svl = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4; if (data[i + 3] < 250) continue;
    const u = x / W - 0.5, v = y / H - 0.5, l = lum(data, i);
    n++; su += u; sv += v; sl += l; suu += u * u; svv += v * v; suv += u * v; sul += u * l; svl += v * l;
  }
  if (n < 100) return 0;
  const mu = su / n, mv = sv / n, ml = sl / n;
  const cuu = suu / n - mu * mu, cvv = svv / n - mv * mv, cuv = suv / n - mu * mv, cul = sul / n - mu * ml, cvl = svl / n - mv * ml;
  const det = cuu * cvv - cuv * cuv;
  if (Math.abs(det) < 1e-9) return 0;
  const b = (cul * cvv - cvl * cuv) / det, c = (cvl * cuu - cul * cuv) / det;
  const size = Math.hypot(b, c);
  if (size < 4) return size;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; if (!data[i + 3]) continue;
    const u = x / W - 0.5 - mu, v = y / H - 0.5 - mv;
    const want = ml, have = ml + b * u + c * v;
    const g = 1 + strength * (want / Math.max(8, have) - 1);
    data[i] = data[i] * g; data[i + 1] = data[i + 1] * g; data[i + 2] = data[i + 2] * g;
  }
  return size;
}

/** Edge pixels (partly transparent) take the colour of their most opaque neighbour, so no background fringe remains. */
export function cleanEdges(img: Rgba, passes = 3) {
  const { width: W, height: H, data } = img;
  for (let p = 0; p < passes; p++) {
    const src = data.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4; const a = src[i + 3]; if (a === 0 || a >= 250) continue;
      let best = -1, ba = a;
      for (const d of [-4, 4, -W * 4, W * 4, -W * 4 - 4, -W * 4 + 4, W * 4 - 4, W * 4 + 4]) if (src[i + d + 3] > ba) { ba = src[i + d + 3]; best = i + d; }
      if (best >= 0) { data[i] = src[best]; data[i + 1] = src[best + 1]; data[i + 2] = src[best + 2]; }
    }
  }
}

function blurAlpha(a: Float32Array, W: number, H: number, r: number) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W + r; x++) { s += a[y * W + Math.min(W - 1, Math.max(0, x + r))] - (x - r - 1 >= 0 ? a[y * W + Math.min(W - 1, x - r - 1)] : 0); if (x >= 0 && x < W) t[y * W + x] = s / (2 * r + 1); } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H + r; y++) { s += t[Math.min(H - 1, Math.max(0, y + r)) * W + x] - (y - r - 1 >= 0 ? t[Math.min(H - 1, y - r - 1) * W + x] : 0); if (y >= 0 && y < H) a[y * W + x] = s / (2 * r + 1); } }
}

/** Full prettify: straighten, even the light, clean the edges and compose on a catalogue ground. Opaque output. */
export function prettify(cut: Rgba, o: PrettifyOptions = {}): Prettified {
  const OW = o.width ?? 480, OH = o.height ?? 600, ground = o.ground ?? [244, 244, 242], fill = o.fill ?? 0.8, shadow = o.shadow ?? 0.16;
  let img: Rgba = { width: cut.width, height: cut.height, data: new Uint8ClampedArray(cut.data) };
  const t = tilt(img);
  const angle = Math.abs(t) >= 2 && Math.abs(t) <= 20 ? t : 0;
  if (angle) img = rotate(img, -angle);
  const gradient = evenLight(img);
  cleanEdges(img);
  // Tight bbox of the (rotated) garment.
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (img.data[(y * img.width + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = img.width - 1; y1 = img.height - 1; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const k = Math.min((OW * fill) / bw, (OH * fill) / bh);
  const dw = bw * k, dh = bh * k, dx = (OW - dw) / 2, dy = (OH - dh) / 2 - OH * 0.01;
  // Place garment alpha + colour by inverse mapping with bilinear sampling.
  const A = new Float32Array(OW * OH), R = new Float32Array(OW * OH), Gc = new Float32Array(OW * OH), B = new Float32Array(OW * OH);
  const { width: W, data } = img;
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
    const sx = (x + 0.5 - dx) / k + x0 - 0.5, sy = (y + 0.5 - dy) / k + y0 - 0.5;
    if (sx < x0 - 1 || sy < y0 - 1 || sx > x1 + 1 || sy > y1 + 1) continue;
    const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
    let a = 0, r = 0, g = 0, b = 0;
    for (const [px, py, wt] of [[ix, iy, (1 - fx) * (1 - fy)], [ix + 1, iy, fx * (1 - fy)], [ix, iy + 1, (1 - fx) * fy], [ix + 1, iy + 1, fx * fy]] as const) {
      if (px < 0 || py < 0 || px >= W || py >= img.height) continue;
      const i = (py * W + px) * 4, aw = data[i + 3] * wt; a += aw; r += data[i] * aw; g += data[i + 1] * aw; b += data[i + 2] * aw;
    }
    const j = y * OW + x; A[j] = a / 255; if (a > 0) { R[j] = r / a; Gc[j] = g / a; B[j] = b / a; }
  }
  // Soft contact shadow: the garment's alpha, blurred and nudged down, under it.
  const S = A.slice(); blurAlpha(S, OW, OH, Math.max(4, Math.round(OW / 40)));
  const off = Math.round(OH * 0.012) * OW;
  const out = new Uint8ClampedArray(OW * OH * 4);
  for (let j = 0; j < OW * OH; j++) {
    const sh = shadow * (j - off >= 0 ? S[j - off] : 0), a = A[j];
    for (let ch = 0; ch < 3; ch++) {
      const base = ground[ch] * (1 - sh);
      out[j * 4 + ch] = base * (1 - a) + [R, Gc, B][ch][j] * a;
    }
    out[j * 4 + 3] = 255;
  }
  return { image: { width: OW, height: OH, data: out }, angle, gradient };
}
