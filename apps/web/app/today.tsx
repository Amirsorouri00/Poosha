'use client';
// v3 shell pieces and the Today tab: date + wordmark + avatar header, today's look as a flat-lay card, floating dock.
import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES, OCCASIONS, colorLabel, fa, faDate, markWorn, planLook, rateLook, saveLook, seasonFor, styleRules, today, unsaveLook,
  type Garment, type Look, type Occasion, type State, type WeatherNow,
} from '@poosha/core';
import { cityCoords, fetchWeather } from '@poosha/core/weather';
import { tabs } from '@poosha/ui';
import { Icon, Pic, Sheet } from './kit';

export type Tab = 'today' | 'discover' | 'stylist' | 'closet' | 'lookbook' | 'plan';
type Up = (f: (x: State) => State, msg?: string) => void;
type ById = (id: string) => Garment | undefined;

export function Header({ name, onDate, onAvatar }: { name: string; onDate: () => void; onAvatar: () => void }) {
  const d = today();
  return (
    <header className="apphead">
      <button className="datebtn" onClick={onDate} aria-label="تقویم"><Icon n="cal" s={26} w={1.5} /><b>{faDate(d, { day: 'numeric' })}</b><span><small>امروز</small><small>{faDate(d, { month: 'long' })}</small></span></button>
      <div className="wordmark" aria-label="پوشا">پوشا<small>POOSHA</small></div>
      <button className="avatar" onClick={onAvatar} aria-label="نمایه">{(name || 'پ')[0]}</button>
    </header>
  );
}

