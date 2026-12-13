'use client';
// Trips: build a multi-city trip, get an outfit per event from the closet (forecast-aware when allowed),
// swap single events, add extra events, pack with a checklist, and copy the plan to the calendar.
import { useState } from 'react';
import { CATEGORIES, OCCASIONS, fa, faDate, planLook, today, uid, type Garment, type Occasion, type State } from '@poosha/core';
import { CITIES, fetchTripForecast } from '@poosha/core/weather';
import { newTrip, packingList, planTrip, removeTrip, swapEvent, tripErrors, upsertTrip, type Forecast, type Trip, type TripStop } from '@poosha/core/trip';
import { Icon, Pic, Sheet } from './kit';
import { FlatLay } from './today';

type Up = (f: (x: State) => State, msg?: string) => void;
type ById = (id: string) => Garment | undefined;
const plus = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return today(x); };
const FC = 'poosha.tripForecast';
const loadFc = (id: string): Forecast => { try { return JSON.parse(localStorage.getItem(FC) || '{}')[id] ?? {}; } catch { return {}; } };
const saveFc = (id: string, f: Forecast) => { try { const all = JSON.parse(localStorage.getItem(FC) || '{}'); all[id] = f; localStorage.setItem(FC, JSON.stringify(all)); } catch { /* full */ } };

