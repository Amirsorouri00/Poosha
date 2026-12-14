'use client';
// Photo cleanup and garment reading engines. The default stays the free on-device method from kit.processPhoto.
// "device-model" runs ISNet (Apache-2.0) in this browser via onnxruntime-web: the photo never leaves the device.
// Server engines (GPU, GPT Image, Qwen Edit, GPT/Claude/Qwen reading) need a key on the Poosha server and the
// user's explicit consent per batch before a photo is sent.
import type { Engine } from '@poosha/api-client';
import { prettify } from '@poosha/core/prettify';
import { clientFor } from './api';
import { canvasOf, encode, load } from './kit';

export const DEVICE_MODEL: Engine = { id: 'device-model', label: 'مدل روی دستگاه (ISNet)', hosted: false };
const MODEL_URL = '/models/isnet.onnx';
const SIZE = 1024;

export async function deviceModelReady(): Promise<boolean> {
  try { const r = await fetch(MODEL_URL, { method: 'HEAD' }); return r.ok && Number(r.headers.get('content-length') ?? 1) > 1_000_000; } catch { return false; }
}

type Ort = typeof import('onnxruntime-web');
let session: Promise<{ ort: Ort; s: import('onnxruntime-web').InferenceSession }> | null = null;
function model() {
  session ??= (async () => {
    const ort = await import('onnxruntime-web');
    ort.env.wasm.wasmPaths = '/ort/';
    const providers = 'gpu' in navigator ? ['webgpu', 'wasm'] : ['wasm'];
    const s = await ort.InferenceSession.create(MODEL_URL, { executionProviders: providers }).catch(() => ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'] }));
    return { ort, s };
  })();
  session.catch(() => { session = null; });
  return session;
}

const rgbaOf = (c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height); return { width: d.width, height: d.height, data: d.data }; };
const draw = (img: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }) => {
  const [c, x] = canvasOf(img.width, img.height);
  x.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c;
};

/** Transparent cut-out (cropped to the garment) → catalogue tile through the shared prettify step. */
async function finish(cut: HTMLCanvasElement) {
  return { cutout: encode(cut, true), pretty: encode(draw(prettify(rgbaOf(cut)).image), false) };
}

function cropToAlpha(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const { width: w, height: h, data } = rgbaOf(c);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || (x1 - x0) * (y1 - y0) < w * h * 0.01) return null;
  const pad = Math.round(Math.max(w, h) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const [o, ox] = canvasOf(x1 - x0 + 1, y1 - y0 + 1);
  ox.drawImage(c, -x0, -y0);
  return o;
}

export type Cleaned = { cutout: string | null; pretty: string; engine: string };

/** On-device ISNet: mask at 1024², applied at the photo's own size. */
export async function cleanOnDevice(photo: string): Promise<Cleaned> {
  const { ort, s } = await model();
  const img = await load(photo);
  const [inC, inX] = canvasOf(SIZE, SIZE);
  inX.drawImage(img, 0, 0, SIZE, SIZE);
  const px = inX.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE, input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) input[ch * n + i] = px[i * 4 + ch] / 255 - 0.5;
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const m = out[s.outputNames[0]].data as Float32Array;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { if (m[i] < lo) lo = m[i]; if (m[i] > hi) hi = m[i]; }
  const [mC, mX] = canvasOf(SIZE, SIZE), mask = mX.createImageData(SIZE, SIZE);
  for (let i = 0; i < n; i++) mask.data[i * 4 + 3] = Math.round(((m[i] - lo) / (hi - lo || 1)) * 255);
  mX.putImageData(mask, 0, 0);
  const [c, x] = canvasOf(img.width, img.height);
  x.drawImage(mC, 0, 0, img.width, img.height);
  x.globalCompositeOperation = 'source-in';
  x.drawImage(img, 0, 0);
  void inC;
  const cut = cropToAlpha(c);
  if (!cut) throw new Error('لباسی در عکس پیدا نشد');
  return { ...(await finish(cut)), engine: DEVICE_MODEL.id };
}

/** Server engine: GPU cut-outs go through prettify; edit engines return a finished photo, shrunk for storage. */
/** A filled cut-out from the laptop → the same catalogue tile as any cut-out. */
export async function cleanFilled(image: string): Promise<string> {
  const img = await load(image);
  const [c, x] = canvasOf(img.width, img.height);
  x.drawImage(img, 0, 0);
  const cut = cropToAlpha(c);
  if (!cut) throw new Error('لباسی در عکس پیدا نشد');
  return (await finish(cut)).pretty;
}

export async function cleanOnServer(api: string, photo: string, engine: string, consent: boolean): Promise<Cleaned> {
  const r = await clientFor(api).ai.clean(photo, engine, consent);
  const img = await load(r.image);
  if (r.cutout) {
    const [c, x] = canvasOf(img.width, img.height);
    x.drawImage(img, 0, 0);
    const cut = cropToAlpha(c);
    if (!cut) throw new Error('لباسی در عکس پیدا نشد');
    return { ...(await finish(cut)), engine };
  }
  const k = Math.min(1, 720 / Math.max(img.width, img.height));
  const [c, x] = canvasOf(Math.round(img.width * k), Math.round(img.height * k));
  x.drawImage(img, 0, 0, c.width, c.height);
  return { cutout: null, pretty: encode(c, false), engine };
}

// Remembered choice (per browser). 'classic' = the free on-device method; 'rules' = on-device guess.
const KEY = 'poosha.engines';
export interface Choice { clean: string; read: string }
export const loadChoice = (): Choice => { try { return { clean: 'classic', read: 'rules', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { clean: 'classic', read: 'rules' }; } };
export const saveChoice = (c: Choice) => localStorage.setItem(KEY, JSON.stringify(c));
