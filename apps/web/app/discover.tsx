'use client';
// Discover: recreate an inspiration photo from your own closet. The photo is read on this device; a server
// vision engine is used only if chosen with consent. Shop items are labelled sample data: no prices, never "exact".
import { useEffect, useState } from 'react';
import { CATEGORIES, COLORS, colorLabel, saveLook, uid, type Category, type Garment, type State } from '@poosha/core';
import { matchCloset, noMatchText, parsePieces, piecesFromPhoto, recreate, shopMatches, type Piece } from '@poosha/core/inspo';
import type { Engine } from '@poosha/api-client';
import { clientFor } from './api';
import { Icon, Pic, canvasOf, load, resize } from './kit';
import { FlatLay } from './today';
import { Wishlist } from './wishlist';
import { Community } from './community';
import { Shops } from './shops';
import { addWish } from '@poosha/core/wish';

type Up = (f: (x: State) => State, msg?: string) => void;

export function Discover({ s, up, byId, api }: { s: State; up: Up; byId: (id: string) => Garment | undefined; api: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [busy, setBusy] = useState(false);
  const [engines, setEngines] = useState<Engine[]>([]);
  const [engine, setEngine] = useState('device');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'inspo' | 'shops' | 'wish' | 'community'>('inspo');
  useEffect(() => { if (api) clientFor(api).ai.engines().then((e) => setEngines(e.read)).catch(() => {}); }, [api]);
  const read = async (src: string) => {
    setBusy(true); setErr('');
    try {
      if (engine === 'device') {
        const img = await load(src), k = Math.min(1, 320 / Math.max(img.width, img.height));
        const [c, x] = canvasOf(Math.round(img.width * k), Math.round(img.height * k)); x.drawImage(img, 0, 0, c.width, c.height);
        const d = x.getImageData(0, 0, c.width, c.height);
        setPieces(piecesFromPhoto({ width: d.width, height: d.height, data: d.data }));
      } else {
        setPieces(parsePieces(await clientFor(api).ai.pieces(src, engine, consent)));
      }
    } catch (e) { setErr(e instanceof Error ? e.message : 'خواندن عکس نشد'); }
    setBusy(false);
  };
  const pick = async (f?: File) => { if (!f) return; const src = await resize(f, 768); setPhoto(src); read(src); };
  const hosted = engines.find((e) => e.id === engine)?.hosted;
  const matches = matchCloset(pieces, s.wardrobe), look = recreate(matches);
  const setP = (i: number, p: Partial<Piece>) => setPieces((x) => x.map((y, j) => (j === i ? { ...y, ...p, confidence: 1 } : y)));
  return (
    <div style={{ marginTop: 10 }}>
      <div className="seg">{([['inspo', 'الهام'], ['shops', 'فروشگاه‌ها'], ['wish', `آرزوها${s.wishlist?.length ? ' · ' + s.wishlist.length.toLocaleString('fa') : ''}`], ['community', 'جامعه']] as const).map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
      {view === 'shops' ? <Shops s={s} up={up} byId={byId} api={api} /> : view === 'community' ? <Community s={s} up={up} api={api} /> : view === 'wish' ? <Wishlist s={s} up={up} byId={byId} /> : <>
      <h2 className="sec" style={{ marginTop: 0 }}>از الهام تا کمد</h2>
      <p className="muted small">عکس یک استایل را بده؛ پوشا تکه‌هایش را حدس می‌زند و نزدیک‌ترین لباس‌های خودت را پیدا می‌کند.</p>
      {engines.length > 0 && <div className="chips wrap">
        <button className={'chip' + (engine === 'device' ? ' on' : '')} onClick={() => setEngine('device')}>روی دستگاه</button>
        {engines.map((e) => <button key={e.id} className={'chip' + (engine === e.id ? ' on' : '')} onClick={() => setEngine(e.id)}>{e.label}</button>)}
      </div>}
      {hosted && <label className="packrow small"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>اجازه می‌دهم این عکس برای خواندن به سرویس بیرونی فرستاده شود.</span></label>}
      <label className="pill block" style={{ marginTop: 8, textAlign: 'center' }}>
        {photo ? 'عکس دیگر' : 'انتخاب عکس الهام'}<input hidden type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} disabled={hosted && !consent} />
      </label>
      {photo && <div className="row" style={{ gap: 10, marginTop: 12, alignItems: 'flex-start' }}>
        <img src={photo} alt="عکس الهام" style={{ width: 110, borderRadius: 12 }} />
        <div className="grow">
          {busy ? <p className="muted">در حال خواندن…</p> : <>
            <b className="small">تکه‌ها (اگر اشتباه است، درستش کن)</b>
            {pieces.map((p, i) => (
              <div key={i} className="row" style={{ gap: 4, marginTop: 6 }}>
                <select className="input" value={p.category} onChange={(e) => setP(i, { category: e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <select className="input" value={p.color} onChange={(e) => setP(i, { color: e.target.value })}>{Object.entries(COLORS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                <button className="ib" aria-label="حذف تکه" onClick={() => setPieces((x) => x.filter((_, j) => j !== i))}><Icon n="close" s={16} /></button>
              </div>))}
            <button className="ulink small" style={{ marginTop: 6 }} onClick={() => setPieces((x) => [...x, { category: 'shoes', color: 'black', confidence: 1 }])}>+ تکه</button>
            {!pieces.length && <p className="muted small">تکه‌ای پیدا نشد؛ دستی اضافه کن.</p>}
          </>}
        </div>
      </div>}
      {err && <p className="warn small">{err}</p>}
      {!busy && pieces.length > 0 && <>
        <h2 className="sec">از کمد خودت</h2>
        {look.ids.length ? <div className="lookcard"><FlatLay ids={look.ids} byId={byId} />
          {look.missing.length > 0 && <p className="warn small">کم دارد: {look.missing.join('، ')}</p>}
          <button className="pill small" onClick={() => up((x) => saveLook(x, { id: uid(), ids: look.ids, title: 'از روی الهام', reason: 'نزدیک‌ترین تکه‌های کمدت به عکس', occasion: 'daily', source: 'manual', createdAt: '' }), 'در لوک‌بوک ذخیره شد')}>ذخیره در لوک‌بوک</button>
        </div> : <p className="muted">هیچ تکه‌ای از این استایل در کمدت نیست.</p>}
        {matches.map((m, i) => (
          <div key={i} className="card" style={{ marginTop: 8 }}>
            <b className="small">{CATEGORIES[m.piece.category]} {colorLabel(m.piece.color)}</b>
            {m.best ? <div className="row" style={{ marginTop: 6 }}><div className="dthumb"><Pic g={m.best} /></div><span className="grow">{m.best.name} <small className="muted">· {m.quality === 'same' ? 'همان رنگ' : 'رنگ نزدیک'}</small></span></div>
              : <p className="warn small">{noMatchText(m)}</p>}
            {(() => { const sh = shopMatches(m.piece); return sh.length ? <p className="muted small" style={{ marginTop: 6 }}>مشابه در <b>فروشگاه نمونه</b> (داده‌ی آزمایشی، بدون قیمت): {sh.map((x) => x.name).join('، ')}
              {' '}<button className="ulink small" onClick={() => up((st) => addWish(st, { id: sh[0].id, name: sh[0].name, category: sh[0].category, color: sh[0].color, occasions: ['daily'], merchant: sh[0].merchant, sample: true }), 'به آرزوها اضافه شد (نمونه)')}>+ آرزوها</button></p> : null; })()}
          </div>))}
        <p className="muted small">فروشگاه‌ها فقط با اجازه‌ی خودشان وصل می‌شوند؛ تا آن موقع پیشنهادهای خرید نمونه‌اند.</p>
      </>}
      </>}
    </div>
  );
}