export function Trips({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  const [building, setBuilding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const trips = s.trips ?? [];
  const trip = trips.find((t) => t.id === open);
  return (
    <>
      <div className="row" style={{ alignItems: 'baseline', marginTop: 10 }}><h2 className="sec grow" style={{ margin: 0 }}>سفرها</h2>
        <button className="pill small" onClick={() => setBuilding(true)}>+ سفر تازه</button></div>
      {trips.length ? trips.map((t) => (
        <button key={t.id} className="card tripcard" onClick={() => setOpen(t.id)}>
          <b>{t.title}</b>
          <span className="muted small">{faDate(t.stops[0].from, { day: 'numeric', month: 'long' })} تا {faDate(t.stops.at(-1)!.to, { day: 'numeric', month: 'long' })} · {fa(t.events.length)} رویداد · {fa(packingList(s.wardrobe, t).length)} تکه</span>
        </button>)) : <p className="muted small">برای سفر چندشهره، استایل هر روز و فهرست چمدان را بساز.</p>}
      {building && <TripBuilder s={s} close={() => setBuilding(false)} done={(t) => { up((x) => upsertTrip(x, t), 'سفر ساخته شد'); setBuilding(false); setOpen(t.id); }} />}
      {trip && <TripPage s={s} up={up} byId={byId} trip={trip} close={() => setOpen(null)} />}
    </>
  );
}

function TripBuilder({ s, close, done }: { s: State; close: () => void; done: (t: Trip) => void }) {
  const start = plus(today(), 7);
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState<TripStop[]>([{ city: 'تهران', from: start, to: plus(start, 1) }, { city: 'شیراز', from: plus(start, 2), to: plus(start, 4) }]);
  const [useWx, setUseWx] = useState(!!s.profile.weather);
  const [busy, setBusy] = useState(false);
  const errs = tripErrors(stops);
  const set = (i: number, p: Partial<TripStop>) => setStops((x) => x.map((y, j) => (j === i ? { ...y, ...p } : y)));
  const make = async () => {
    setBusy(true);
    const t = newTrip(title, stops, uid);
    const fc = useWx ? await fetchTripForecast(t.stops) : {};
    saveFc(t.id, fc);
    done(planTrip(s.wardrobe, t, fc, s.profile.taste).trip);
    setBusy(false);
  };
  return (
    <Sheet close={close}>
      <h2 style={{ marginTop: 4 }}>سفر تازه</h2>
      <label className="field"><span>نام سفر (اختیاری)</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={stops.map((x) => x.city).join('، ')} /></label>
      {stops.map((st, i) => (
        <div key={i} className="stoprow">
          <select className="input" value={st.city} onChange={(e) => set(i, { city: e.target.value })} aria-label="شهر">{Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}</select>
          <label><small>از {faDate(st.from, { day: 'numeric', month: 'short' })}</small><input className="input" type="date" dir="ltr" value={st.from} onChange={(e) => set(i, { from: e.target.value })} /></label>
          <label><small>تا {faDate(st.to, { day: 'numeric', month: 'short' })}</small><input className="input" type="date" dir="ltr" value={st.to} onChange={(e) => set(i, { to: e.target.value })} /></label>
          {stops.length > 1 && <button className="ib" aria-label="حذف شهر" onClick={() => setStops((x) => x.filter((_, j) => j !== i))}><Icon n="close" s={16} /></button>}
        </div>))}
      <button className="ulink small" onClick={() => { const l = stops.at(-1)!; setStops((x) => [...x, { city: 'اصفهان', from: plus(l.to, 1), to: plus(l.to, 2) }]); }}>+ شهر دیگر</button>
      <label className="row consent"><input type="checkbox" checked={useWx} onChange={(e) => setUseWx(e.target.checked)} />
        از پیش‌بینی هوا استفاده کن (فقط نام شهرها به Open-Meteo فرستاده می‌شود؛ تا ۱۶ روز آینده)</label>
      {errs.map((e) => <p key={e} className="warn small">{e}</p>)}
      <button className="pill block" disabled={!!errs.length || busy} onClick={make}>{busy ? 'در حال ساختن…' : 'ساختن استایل‌ها و چمدان'}</button>
    </Sheet>
  );
}

const EXTRA: Occasion[] = ['party', 'formal', 'work', 'cafe', 'gym'];

function TripPage({ s, up, byId, trip, close }: { s: State; up: Up; byId: ById; trip: Trip; close: () => void }) {
  const [fc] = useState<Forecast>(() => loadFc(trip.id));
  const [adding, setAdding] = useState<string | null>(null);
  const save = (t: Trip, msg?: string) => up((x) => upsertTrip(x, t), msg);
  const replan = (t: Trip, keepOthers: string[]) => planTrip(s.wardrobe, t, fc, s.profile.taste, keepOthers);
  const { missing } = planTrip(s.wardrobe, trip, fc, s.profile.taste, trip.events.map((e) => e.id));
  const notDressed = trip.events.filter((e) => !trip.looks[e.id]?.length);
  const pack = packingList(s.wardrobe, trip);
  const packed = pack.filter((p) => trip.packed[p.g.id]).length;
  const days = [...new Set(trip.events.map((e) => e.date))].sort();
  return (
    <div className="page">
      <div className="pagehead"><button className="ib" aria-label="بستن" onClick={close}><Icon n="close" /></button><b>{trip.title}</b>
        <button className="ib" aria-label="حذف سفر" onClick={() => { up((x) => removeTrip(x, trip.id), 'سفر حذف شد'); close(); }}><Icon n="trash" s={18} /></button></div>
      <p className="muted small" style={{ marginTop: 0 }}>{trip.stops.map((x) => `${x.city} ${faDate(x.from, { day: 'numeric', month: 'short' })}–${faDate(x.to, { day: 'numeric', month: 'short' })}`).join(' · ')}</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="pill small" onClick={() => up((x) => trip.events.reduce((st, e) => trip.looks[e.id]?.length ? planLook(st, e.date, trip.looks[e.id], `${trip.title} · ${e.title}`) : st, x), 'به تقویم اضافه شد')}><Icon n="cal" s={16} />افزودن به تقویم</button>
        <span className="muted small">{fa(pack.length)} تکه برای {fa(trip.events.length)} رویداد</span>
      </div>
      {days.map((d) => {
        const evs = trip.events.filter((e) => e.date === d), w = fc[evs[0].city]?.[d];
        return (
          <section key={d} className="tripday">
            <div className="row" style={{ alignItems: 'baseline' }}><b className="grow">{faDate(d)} · {evs[0].city}</b>
              <span className="muted small">{w ? `${w.label} · بیشینه ${fa(w.hiC)}° · کمینه ${fa(w.loC)}°${w.rain ? ' · باران' : ''}` : 'بدون پیش‌بینی'}</span></div>
            {evs.map((e) => (
              <div key={e.id} className="card tripev">
                <div className="row"><b className="grow">{e.title}</b>
                  {trip.looks[e.id]?.length ? <button className="ib soft" aria-label="استایل دیگر" onClick={() => save(swapEvent(s.wardrobe, trip, e.id, fc, s.profile.taste))}><Icon n="swap" s={18} /></button> : null}
                  {trip.events.filter((x) => x.date === d).length > 1 && <button className="ib" aria-label="حذف رویداد" onClick={() => { const { [e.id]: _, ...looks } = trip.looks; save({ ...trip, events: trip.events.filter((x) => x.id !== e.id), looks }); }}><Icon n="close" s={16} /></button>}
                </div>
                <div className="chips">{(['travel', 'daily', ...EXTRA] as Occasion[]).map((o) => <button key={o} className={'chip' + (e.occasion === o ? ' on' : '')} onClick={() => {
                  const t = { ...trip, events: trip.events.map((x) => x.id === e.id ? { ...x, occasion: o, title: `${OCCASIONS[o].label} · ${x.city}` } : x) };
                  save(replan(t, t.events.map((x) => x.id).filter((id) => id !== e.id)).trip);
                }}>{OCCASIONS[o].label}</button>)}</div>
                {trip.looks[e.id]?.length ? <FlatLay ids={trip.looks[e.id]} byId={byId} compact /> : <p className="warn small">{missing.find((m) => m.eventId === e.id)?.reason ?? 'برای این رویداد ترکیبی پیدا نشد.'}</p>}
              </div>))}
            <button className="ulink small" onClick={() => setAdding(d)}>+ رویداد دیگر در این روز</button>
          </section>);
      })}
      {notDressed.length > 0 && <p className="warn small">{fa(notDressed.length)} رویداد استایل ندارد؛ لباس اضافه کن یا مناسبت را عوض کن.</p>}
      <h2 className="sec">چمدان <small className="muted">{fa(packed)} از {fa(pack.length)}</small></h2>
      <div className="card">{pack.map(({ g, uses }) => (
        <label key={g.id} className="packrow"><input type="checkbox" checked={!!trip.packed[g.id]} onChange={(ev) => save({ ...trip, packed: { ...trip.packed, [g.id]: ev.target.checked } })} />
          <div className="dthumb"><Pic g={g} /></div><span className="grow">{g.name}<small className="muted"> · {CATEGORIES[g.category]}</small></span><small className="muted">{fa(uses)} بار</small></label>))}
      </div>
      {adding && <Sheet close={() => setAdding(null)}>
        <h2 style={{ marginTop: 4 }}>{faDate(adding)}</h2>
        <div className="occgrid">{EXTRA.map((o) => <button key={o} className="occ" onClick={() => {
          const city = trip.events.find((x) => x.date === adding)!.city;
          const ev = { id: uid(), date: adding, city, occasion: o, title: `${OCCASIONS[o].label} · ${city}` };
          const t = { ...trip, events: [...trip.events, ev] };
          save(replan(t, trip.events.map((x) => x.id)).trip, 'رویداد اضافه شد'); setAdding(null);
        }}><b>{OCCASIONS[o].label}</b><span>{OCCASIONS[o].title}</span></button>)}</div>
      </Sheet>}
    </div>
  );
}
