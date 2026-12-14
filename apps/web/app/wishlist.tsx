'use client';
// Wishlist: pieces you might buy, styled with your own closet first. Prices only as you type them; no alerts without a feed.
import { useState } from 'react';
import { CATEGORIES, COLORS, OCCASIONS, fa, uid, type Category, type Garment, type Occasion, type State } from '@poosha/core';
import { PRICE_ALERTS, addWish, asGarment, parsePrice, buyWish, fitWithCloset, removeWish, type Wish } from '@poosha/core/wish';
import { Icon, Pic, Sheet, resize } from './kit';
import { FlatLay } from './today';

type Up = (f: (x: State) => State, msg?: string) => void;
const wishG = asGarment;

export function Wishlist({ s, up, byId }: { s: State; up: Up; byId: (id: string) => Garment | undefined }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = s.wishlist ?? [];
  const w = list.find((x) => x.id === open);
  const by = (id: string) => (w && id === 'wish:' + w.id ? wishG(w) : byId(id));
  const fit = w ? fitWithCloset(s.wardrobe, w) : null;
  return (
    <div style={{ marginTop: 10 }}>
      <div className="row" style={{ alignItems: 'baseline' }}><h2 className="sec grow" style={{ margin: 0 }}>آرزوها</h2><button className="pill small" onClick={() => setAdding(true)}>+ تکه</button></div>
      <p className="muted small">قبل از خرید ببین با کمدت چند استایل می‌سازد. {PRICE_ALERTS.why}</p>
      {list.length ? <div className="grid">{list.map((x) => (
        <button key={x.id} className="tile" onClick={() => setOpen(x.id)}><Pic g={wishG(x)} /><div className="cap">{x.name}{x.sample && <small className="muted"> · نمونه</small>}</div></button>))}</div>
        : <p className="muted">هنوز خالی است. از «کشف» یا با «+ تکه» اضافه کن.</p>}
      {adding && <WishForm close={() => setAdding(false)} save={(x) => { up((st) => addWish(st, x), 'به آرزوها اضافه شد'); setAdding(false); }} />}
      {w && fit && <Sheet close={() => setOpen(null)}>
        <div className="row"><div className="dthumb"><Pic g={wishG(w)} /></div><div className="grow"><b>{w.name}</b><br /><small className="muted">{CATEGORIES[w.category]}{w.price ? ` · ${fa(w.price.toLocaleString('en'))} تومان ${w.note ? '' : '(وارد شده توسط تو)'}` : ''}{w.merchant ? ` · ${w.merchant}` : ''}{w.note && <><br />{w.note}</>}{w.sample ? ' · فروشگاه نمونه' : ''}</small></div></div>
        {w.url && <a className="ulink small" href={w.url} target="_blank" rel="noreferrer noopener">صفحه‌ی محصول</a>}
        <p className="small" style={{ marginTop: 10 }}>{fit.looks.length ? `با ${fa(fit.pairs)} تکه از کمدت، ${fa(fit.looks.length)} استایل می‌سازد.` : 'با کمد فعلی‌ات استایل کاملی نمی‌سازد.'}</p>
        {fit.similar.length > 0 && <p className="warn small">مشابهش را داری: {fit.similar.map((g) => g.name).join('، ')}</p>}
        {fit.looks.map((l) => <div key={l.ids.join()} className="lookcard" style={{ marginTop: 8 }}><b className="small">{l.title}</b><FlatLay ids={l.ids} byId={by} compact /></div>)}
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          {!w.sample && <button className="pill small" onClick={() => { up((st) => buyWish(st, w.id, uid()), 'به کمد اضافه شد'); setOpen(null); }}>خریدم، به کمد ببر</button>}
          <button className="pill small outline" onClick={() => { up((st) => removeWish(st, w.id)); setOpen(null); }}>حذف</button>
        </div>
      </Sheet>}
    </div>
  );
}

function WishForm({ close, save }: { close: () => void; save: (w: Omit<Wish, 'addedAt'>) => void }) {
  const [name, setName] = useState(''), [category, setCat] = useState<Category>('top'), [color, setColor] = useState('black');
  const [occ, setOcc] = useState<Occasion[]>(['daily']), [price, setPrice] = useState(''), [url, setUrl] = useState(''), [image, setImage] = useState<string>();
  const n = parsePrice(price);
  const okUrl = !url || /^https?:\/\//.test(url);
  return (
    <Sheet close={close}>
      <h2 style={{ marginTop: 4 }}>تکه‌ی آرزو</h2>
      <label className="pill small outline" style={{ display: 'inline-block' }}>{image ? 'عکس انتخاب شد' : 'عکس (اختیاری)'}<input hidden type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImage(await resize(f, 512)); }} /></label>
      <label className="field"><span>نام</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
      <div className="row" style={{ gap: 6 }}>
        <select className="input" value={category} onChange={(e) => setCat(e.target.value as Category)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" value={color} onChange={(e) => setColor(e.target.value)}>{Object.entries(COLORS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      </div>
      <div className="chips wrap" style={{ marginTop: 8 }}>{(Object.keys(OCCASIONS) as Occasion[]).map((o) => <button key={o} className={'chip' + (occ.includes(o) ? ' on' : '')} onClick={() => setOcc((x) => x.includes(o) ? x.filter((y) => y !== o) : [...x, o])}>{OCCASIONS[o].label}</button>)}</div>
      <label className="field"><span>قیمت به تومان (اختیاری، خودت وارد کن)</span><input className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
      <label className="field"><span>لینک (اختیاری)</span><input className="input" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://" /></label>
      {!okUrl && <p className="warn small">لینک باید با https:// شروع شود.</p>}
      <button className="pill block" disabled={!okUrl || !occ.length} onClick={() => save({ id: uid(), name, category, color, occasions: occ, image, price: n, url: url || undefined })}>ذخیره</button>
    </Sheet>
  );
}
