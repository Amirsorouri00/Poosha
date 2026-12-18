// On-device photo processing for the phone: resize with expo-image-manipulator, decode PNG in JS,
// run the shared @poosha/core/vision pipeline, encode the cut-out as a PNG data URI. Nothing is uploaded.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';
import { shape } from '@poosha/core/learning';
import { analyze, analyzeWith, boxColor, cutoutFromAlpha, maskColors, pieceCutout, type Analysis } from '@poosha/core/vision';
import { runAgent } from './agents';
import { PooshaLift } from '../modules/poosha-lift';
import { prettify } from '@poosha/core/prettify';
import { File, Paths } from 'expo-file-system';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import { groupFrames, isFrame, sampleTimes, scanFrame, type ScanFrame } from '@poosha/core/scan';
import { parseProductPage } from '@poosha/core/product';
import type { Category, Garment } from '@poosha/core';

export interface Processed {
  features?: number[];
  photo: string;
  cutout: string | null;
  pretty: string | null;
  analysis: {
    ok: boolean;
    reason?: string;
    confidence: number;
    color: string;
    /** colour of the box ignoring its background (for crops of a multi-garment photo), and every colour covering 25%+ */
    boxColor?: string;
    boxColors?: string[];
    category: Category;
    categoryConfidence: number;
  };
}

const b64ToBytes = (b64: string) => {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
};
const bytesToB64 = (a: Uint8Array) => {
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function decode(uri: string, max: number) {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: max });
  const ref = await ctx.renderAsync();
  const png = await ref.saveAsync({ format: SaveFormat.PNG, base64: true });
  const dec = UPNG.decode(b64ToBytes(png.base64!).buffer as ArrayBuffer);
  return { width: dec.width, height: dec.height, data: new Uint8Array(UPNG.toRGBA8(dec)[0]) };
}

/**
 * Closet video scan on the phone: frame thumbnails at 2 per second (at most 120), each analysed on the device;
 * one clear frame per distinct garment is returned as a photo for the usual review. Nothing is uploaded.
 */
export async function scanVideo(
  uri: string,
  durationMs: number,
  onProgress: (done: number, total: number) => void,
  signal: { stop: boolean },
): Promise<string[]> {
  const times = sampleTimes(durationMs / 1000);
  const frames: (ScanFrame & { uri: string })[] = [];
  for (const [i, t] of times.entries()) {
    if (signal.stop) return [];
    try {
      const th = await getThumbnailAsync(uri, { time: Math.round(t * 1000), quality: 0.9 });
      const r = scanFrame(await decode(th.uri, 384), t);
      if (isFrame(r)) frames.push({ ...r, uri: th.uri });
    } catch {
      /* unreadable frame: skip */
    }
    onProgress(i + 1, times.length);
  }
  return groupFrames(frames).map((g) => (g.best as ScanFrame & { uri: string }).uri);
}

type Img = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
const toPng = (img: Img) =>
  'data:image/png;base64,' +
  bytesToB64(new Uint8Array(UPNG.encode([new Uint8Array(img.data).buffer as ArrayBuffer], img.width, img.height, 256)));

/** Crops a transparent cut-out to its garment; null when almost nothing is left. */
function cropAlpha(img: Img): Img | null {
  const { width: w, height: h, data } = img;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0 || (x1 - x0) * (y1 - y0) < w * h * 0.01) return null;
  const cw = x1 - x0 + 1,
    ch = y1 - y0 + 1,
    out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) out.set(data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * cw * 4);
  return { width: cw, height: ch, data: out };
}

/** The photo as a 1024px JPEG data URL, for an engine the user chose and consented to. */
export async function photoData(uri: string, max = 1024): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: max });
  const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.88, base64: true });
  return 'data:image/jpeg;base64,' + out.base64;
}

/** Server engine result → what the review shows. GPU cut-outs get the shared prettify step; edit engines are already finished. */
export function finishServerClean(r: { image: string; cutout: boolean; engine: string }): {
  cutout: string | null;
  pretty: string;
  engine: string;
} {
  if (!r.cutout) return { cutout: null, pretty: r.image, engine: r.engine };
  const dec = UPNG.decode(b64ToBytes(r.image.split(',')[1]).buffer as ArrayBuffer);
  const cut = cropAlpha({ width: dec.width, height: dec.height, data: new Uint8Array(UPNG.toRGBA8(dec)[0]) });
  if (!cut) throw new Error('لباسی در عکس پیدا نشد');
  return { cutout: toPng(cut), pretty: toPng(prettify(cut).image), engine: r.engine };
}

// Cut opaque backgrounds only for the manual fitting canvas. Never modify a saved image.
export async function fittingLayer(uri: string) {
  if (!uri.startsWith('data:image/')) return uri;
  const rgba = await decode(uri, 320);
  if (rgba.data[3] < 32) return uri;
  const result = analyze(rgba);
  return result.image && result.cutout.confidence >= 0.5 ? toPng(result.image) : uri;
}

