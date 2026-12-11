// Synthetic garment photos for measuring on-device vision: polygon garments with shading, noise and a soft
// shadow on plain, gradient and textured backgrounds. Deterministic (seeded). No real photos involved.
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// Polygons in a unit box (x right, y down).
export const SHAPES = {
  top: [[.3,.05],[.42,.1],[.58,.1],[.7,.05],[.98,.22],[.9,.4],[.76,.33],[.76,.95],[.24,.95],[.24,.33],[.1,.4],[.02,.22]],
  layer: [[.32,.02],[.44,.06],[.5,.2],[.56,.06],[.68,.02],[.92,.14],[1,.78],[.86,.8],[.8,.35],[.8,.98],[.2,.98],[.2,.35],[.14,.8],[0,.78],[.08,.14]],
  bottom: [[.18,.02],[.82,.02],[.9,.98],[.58,.98],[.5,.32],[.42,.98],[.1,.98]],
  dress: [[.38,0],[.46,.06],[.54,.06],[.62,0],[.66,.08],[.64,.3],[.6,.42],[.9,1],[.1,1],[.4,.42],[.36,.3],[.34,.08]],
  shoes: [[.02,.55],[.15,.5],[.3,.2],[.48,.2],[.55,.5],[.95,.62],[1,.95],[.02,.95]],
  skirt: [[.25,.02],[.75,.02],[.8,.12],[.98,.98],[.02,.98],[.2,.12]],
};
export const CAT = { top: 'top', layer: 'layer', bottom: 'bottom', dress: 'dress', shoes: 'shoes', skirt: 'bottom' };
const BOX = { top: [.62,.6], layer: [.6,.78], bottom: [.42,.82], dress: [.42,.86], shoes: [.7,.32], skirt: [.52,.5] };
export const FABRICS = { navy: [31,42,68], black: [28,28,30], white: [244,243,238], beige: [205,180,140], denim: [70,98,138], olive: [107,107,58], burgundy: [123,30,43], grey: [140,140,145], brown: [111,78,55], red: [192,57,43], cream: [236,226,206], green: [46,125,91] };
const BGS = [
  (x, y, r) => [236 - y * 10 + r() * 4, 234 - y * 10 + r() * 4, 228 - y * 12 + r() * 4], // off-white sheet with falloff
  (x, y, r) => [205 + r() * 6, 205 + r() * 6, 207 + r() * 6], // grey table
  (x, y, r) => { const s = Math.sin(y * 60 + Math.sin(x * 7) * 2) * 6; return [196 + s + r() * 5, 160 + s + r() * 5, 120 + s + r() * 4]; }, // light wood
  (x, y, r) => [60 + r() * 5, 60 + r() * 5, 64 + r() * 5], // dark floor
  (x, y, r) => [250 - x * 25 + r() * 3, 246 - x * 25 + r() * 3, 240 - x * 20 + r() * 3], // window light gradient
];

function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function render({ shape, fabric, bg, seed = 1, W = 240, H = 300, scale = 1, dx = 0, dy = 0 }) {
  const r = rng(seed);
  const [bw, bh] = BOX[shape].map((v) => v * scale);
  const ox = (1 - bw) / 2 + dx, oy = (1 - bh) / 2 + dy;
  const poly = SHAPES[shape].map(([x, y]) => [ox + x * bw, oy + y * bh]);
  const data = new Uint8ClampedArray(W * H * 4), truth = new Uint8Array(W * H);
  const fab = FABRICS[fabric];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const x = (px + .5) / W, y = (py + .5) / H, i = py * W + px;
    let c;
    if (inside(poly, x, y)) {
      truth[i] = 1;
      const shade = 1 - 0.12 * ((y - oy) / bh) + Math.sin(x * 40 + y * 13) * 0.025 + (r() - .5) * 0.05;
      c = fab.map((v) => v * shade);
    } else {
      c = BGS[bg](x, y, r);
      if (inside(poly, x - 0.015, y - 0.02)) c = c.map((v) => v * 0.86); // soft drop shadow
    }
    data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
  }
  return { img: { width: W, height: H, data }, truth };
}

/** 30 cases: every shape on varied fabric, background, size and offset. */
export function cases() {
  const shapes = Object.keys(SHAPES), fabrics = Object.keys(FABRICS), out = [];
  for (let i = 0; i < 30; i++) {
    const shape = shapes[i % shapes.length];
    const fabric = fabrics[(i * 7 + 3) % fabrics.length];
    let bg = (i * 3 + Math.floor(i / 6)) % BGS.length;
    if (fabric === 'black' && bg === 3) bg = 0; // black on black floor is not a fair test
    out.push({ shape, fabric, bg, seed: i + 1, scale: 0.85 + ((i * 5) % 4) * 0.06, dx: (((i * 3) % 5) - 2) * 0.02, dy: (((i * 2) % 5) - 2) * 0.015 });
  }
  return out;
}
