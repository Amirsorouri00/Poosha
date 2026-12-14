'use client';
// Shops and brands on the web: picks for your closet, brands, all products by style; bookmark to buy.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, fa, type Category, type Garment, type State } from '@poosha/core';
import { asWish, bookmark, brandsOf, isBookmarked, priceText, recommend, sampleProducts, sourceText, STYLES, type Brand, type ShopProduct } from '@poosha/core/shop';
import { asGarment, fitWithCloset } from '@poosha/core/wish';
import { clientFor } from './api';
import { Pic, Sheet } from './kit';
import { FlatLay } from './today';

type Up = (f: (x: State) => State, msg?: string) => void;

export function Shops({ s, up, byId, api }: { s: State; up: Up; byId: (id: string) => Garment | undefined; api: string }) {
  const [tab, setTab] = useState<'picks' | 'brands' | 'all'>('picks');
  const [products, setProducts] = useState<ShopProduct[] | null>(null), [note, setNote] = useState('');
  const [brand, setBrand] = useState<Brand | null>(null), [style, setStyle] = useState<string>(), [cat, setCat] = useState<Category>(), [q, setQ] = useState('');
  const [open, setOpen] = useState<ShopProduct | null>(null);
  useEffect(() => {
    const fallback = (why: string) => { setProducts(sampleProducts()); setNote(why); };
    if (!api) return fallback('سرور پوشا تنظیم نشده؛ کاتالوگ نمونه نشان داده می‌شود.');
    clientFor(api).shops.products({ limit: 500 }).then((r) => (r.products.length ? setProducts(r.products) : fallback('هنوز محصولی از فروشگاه‌ها جمع نشده؛ کاتالوگ نمونه نشان داده می‌شود.')))
      .catch(() => fallback('سرور پوشا در دسترس نیست؛ کاتالوگ نمونه نشان داده می‌شود.'));
  }, [api]);
  const picks = useMemo(() => (products ? recommend(products, s.wardrobe, s.profile.styles ?? [], 15) : []), [products, s.wardrobe, s.profile.styles]);
  const brands = useMemo(() => (products ? brandsOf(products).filter((b) => b.slug !== 'none') : []), [products]);
  const list = (products ?? []).filter((p) => (!brand || (p.brandSlug === brand.slug && p.shop === brand.shop)) && (!style || p.styles.includes(style)) && (!cat || p.category === cat) && (!q || p.title.includes(q)));
  const wish = open ? { ...asWish(open), addedAt: '' } : null;
  const fit = wish ? fitWithCloset(s.wardrobe.filter((g) => !g.sample), wish) : null;
  const by = (id: string) => (wish && id === 'wish:' + wish.id ? asGarment(wish) : byId(id));
  const tile = (p: ShopProduct, why?: string) => (
    <button key={p.shop + p.id} className="tile" style={why ? { display: 'flex', gap: 10, textAlign: 'start', width: '100%' } : undefined} onClick={() => setOpen(p)}>
      <div style={why ? { width: 90, flex: 'none' } : undefined}><Pic g={{ ...p, name: p.title }} /></div>
      <div className="cap" style={{ textAlign: 'start' }}>{p.title}<br /><small className="muted">{p.brand !== 'بدون برند' ? p.brand + ' · ' : ''}{p.shopLabel}</small>
        {p.priceFinal ? <><br /><b className="small">{priceText(p)}</b></> : null}{why && <><br /><small className="muted">{why}</small></>}
        {isBookmarked(s, p) && <><br /><small>نشان شده برای خرید</small></>}</div>
    </button>
  );
  return (
    <div style={{ marginTop: 10 }}>
      <div className="chips">
        {([['picks', 'برای کمد تو'], ['brands', 'برندها'], ['all', 'همه']] as const).map(([k, l]) => <button key={k} className={'chip' + (tab === k && !brand ? ' on' : '')} onClick={() => { setTab(k); setBrand(null); }}>{l}</button>)}
        {brand && <button className="chip on">{brand.name}</button>}
      </div>
      {note && <p className="warn small">{note}</p>}
      {!products ? <p className="muted">در حال بارگذاری…</p> : brand || tab === 'all' ? <>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجو در نام محصول" />
        <div className="chips" style={{ marginTop: 6 }}>{STYLES.map((x) => <button key={x} className={'chip' + (style === x ? ' on' : '')} onClick={() => setStyle(style === x ? undefined : x)}>{x}</button>)}</div>
        <div className="chips">{(Object.keys(CATEGORIES) as Category[]).map((k) => <button key={k} className={'chip' + (cat === k ? ' on' : '')} onClick={() => setCat(cat === k ? undefined : k)}>{CATEGORIES[k]}</button>)}</div>
        <p className="muted small">{fa(list.length)} محصول</p>
        <div className="grid">{list.slice(0, 120).map((p) => tile(p))}</div>
      </> : tab === 'brands' ? <>
        <p className="muted small">{fa(brands.length)} برند</p>
        <div className="grid">{brands.map((b) => <button key={b.shop + b.slug} className="tile" onClick={() => setBrand(b)}><Pic g={{ category: 'top', color: 'grey', image: b.image }} /><div className="cap">{b.name}<br /><small className="muted">{fa(b.count)} محصول · {b.shopLabel}</small></div></button>)}</div>
      </> : <>
        <p className="muted small">محصول‌هایی که با لباس‌های خودت استایل کامل می‌سازند{s.profile.styles?.length ? ` و به سبک ${s.profile.styles.join('، ')} می‌خورند` : ''}. تکه‌هایی که مشابهش را داری کنار گذاشته شده‌اند.</p>
        {picks.length ? picks.map((x) => tile(x.product, x.why)) : <p className="muted">با کمد فعلی‌ات پیشنهادی پیدا نشد. چند لباس واقعی به کمد اضافه کن.</p>}
      </>}
      {open && fit && <Sheet close={() => setOpen(null)}>
        <div className="row" style={{ gap: 12 }}><div className="dthumb"><Pic g={{ ...open, name: open.title }} /></div>
          <div className="grow"><b>{open.title}</b><br /><small className="muted">{open.brand !== 'بدون برند' ? open.brand : ''}</small>
            {open.priceFinal ? <><br /><b>{priceText(open)}</b></> : null}<br /><small className="muted">{sourceText(open)}</small></div></div>
        <div className="chips">{open.styles.map((x) => <span key={x} className="chip">{x}</span>)}</div>
        <p className="small">{fit.looks.length ? `با ${fa(fit.pairs)} تکه از کمدت ${fa(fit.looks.length)} استایل می‌سازد.` : 'با کمد فعلی‌ات استایل کاملی نمی‌سازد.'}</p>
        {fit.similar.length > 0 && <p className="warn small">مشابهش را داری: {fit.similar.map((g) => g.name).join('، ')}</p>}
        {fit.looks.map((l) => <div key={l.ids.join()} className="lookcard" style={{ marginTop: 8 }}><b className="small">{l.title}</b><FlatLay ids={l.ids} byId={by} compact /></div>)}
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="pill small" disabled={isBookmarked(s, open)} onClick={() => up((x) => bookmark(x, open), 'برای خرید نشان شد؛ در «آرزوها»')}>{isBookmarked(s, open) ? 'نشان شده' : 'نشان کردن برای خرید'}</button>
          {open.url && <a className="pill small outline" href={open.url} target="_blank" rel="noreferrer noopener">دیدن در {open.shopLabel}</a>}
        </div>
      </Sheet>}
    </div>
  );
}
