'use client';
// Avatar try-on on the web. The full-body photo is kept in this browser only and sent only to your own Poosha
// server (your laptop), which renders with the local CatVTON model. Renders are kept in this browser.
import { useEffect, useState } from 'react';
import { fa, today, uid, type Garment } from '@poosha/core';
import { keepRenders, tryOnPlan, type Render } from '@poosha/core/avatar';
import { clientFor } from './api';
import { Sheet, resize } from './kit';

const PHOTO = 'poosha.avatar', RENDERS = 'poosha.renders';
const get = (k: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(k));
export const avatarPhoto = () => get(PHOTO);
const renders = (): Render[] => { try { return JSON.parse(get(RENDERS) || '[]'); } catch { return []; } };

export function AvatarSetup({ api }: { api: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [health, setHealth] = useState<string>('');
  useEffect(() => { setPhoto(avatarPhoto()); }, []);
  useEffect(() => { if (api) clientFor(api).ai.tryonHealth().then((h) => setHealth(h.ready ? `آماده روی لپ‌تاپ (${h.device})` : 'سرویس پرو روی لپ‌تاپ روشن نیست')).catch(() => setHealth('سرور در دسترس نیست')); }, [api]);
  return (
    <>
      <h2>آواتار</h2>
      <p className="muted small">یک عکس تمام‌قد ایستاده با پس‌زمینه‌ی ساده. عکس فقط در همین مرورگر می‌ماند و فقط به سرور خودت (لپ‌تاپ) فرستاده می‌شود؛ هیچ سرویس بیرونی آن را نمی‌بیند. مدل پرو (CatVTON) فقط برای استفاده‌ی غیرتجاری است.</p>
      {photo ? <div className="row" style={{ gap: 10 }}><img src={photo} alt="عکس آواتار" style={{ width: 80, borderRadius: 10 }} />
        <button className="btn danger" onClick={() => { localStorage.removeItem(PHOTO); localStorage.removeItem(RENDERS); setPhoto(null); }}>حذف عکس و پروها</button></div>
        : <>
          <label className="packrow small"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>می‌پذیرم عکسم برای پرو به سرور خودم فرستاده شود.</span></label>
          <label className={'pill small' + (ok ? '' : ' disabled')} style={{ display: 'inline-block', opacity: ok ? 1 : 0.5 }}>انتخاب عکس تمام‌قد
            <input hidden type="file" accept="image/*" disabled={!ok} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const d = await resize(f, 768); localStorage.setItem(PHOTO, d); setPhoto(d); }} /></label>
        </>}
      {api && <p className="muted small">{health}</p>}
    </>
  );
}

export function TryOn({ api, ids, byId, close }: { api: string; ids: string[]; byId: (id: string) => Garment | undefined; close: () => void }) {
  const photo = avatarPhoto();
  const plan = tryOnPlan(ids, byId);
  const [img, setImg] = useState<string | null>(() => renders().find((r) => r.lookIds.join() === ids.join())?.image ?? null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [t, setT] = useState(0);
  const run = async () => {
    setBusy(true); setErr(''); const t0 = Date.now(); const iv = setInterval(() => setT(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const r = await clientFor(api).ai.tryon(photo!, plan.garments.map(({ image, kind }) => ({ image, kind })));
      setImg(r.image);
      localStorage.setItem(RENDERS, JSON.stringify(keepRenders(renders(), { id: uid(), lookIds: ids, image: r.image, at: today(), ms: r.ms })));
    } catch (e) { setErr(e instanceof Error ? e.message : 'پرو انجام نشد'); }
    clearInterval(iv); setBusy(false);
  };
  return (
    <Sheet close={close}>
      <h2 style={{ marginTop: 4 }}>پرو روی آواتار</h2>
      {!photo ? <p className="muted">اول در «نمایه → آواتار» یک عکس تمام‌قد بگذار.</p> : !api ? <p className="muted">برای پرو، نشانی سرور (لپ‌تاپ) را در نمایه وارد کن.</p> : <>
        {img && <img src={img} alt="پرو" style={{ width: '100%', borderRadius: 14 }} />}
        {plan.skipped.length > 0 && <p className="muted small">{plan.skipped.join(' · ')}</p>}
        {!plan.garments.length ? <p className="warn small">این استایل تکه‌ای با عکس برای پرو ندارد.</p>
          : <button className="pill block" disabled={busy} onClick={run}>{busy ? `در حال پرو روی لپ‌تاپ… ${fa(t)} ثانیه` : img ? 'پرو دوباره' : 'پرو کن'}</button>}
        {busy && <p className="muted small">هر تکه حدود ۱ تا ۳ دقیقه روی لپ‌تاپ طول می‌کشد.</p>}
        {err && <p className="warn small">{err}</p>}
      </>}
    </Sheet>
  );
}
