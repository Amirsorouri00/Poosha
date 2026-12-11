// On-device photo processing for the phone: resize with expo-image-manipulator, decode PNG in JS,
// run the shared @poosha/core/vision pipeline, encode the cut-out as a PNG data URI. Nothing is uploaded.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';
import { analyze } from '@poosha/core/vision';
import type { Category } from '@poosha/core';

export interface Processed {
  photo: string; cutout: string | null;
  analysis: { ok: boolean; reason?: string; confidence: number; color: string; category: Category; categoryConfidence: number };
}

const b64ToBytes = (b64: string) => { const s = atob(b64); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const bytesToB64 = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };

export async function processPhoto(uri: string, max = 512): Promise<Processed> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: max }); // keeps aspect; portrait photos are narrower than max on their short side
  const ref = await ctx.renderAsync();
  const png = await ref.saveAsync({ format: SaveFormat.PNG, base64: true });
  const jpg = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const dec = UPNG.decode(b64ToBytes(png.base64!).buffer as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(dec)[0]);
  const a = analyze({ width: dec.width, height: dec.height, data: rgba });
  let cutout: string | null = null;
  if (a.image) cutout = 'data:image/png;base64,' + bytesToB64(new Uint8Array(UPNG.encode([new Uint8Array(a.image.data).buffer as ArrayBuffer], a.image.width, a.image.height, 256)));
  return { photo: jpg.uri, cutout, analysis: { ok: a.cutout.ok, reason: a.cutout.reason, confidence: a.cutout.confidence, color: a.color, category: a.category, categoryConfidence: a.categoryConfidence } };
}

/** Photos picked in the add sheet, handed to the review screen. */
export const pending: { uris: string[] } = { uris: [] };