export function Dock({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  return (
    <nav className="dock" aria-label="بخش‌ها">
      {tabs.map((t) => (
        <button key={t.key} className={'dk' + (tab === t.key ? ' on' : '')} onClick={() => go(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
          {t.icon === 'orb' ? <span className="orb" aria-hidden /> : <Icon n={t.icon} s={25} w={tab === t.key ? 2 : 1.5} />}
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

const BIG = new Set(['top', 'dress', 'bottom']);
const key = (ids: string[]) => [...ids].sort().join('|');

/** Product flat-lay: tops/dresses/bottoms large on one side, layers, shoes, bags and accessories on the other. */
export function FlatLay({ ids, byId, compact }: { ids: string[]; byId: ById; compact?: boolean }) {
  const gs = ids.map(byId).filter(Boolean) as Garment[];
  const big = gs.filter((g) => BIG.has(g.category)), small = gs.filter((g) => !BIG.has(g.category));
  return (
    <div className={'flatlay' + (compact ? ' compact' : '')}>
      {[big, small].filter((c) => c.length).map((col, i) => (
        <div key={i} className={'flcol' + (i === 0 && big.length ? ' big' : '')}>{col.map((g) => <Pic key={g.id} g={g} className="fl" />)}</div>
      ))}
    </div>
  );
}

/** Today's weather for the profile city, cached for an hour. Only runs after the user turned weather on. */
function useWeather(city: string, on: boolean): WeatherNow | null | 'off' {
  const [w, setW] = useState<WeatherNow | null | 'off'>(on ? null : 'off');
  useEffect(() => {
    if (!on) { setW('off'); return; }
    const k = 'poosha.weather', now = Date.now();
    try { const c = JSON.parse(localStorage.getItem(k) || 'null'); if (c && c.city === city && now - c.at < 3_600_000) { setW(c.w); return; } } catch { /* refetch */ }
    setW(null);
    fetchWeather(city).then((x) => { setW(x); if (x) localStorage.setItem(k, JSON.stringify({ city, at: now, w: x })); });
  }, [city, on]);
  return w;
}

function WeatherCard({ w, city, on, enable }: { w: WeatherNow | null | 'off'; city: string; on: boolean; enable: (v: boolean) => void }) {
  if (!cityCoords(city)) return null;
  if (!on) return (
    <div className="wx ask"><Icon n="sun" s={22} /><span className="grow">لباس‌ها را با هوای امروز {city} هماهنگ کنم؟ فقط نام شهر به Open-Meteo فرستاده می‌شود.</span>
      <button className="pill small" onClick={() => enable(true)}>بله</button></div>);
  if (!w || w === 'off') return <div className="wx muted"><span className="spinner dark" />هوای {city}…</div>;
  return (
    <div className="wx"><b className="wxt">{fa(w.tempC)}°</b>
      <span className="grow">{city} · {w.label}{w.rain ? ' · احتمال باران' : ''}<small className="muted">بیشینه {fa(w.hiC)}° · کمینه {fa(w.loC)}° · حس {fa(w.feelsC)}°</small></span>
      <button className="ulink small" onClick={() => enable(false)}>خاموش</button></div>);
}

export function Today({ s, up, byId, go }: { s: State; up: Up; byId: ById; go: (t: Tab) => void }) {
  const [occ, setOcc] = useState<Occasion>(() => (new Date().getDay() === 5 ? 'cafe' : 'work'));
  const [v, setV] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const wxOn = !!s.profile.weather;
  const wx = useWeather(s.profile.city, wxOn);
  const weather = wx && wx !== 'off' ? wx : undefined;
  const [details, setDetails] = useState(false);
  const [pickOcc, setPickOcc] = useState(false);
  const planned = s.plan.find((p) => p.date === today());
  const res = useMemo(() => styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }, 4, seasonFor(weather), { weather, taste: s.profile.taste }), [s.wardrobe, occ, weather, s.profile.taste]);
  const looks = res.ok ? res.looks.filter((l) => !hidden.includes(key(l.ids))) : [];
  const look: Look | null = planned ? { id: planned.id, ids: planned.ids, title: planned.title, occasion: occ, source: 'manual', createdAt: today() } : looks.length ? looks[v % looks.length] : null;
  const saved = look && s.saved.some((l) => key(l.ids) === key(look.ids));
  const isPlanned = look && planned && key(planned.ids) === key(look.ids);
  return (
    <>
      <div className="strip"><span>استایل‌های امروز</span><span className="muted">از کمد خودت</span></div>
      <WeatherCard w={wx} city={s.profile.city} on={wxOn} enable={(v) => up((x) => ({ ...x, profile: { ...x.profile, weather: v } }))} />
      {look ? <>
        <div className="looktitle"><h1>{look.title}</h1><span>{planned ? 'برنامه‌ی امروز' : OCCASIONS[occ].label}</span></div>
        <div className="lookcard">
          <FlatLay ids={look.ids} byId={byId} />
          <div className="lookactions">
            {!planned && <button className="cbtn" aria-label="نپسندیدم" onClick={() => { setHidden((h) => [...h, key(look.ids)]); up((x) => rateLook(x, look.ids, -1), 'این ترکیب دیگر پیشنهاد نمی‌شود و سلیقه‌ات ثبت شد'); }}><Icon n="down" s={20} /></button>}
            {!planned && <button className="cbtn" aria-label="پسندیدم" onClick={() => up((x) => rateLook(x, look.ids, 1), 'ثبت شد · ترکیب‌های شبیه این بیشتر می‌آید')}><Icon n="up" s={20} /></button>}
            <span className="grow" />
            <button className="cbtn txt" onClick={() => setDetails(true)}>جزئیات</button>
            <button className={'cbtn' + (isPlanned ? ' on' : '')} aria-label="برای امروز" onClick={() => !isPlanned && up((x) => planLook(x, today(), look.ids, look.title), 'برای امروز برنامه‌ریزی شد')}><Icon n="cal" s={20} /></button>
            <button className={'cbtn' + (saved ? ' on' : '')} aria-label="ذخیره در لوک‌بوک" onClick={() => saved ? up((x) => unsaveLook(x, x.saved.find((l) => key(l.ids) === key(look.ids))!.id), 'از لوک‌بوک برداشته شد') : up((x) => saveLook(x, look), 'در لوک‌بوک ذخیره شد')}><Icon n="bookmark" s={20} /></button>
          </div>
        </div>
        <div className="below">
          {!planned && looks.length > 1 && <button className="pill light" onClick={() => setV((x) => x + 1)}><Icon n="swap" s={20} />استایل دیگر</button>}
          <span className="grow" />
          <button className="ulink" onClick={() => (planned ? go('stylist') : setPickOcc(true))}>برای یک موقعیت خاص</button>
        </div>
        {!planned && looks.length > 1 && <>
          <h2 className="sec">پیشنهادهای دیگر</h2>
          <div className="morelooks">{looks.map((l, i) => i === v % looks.length ? null : (
            <button key={l.id} className="minilook" onClick={() => setV(i)}><FlatLay ids={l.ids} byId={byId} compact /><span>{l.title}</span></button>))}</div>
        </>}
      </> : (
        <div className="lookcard empty"><p>{!res.ok ? res.reason : 'برای امروز ترکیبی نماند.'}</p>
          <button className="pill" onClick={() => (res.ok ? setHidden([]) : go('closet'))}>{res.ok ? 'نمایش دوباره' : 'افزودن لباس'}</button></div>
      )}

      {details && look && <Sheet close={() => setDetails(false)}>
        <h2 style={{ marginTop: 4 }}>{look.title}</h2>
        {look.reason && <p className="muted" style={{ marginTop: -4 }}>{look.reason}</p>}
        {look.ids.map((id) => { const g = byId(id); return g ? (
          <div key={id} className="drow"><div className="dthumb"><Pic g={g} /></div><div className="grow"><b>{g.name}</b><div className="muted small">{CATEGORIES[g.category]} · {colorLabel(g.color)}{g.wearCount ? ` · ${fa(g.wearCount)} بار پوشیده` : ''}</div></div></div>) : null; })}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="pill grow" onClick={() => { up((x) => markWorn(x, look.ids), 'ثبت شد · امروز پوشیدی'); setDetails(false); }}>امروز پوشیدمش</button>
          <button className="pill outline" onClick={() => { setDetails(false); go('stylist'); }}><Icon n="spark" s={18} />تغییر با استایلیست</button>
        </div>
      </Sheet>}
      {pickOcc && <Sheet close={() => setPickOcc(false)}>
        <h2 style={{ marginTop: 4 }}>امروز کجا می‌روی؟</h2>
        <div className="occgrid">{(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
          <button key={o} className={'occ' + (o === occ ? ' on' : '')} onClick={() => { setOcc(o); setV(0); setHidden([]); setPickOcc(false); }}><b>{OCCASIONS[o].label}</b><span>{OCCASIONS[o].title}</span></button>))}</div>
        <button className="ulink" style={{ marginTop: 14 }} onClick={() => { setPickOcc(false); go('stylist'); }}>یا به استایلیست بگو دقیقاً چه می‌خواهی</button>
      </Sheet>}
    </>
  );
}

export function Discover() {
  return (
    <div className="lookcard empty" style={{ marginTop: 14 }}>
      <Icon n="bulb" s={30} />
      <p>کشف به‌زودی: استایل‌های دیگران و الهام‌ها. تا آن موقع، استایلیست و کمدت آماده‌اند.</p>
    </div>
  );
}
