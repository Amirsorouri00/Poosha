'use client';
// Shared web UI pieces: icons, garment picture, sheet, and on-device photo processing.
import { useEffect } from 'react';
import { colorHex, type Garment } from '@poosha/core';
import { analyze, type Analysis } from '@poosha/core/vision';
import { prettify } from '@poosha/core/prettify';
import { artKind, garmentSvg, icons, svgDataUri } from '@poosha/ui';

export const P: Record<string, string> = {
  ...icons,
  today: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z', closet: 'M8 4 4 6v4h3v10h10V10h3V6l-4-2c-1 2-7 2-8 0z',
  stylist: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  looks: 'M6 3h12v18l-6-4-6 4z', plan: 'M4 5h16v16H4zM8 2v6m8-6v6M4 10h16', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18',
  send: 'M3 12h14m-6-6 6 6-6 6', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3', camera: 'M3 7h4l2-3h6l2 3h4v14H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', select: 'M4 4h16v16H4zM8 12l3 3 5-6', filter: 'M4 6h16M7 12h10M10 18h4',
  chev: 'm6 9 6 6 6-6', back: 'm9 5 7 7-7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12l5 5 9-10', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  warn: 'M12 4 2 20h20zM12 10v4M12 17h.01', spark: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z',
};
export const Icon = ({ n, s = 22, w = 1.6 }: { n: string; s?: number; w?: number }) => (
  <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[n]} /></svg>
);
/** Garment on a light-grey panel: the cut-out photo when there is one, else a silhouette in its colour. */
export function Pic({ g, className = '' }: { g?: Partial<Garment>; className?: string }) {
  if (!g) return <div className={'pic ' + className} />;
  if (g.image) return <div className={'pic ' + className}><img src={g.image} alt={g.name ?? ''} /></div>;
  const src = svgDataUri(garmentSvg(artKind(g.name ?? '', g.category ?? 'top'), colorHex(g.color ?? 'grey')));
  return <div className={'pic art ' + className}><img src={src} alt={g.name ?? ''} /></div>;
}

export function Sheet({ close, children, dark }: { close: () => void; children: React.ReactNode; dark?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  return <div className="sheet-bg" onClick={close}><div className={'sheet' + (dark ? ' dark' : '')} onClick={(e) => e.stopPropagation()} role="dialog"><div className="grab" />{children}</div></div>;
}

export async function load(src: File | string): Promise<HTMLImageElement | ImageBitmap> {
  if (typeof src !== 'string' && 'createImageBitmap' in window) return createImageBitmap(src, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  const img = new Image();
  await new Promise((ok, err) => { img.onload = ok; img.onerror = err; img.src = url; });
  if (typeof src !== 'string') URL.revokeObjectURL(url);
  return img;
}

export function canvasOf(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const; }
export const encode = (c: HTMLCanvasElement, alpha: boolean) => {
  const webp = c.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL(alpha ? 'image/png' : 'image/jpeg', 0.84);
};

export async function resize(file: File | string, max = 640): Promise<string> {
  const img = await load(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const [c, x] = canvasOf(Math.round(img.width * k), Math.round(img.height * k));
  x.drawImage(img, 0, 0, c.width, c.height);
  return encode(c, false);
}

export interface Processed { photo: string; cutout: string | null; pretty: string | null; analysis: Omit<Analysis, 'image' | 'cutout'> & { ok: boolean; reason?: string; confidence: number } }

/** Clean one photo on this device: nothing is uploaded. */
export async function processPhoto(file: File, max = 512): Promise<Processed> {
  const img = await load(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const [c, x] = canvasOf(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  x.drawImage(img, 0, 0, c.width, c.height);
  const photo = encode(c, false);
  const data = x.getImageData(0, 0, c.width, c.height);
  const a = analyze({ width: data.width, height: data.height, data: data.data });
  let cut: string | null = null, pretty: string | null = null;
  if (a.image) {
    const [o, ox] = canvasOf(a.image.width, a.image.height);
    ox.putImageData(new ImageData(new Uint8ClampedArray(a.image.data), a.image.width, a.image.height), 0, 0);
    cut = encode(o, true);
    const p = prettify(a.image).image;
    const [q, qx] = canvasOf(p.width, p.height);
    qx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
    pretty = encode(q, false);
  }
  return { photo, cutout: cut, pretty, analysis: { ok: a.cutout.ok, reason: a.cutout.reason, confidence: a.cutout.confidence, color: a.color, colorShare: a.colorShare, category: a.category, categoryConfidence: a.categoryConfidence } };
}

/**
 * Closet video scan on this device: samples frames, keeps one clear frame per distinct garment
 * (@poosha/core/scan), and returns those frames as photos for the usual review. Nothing is uploaded.
 */
export async function scanVideo(file: File, onProgress: (done: number, total: number) => void, signal: { stop: boolean }): Promise<{ files: File[]; sampled: number }> {
  const { groupFrames, isFrame, sampleTimes, scanFrame } = await import('@poosha/core/scan');
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await new Promise<void>((ok, err) => { v.onloadeddata = () => ok(); v.onerror = () => err(new Error('این ویدیو باز نشد.')); });
    const seek = (t: number) => new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = Math.min(t, Math.max(0, v.duration - 0.05)); });
    const grab = (max: number) => {
      const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
      const [c, x] = canvasOf(Math.max(1, Math.round(v.videoWidth * k)), Math.max(1, Math.round(v.videoHeight * k)));
      x.drawImage(v, 0, 0, c.width, c.height);
      return [c, x] as const;
    };
    if (!Number.isFinite(v.duration)) { // recorded WebM files often omit their length until the end is read
      await new Promise<void>((ok) => { v.ondurationchange = () => Number.isFinite(v.duration) && ok(); v.currentTime = 1e9; });
    }
    const times = sampleTimes(v.duration);
    const frames = [];
    for (const [i, t] of times.entries()) {
      if (signal.stop) break;
      await seek(t);
      const [c, x] = grab(384);
      const r = scanFrame(x.getImageData(0, 0, c.width, c.height), t);
      if (isFrame(r)) frames.push(r);
      onProgress(i + 1, times.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    const files: File[] = [];
    for (const [i, g] of groupFrames(frames).entries()) {
      if (signal.stop) break;
      await seek(g.best.t);
      const [c] = grab(1024);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
      if (blob) files.push(new File([blob], `scan-${i + 1}.jpg`, { type: 'image/jpeg' }));
    }
    return { files, sampled: frames.length };
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}
