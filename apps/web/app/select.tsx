'use client';
// One photo with several clothes: drag a box around each piece. Boxes are cropped in this browser and go to review,
// where each is cut out, can be completed where another piece hid it, and is read for type and colour.
import { useEffect, useRef, useState } from 'react';
import { fa } from '@poosha/core';
import { Sheet } from './kit';

type Box = { x: number; y: number; w: number; h: number };
const COLORS = ['#e0457b', '#2e7dd7', '#e08a1e', '#2e9d5b', '#8a4fd8', '#444'];

export function SelectSheet({ close, start }: { close: () => void; start: (files: File[]) => void }) {
  const [file, setFile] = useState<File | null>(null), [url, setUrl] = useState('');
  const [boxes, setBoxes] = useState<Box[]>([]), [draft, setDraft] = useState<Box | null>(null);
  const pick = useRef<HTMLInputElement>(null), img = useRef<HTMLImageElement>(null), from = useRef({ x: 0, y: 0 });
  useEffect(() => { if (!file) return; const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const at = (e: React.PointerEvent) => { const r = img.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const go = async () => {
    const im = img.current!, out: File[] = [];
    for (const [i, b] of boxes.entries()) {
      const c = document.createElement('canvas'); c.width = Math.round(b.w * im.naturalWidth); c.height = Math.round(b.h * im.naturalHeight);
      c.getContext('2d')!.drawImage(im, b.x * im.naturalWidth, b.y * im.naturalHeight, c.width, c.height, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/jpeg', 0.9));
      out.push(new File([blob], `piece-${i + 1}.jpg`, { type: 'image/jpeg' }));
    }
    start(out);
  };
  const rect = (b: Box, i: number, dashed = false) => <div key={i} style={{ position: 'absolute', left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, border: `2.5px ${dashed ? 'dashed' : 'solid'} ${COLORS[i % 6]}`, borderRadius: 6, pointerEvents: 'none' }}>
    {!dashed && <b style={{ position: 'absolute', top: -2, insetInlineStart: -2, background: COLORS[i % 6], color: '#fff', borderRadius: 6, padding: '0 6px' }}>{fa(i + 1)}</b>}</div>;
  return (
    <Sheet close={close}>
      <div className="sheethead"><span style={{ width: 38 }} /><b>چند لباس در یک عکس</b><span style={{ width: 38 }} /></div>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFile(f); setBoxes([]); } }} />
      {!file ? <><p className="muted small">عکسی که چند لباس در آن است انتخاب کن؛ بعد دور هر لباسی که می‌خواهی یک کادر بکش. فقط همان بخش‌ها بررسی می‌شوند.</p>
        <button className="pill block" onClick={() => pick.current?.click()}>انتخاب عکس</button></> : <>
        <p className="muted small">دور هر لباس بکش (تا ۶ کادر). برای حذف، روی شماره‌ی پایین بزن.</p>
        <div style={{ position: 'relative', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); from.current = at(e); setDraft({ ...from.current, w: 0, h: 0 }); }}
          onPointerMove={(e) => { if (!draft) return; const p = at(e), s = from.current; setDraft({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }); }}
          onPointerUp={() => { if (draft && draft.w > 0.05 && draft.h > 0.05) setBoxes((b) => [...b, draft].slice(0, 6)); setDraft(null); }}>
          {url && <img ref={img} src={url} alt="" draggable={false} style={{ width: '100%', display: 'block', borderRadius: 10 }} />}
          {boxes.map((b, i) => rect(b, i))}{draft && rect(draft, boxes.length, true)}
        </div>
        <div className="chips" style={{ marginTop: 8 }}>{boxes.map((_, i) => <button key={i} className="chip" style={{ background: COLORS[i % 6], color: '#fff' }} aria-label={`حذف کادر ${fa(i + 1)}`} onClick={() => setBoxes((b) => b.filter((_, j) => j !== i))}>{fa(i + 1)} ✕</button>)}</div>
        <button className="pill block" disabled={!boxes.length} onClick={go}>{boxes.length ? `بررسی ${fa(boxes.length)} لباس` : 'دور یک لباس کادر بکش'}</button>
        <button className="pill outline block" style={{ marginTop: 6 }} onClick={() => pick.current?.click()}>عکس دیگر</button>
      </>}
    </Sheet>
  );
}