// piece: a crop around one garment of a multi-garment photo; A2 then cuts out that garment only, not its neighbours.
export async function processPhoto(uri: string, max = 512, piece = false): Promise<Processed> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: max }); // keeps aspect; portrait photos are narrower than max on their short side
  const ref = await ctx.renderAsync();
  const png = await ref.saveAsync({ format: SaveFormat.PNG, base64: true });
  const jpg = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  const dec = UPNG.decode(b64ToBytes(png.base64!).buffer as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(dec)[0]);
  const img = { width: dec.width, height: dec.height, data: rgba };
  const whole = await lift(png.uri, dec.width, dec.height);
  const lifted = piece ? ((await a2Piece('data:image/jpeg;base64,' + jpg.base64!, dec.width, dec.height, whole)) ?? whole) : whole;
  const a = lifted ? analyzeWith(img, lifted) : analyze(img);
  // With a mask the colours are measured on the garment alone; without one, on the box minus its background.
  const box = lifted ? (({ ranked }) => ({ color: ranked[0]?.color, ranked }))({ ranked: maskColors(img, lifted.mask) }) : boxColor(img);
  let cutout: string | null = null,
    pretty: string | null = null;
  if (a.image) {
    cutout = toPng(a.image);
    pretty = toPng(prettify(a.image).image);
  }
  return {
    features: shape(a.cutout, dec.width),
    photo: 'data:image/jpeg;base64,' + jpg.base64,
    cutout,
    pretty,
    analysis: {
      ok: a.cutout.ok,
      reason: a.cutout.reason,
      confidence: a.cutout.confidence,
      color: a.color,
      boxColor: box?.color,
      boxColors: box?.ranked.filter((c) => c.share >= 0.25).map((c) => c.color),
      category: a.category,
      categoryConfidence: a.categoryConfidence,
    },
  };
}

/** A2's mask of the piece the crop is about, combined with the lift; null when A2 fails or takes over 10 s (then the
 * whole-photo cut-out is used as before). */
async function a2Piece(image: string, W: number, H: number, whole: Analysis['cutout'] | null) {
  try {
    const r = await Promise.race([
      runAgent<{ mask: string; size: number }>('a2-cutout', { image }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('A2 took over 10 s')), 10_000)),
    ]);
    const bin = atob(r.output.mask), m = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) m[i] = bin.charCodeAt(i);
    if (m.length !== r.output.size * r.output.size) return null;
    const c = pieceCutout(m, r.output.size, W, H, whole);
    return c.ok ? c : null;
  } catch {
    return null;
  }
}

/**
 * Apple's subject lift on the phone (iOS 17+, development build): a mask for the photo at uri, or null where the native
 * module is missing or finds nothing, and the rules cut-out runs instead. It tells a beige jacket from a light grey
 * floor, which the rules cut-out cannot.
 */
async function lift(uri: string, W: number, H: number): Promise<Analysis['cutout'] | null> {
  if (!PooshaLift) return null;
  try {
    const r = await PooshaLift.lift(uri);
    if (!r) return null;
    const f = new File(r.uri);
    const dec = UPNG.decode((await f.bytes()).buffer as ArrayBuffer);
    f.delete();
    if (dec.width !== W || dec.height !== H) return null;
    const px = new Uint8Array(UPNG.toRGBA8(dec)[0]), alpha = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) alpha[i] = px[i * 4 + 3];
    const c = cutoutFromAlpha(alpha, W, H);
    return c.ok ? c : null;
  } catch {
    return null;
  }
}

/**
 * Photos picked in the add sheet, handed to the review screen. multi: crops from one photo of several clothes (review
 * offers to complete hidden parts); hints: A1's category per crop, read only when multi is set.
 */
export const pending: { uris: string[]; seeds?: Partial<Garment>[]; multi?: boolean; hints?: ({ category: string; p: number; also?: string[] } | undefined)[] } = { uris: [] };

/**
 * Product link → the shop's own page read on this phone (no Poosha server needed) → product photo saved to
 * the app cache → the usual on-device cut-out in review. Name, brand, category and colour come from the page;
 * prices and stock are ignored.
 */
export async function importFromLink(
  url: string,
  signal?: AbortSignal,
): Promise<{ uri: string; seed: Partial<Garment> }> {
  const u = url.trim();
  if (!/^https?:\/\/[^\s]+$/i.test(u)) throw new Error('لینک باید با http یا https شروع شود.');
  let r: Response;
  try {
    r = await fetch(u, {
      headers: { Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'fa,en;q=0.8' },
      signal,
    });
  } catch {
    throw new Error('صفحه باز نشد. اینترنت و لینک را بررسی کن.');
  }
  if (!r.ok) throw new Error(`فروشگاه پاسخ نداد (${r.status}).`);
  if (!/html|xml/i.test(r.headers.get('content-type') ?? 'text/html')) throw new Error('این لینک صفحه‌ی محصول نیست.');
  const p = parseProductPage((await r.text()).slice(0, 1_500_000), r.url || u);
  if (!p.ok || !p.image) throw new Error(p.reason ?? 'عکس محصول پیدا نشد.');
  const ext = /\.(png|webp|jpe?g)(\?|$)/i.exec(p.image)?.[1]?.toLowerCase().replace('jpeg', 'jpg') ?? 'jpg';
  let file: File;
  try {
    file = await File.downloadFileAsync(p.image, new File(Paths.cache, `link-${Date.now()}.${ext}`), {
      idempotent: true,
      signal,
    });
  } catch {
    throw new Error('عکس محصول دانلود نشد.');
  }
  const seed: Partial<Garment> = {
    name: p.name || undefined,
    brand: p.brand,
    notes: p.host ? `از ${p.host}` : undefined,
  };
  if (p.category) seed.category = p.category;
  if (p.color) seed.color = p.color;
  return { uri: file.uri, seed };
}
