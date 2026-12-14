'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIES, OCCASIONS, SEASONS, COLORS, clearSamples, colorHex, colorLabel, fa, faDate, initialState, markWorn, migrate,
  parseRequest, planLook, removeGarment, saveLook, stats, styleRules, today, uid, unplan, unsaveLook, upsertGarment,
  type Category, type Garment, type Look, type Occasion, type Season, type State, type StyleResult,
} from '@poosha/core';
import { clientFor, useAccount, type SyncStatus } from './api';
import { Icon, Pic, Sheet, resize } from './kit';
import { AddSheet, Closet, ItemPage, ReceiptSheet, Review } from './closet';
import { SelectSheet } from './select';
import { parseProductPage } from '@poosha/core/product';
import { followUp, historyNote, keepChat, replyFor, type ChatTurn } from '@poosha/core/chat';
import { MONTHS, WEEKDAYS, addToDay, entriesOn, monthGrid, monthStats, shiftMonth, toJalali } from '@poosha/core/calendar';
import { Discover } from './discover';
import { Dock, FlatLay, Header, Today, type Tab } from './today';
import { Trips } from './trips';
import { AddToCollection, Collections } from './collections';
import { AvatarSetup, TryOn } from './avatar';
import { ShareSheet } from './community';
import type { User } from '@poosha/api-client';

const KEY = 'poosha.v2';
const API_KEY = 'poosha.api';

// ---------- app ----------
export default function Poosha() {
  const [s, setS] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>('today');
  const [edit, setEdit] = useState<Partial<Garment> | null>(null);
  const [view, setView] = useState<Garment | null>(null);
  const [profile, setProfile] = useState(false);
  const [toast, setToast] = useState('');
  const [api, setApi] = useState('');
  const [ai, setAi] = useState<{ text: boolean; vision: boolean; model?: string }>({ text: false, vision: false });
  const [locks, setLocks] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const [queue, setQueue] = useState<{ files: File[]; seeds?: Partial<Garment>[]; multi?: boolean } | null>(null);
  const [selecting, setSelecting] = useState(false);

  useEffect(() => {
    let raw: unknown = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    setS(migrate(raw));
    const host = location.hostname;
    setApi(localStorage.getItem(API_KEY) ?? (host === 'localhost' || host === '127.0.0.1' ? 'http://127.0.0.1:8000' : ''));
  }, []);
  useEffect(() => { if (!s) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { setToast('حافظه‌ی مرورگر پر است؛ برای نگه داشتن عکس‌ها وارد حساب شو.'); } }, [s]);
  useEffect(() => {
    if (!api) { setAi({ text: false, vision: false }); return; }
    clientFor(api).ai.status().then(setAi).catch(() => setAi({ text: false, vision: false }));
  }, [api]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); } }, [toast]);

  const account = useAccount(api, s, setS);
  if (!s) return <div className="shell" />;
  const up = (f: (x: State) => State, msg?: string) => { setS((x) => (x ? f(x) : x)); if (msg) setToast(msg); };
  const byId = (id: string) => s.wardrobe.find((g) => g.id === id);
  // Product link → page text and image through the user's Poosha server → on-device cut-out → review.
  const fromLink = async (url: string) => {
    const c = clientFor(api);
    const page = await c.importLink.page(url);
    const p = parseProductPage(page.html, page.url);
    if (!p.ok || !p.image) throw new Error(p.reason ?? 'عکس محصول پیدا نشد.');
    const blob = await (await fetch((await c.importLink.image(p.image)).dataUrl)).blob();
    const seed: Partial<Garment> = { name: p.name || undefined, brand: p.brand, notes: p.host ? `از ${p.host}` : undefined };
    if (p.category) seed.category = p.category;
    if (p.color) seed.color = p.color;
    setAdding(false);
    setQueue({ files: [new File([blob], 'product.' + (blob.type.split('/')[1] || 'jpg'), { type: blob.type })], seeds: [seed] });
  };
  const styleWith = (id: string) => { setLocks([id]); setView(null); setTab('stylist'); };

  return (
    <div className="shell">
      <Header name={s.profile.name} onDate={() => setTab('plan')} onAvatar={() => setProfile(true)} />

      {tab === 'today' && <Today s={s} up={up} byId={byId} go={setTab} />}
      {tab === 'discover' && <Discover s={s} up={up} byId={byId} api={api} />}
      {tab === 'closet' && <Closet s={s} open={setView} onAdd={() => setAdding(true)} up={up} />}
      {tab === 'stylist' && <Stylist s={s} up={up} byId={byId} api={api} ai={ai} locks={locks} setLocks={setLocks} />}
      {tab === 'lookbook' && <Looks s={s} up={up} byId={byId} go={setTab} api={api} />}
      {tab === 'plan' && <Plan s={s} up={up} byId={byId} />}


      <Dock tab={tab} go={setTab} />

      {view && <ItemPage g={s.wardrobe.find((g) => g.id === view.id) ?? view} close={() => setView(null)} style={() => styleWith(view.id)} edit={() => { setEdit(view); setView(null); }}
        remove={() => { if (confirm('این لباس از کمد و استایل‌ها حذف شود؟')) { up((x) => removeGarment(x, view.id), 'حذف شد'); setView(null); } }} />}
      {adding && <AddSheet close={() => setAdding(false)} manual={() => { setAdding(false); setEdit({}); }} link={api && account.user ? fromLink : null} receipt={() => { setAdding(false); setReceipt(true); }} start={(f) => { setAdding(false); setQueue({ files: f }); }} multi={() => { setAdding(false); setSelecting(true); }} />}
      {selecting && <SelectSheet close={() => setSelecting(false)} start={(f) => { setSelecting(false); setQueue({ files: f, multi: true }); }} />}
      {receipt && <ReceiptSheet close={() => setReceipt(false)} up={up} />}
      {queue && <Review files={queue.files} seeds={queue.seeds} multi={queue.multi} close={() => setQueue(null)} up={up} api={api} vision={ai.vision} />}
      {edit && <Editor g={edit} api={api} vision={ai.vision} close={() => setEdit(null)} save={(g) => { up((x) => upsertGarment(x, g as Garment), g.id ? 'ذخیره شد' : 'به کمد اضافه شد'); setEdit(null); }} />}
      {profile && <Profile s={s} up={up} close={() => setProfile(false)} api={api} setApi={(v) => { localStorage.setItem(API_KEY, v); setApi(v); }} ai={ai} account={account} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

type Up = (f: (x: State) => State, msg?: string) => void;
type ById = (id: string) => Garment | undefined;

function LookCard({ look, byId, actions, compact }: { look: Look; byId: ById; actions?: React.ReactNode; compact?: boolean }) {
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="row"><div className="look-title grow">{look.title}</div>
        <span className={'src' + (look.source === 'ai' ? ' ai' : '')}>{look.source === 'ai' ? 'هوش مصنوعی' : look.source === 'rules' ? 'قواعد محلی' : 'دستی'}</span></div>
      <FlatLay ids={look.ids} byId={byId} compact />
      {!compact && look.reason && <p className="reason">{look.reason}</p>}
      {actions && <div className="row wrap" style={{ marginTop: 12 }}>{actions}</div>}
    </div>
  );
}

function Editor({ g, close, save, api, vision }: { g: Partial<Garment>; close: () => void; save: (g: Partial<Garment>) => void; api: string; vision: boolean }) {
  const [d, setD] = useState<Partial<Garment>>({ category: 'top', color: 'black', occasions: ['daily'], season: 'all', name: '', ...g });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [consent, setConsent] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Garment>) => setD((x) => ({ ...x, ...p }));
  const onFile = async (f?: File) => {
    if (!f) return;
    setErr('');
    try {
      const image = await resize(f);
      set({ image });
      if (vision && api && consent) {
        setBusy(true);
        const t = await clientFor(api).ai.tag(image);
        setD((x) => ({ ...x, ...t, name: x.name || t.name || '' }));
      }
    } catch { setErr('تشخیص خودکار انجام نشد؛ اطلاعات را دستی وارد کن.'); } finally { setBusy(false); }
  };
  const ok = (d.name ?? '').trim().length > 0 && (d.occasions?.length ?? 0) > 0;
  return (
    <Sheet close={close}>
      <h1 style={{ fontSize: 22 }}>{g.id ? 'ویرایش لباس' : 'لباس تازه'}</h1>
      <button className="tile" style={{ width: 140, display: 'block', margin: '10px auto' }} onClick={() => file.current?.click()}>
        {d.image ? <Pic g={d as Garment} /> : <div className="pic" style={{ aspectRatio: '3/4', flexDirection: 'column', gap: 6, color: 'var(--muted)' }}><Icon n="camera" s={30} /><span style={{ fontSize: 12 }}>عکس بگیر یا انتخاب کن</span></div>}
      </button>
      <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {vision && api && <label className="row" style={{ fontSize: 13 }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        عکس برای تشخیص خودکار به سرور پوشای خودم فرستاده شود</label>}
      {busy && <p className="muted">در حال تشخیص لباس…</p>}
      {err && <div className="notice err">{err}</div>}
      <label className="field"><span>نام</span><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="مثلاً کت سرمه‌ای" /></label>
      <div className="field"><span>دسته</span><div className="chips wrap">{(Object.keys(CATEGORIES) as Category[]).map((c) => <button key={c} className={'chip' + (d.category === c ? ' on' : '')} onClick={() => set({ category: c })}>{CATEGORIES[c]}</button>)}</div></div>
      <div className="field"><span>رنگ · {colorLabel(d.color!)}</span><div className="colors">{Object.entries(COLORS).map(([k, c]) => <button key={k} aria-label={c.label} title={c.label} className={'dot' + (d.color === k ? ' on' : '')} style={{ background: c.hex }} onClick={() => set({ color: k })} />)}</div></div>
      <div className="field"><span>مناسبت‌ها</span><div className="chips wrap">{(Object.keys(OCCASIONS) as Occasion[]).map((o) => { const on = d.occasions?.includes(o); return <button key={o} className={'chip' + (on ? ' on' : '')} onClick={() => set({ occasions: on ? d.occasions!.filter((x) => x !== o) : [...(d.occasions ?? []), o] })}>{OCCASIONS[o].label}</button>; })}</div></div>
      <div className="field"><span>فصل</span><div className="seg">{(Object.keys(SEASONS) as Season[]).map((x) => <button key={x} className={d.season === x ? 'on' : ''} onClick={() => set({ season: x })}>{SEASONS[x]}</button>)}</div></div>
      <div className="row">
        <label className="field grow"><span>برند (اختیاری)</span><input className="input" value={d.brand ?? ''} onChange={(e) => set({ brand: e.target.value })} /></label>
        <label className="field grow"><span>قیمت خرید، تومان</span><input className="input" inputMode="numeric" dir="ltr" value={d.price ?? ''} onChange={(e) => set({ price: Number(e.target.value.replace(/\D/g, '')) || undefined })} /></label>
      </div>
      <button className="btn full" disabled={!ok || busy} onClick={() => save({ ...d, name: d.name!.trim(), sample: g.sample && d.image === g.image ? g.sample : false })}>ذخیره</button>
    </Sheet>
  );
}

// ---------- Stylist (chat with history) ----------
const PROMPTS = ['برای جلسه کاری فردا، بدون جین', 'یک استایل راحت برای کافه با دوستان', 'برای مهمانی شب', 'برای سفر سه‌روزه'];
const FOLLOWS = ['یکی دیگر', 'کفش را عوض کن', 'بدون جین', 'از اول'];
function Stylist({ s, up, byId, api, ai, locks, setLocks }: { s: State; up: Up; byId: ById; api: string; ai: { text: boolean; model?: string }; locks: string[]; setLocks: React.Dispatch<React.SetStateAction<string[]>> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const chat = s.chat ?? [];
  const lastStylist = [...chat].reverse().find((t) => t.role === 'stylist');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [chat.length]);
  const send = async (t = text) => {
    if (!t.trim() || busy) return;
    const prevReq = lastStylist?.req;
    const f = followUp(t, prevReq, lastStylist?.result?.ok ? lastStylist.result.looks : [], s.wardrobe);
    if (locks.length) { f.req.locked = [...new Set([...f.req.locked, ...locks])]; f.req.excluded = f.req.excluded.filter((x) => !locks.includes(x)); setLocks([]); }
    const user: ChatTurn = { id: uid(), role: 'user', text: t.trim(), at: Date.now() };
    up((x) => ({ ...x, chat: keepChat([...(x.chat ?? []), user]) }));
    setText(''); setBusy(true);
    const taste = { items: {}, pairs: {}, ...s.profile.taste, hidden: [...(s.profile.taste?.hidden ?? []), ...f.seen] };
    const req = { ...f.req, note: historyNote([...chat, user]) };
    try {
      const res = api ? await clientFor(api).ai.style(s.wardrobe, req, 3, { taste }) : styleRules(s.wardrobe, req, 3, undefined, { taste });
      const reply: ChatTurn = { id: uid(), role: 'stylist', text: replyFor(f, res, byId, OCCASIONS[f.req.occasion].label), at: Date.now(), req: f.req, result: res };
      up((x) => ({ ...x, chat: keepChat([...(x.chat ?? []), reply]) }));
    } finally { setBusy(false); }
  };
  const cur = lastStylist?.req;
  const drop = (kind: 'locked' | 'excluded', id: string) => cur && up((x) => {
    const c = [...(x.chat ?? [])]; const i = c.map((t) => t.role).lastIndexOf('stylist');
    c[i] = { ...c[i], req: { ...c[i].req!, [kind]: c[i].req![kind].filter((y) => y !== id) } };
    return { ...x, chat: c };
  });
  return (
    <>
      <div className="row" style={{ alignItems: 'baseline' }}><h1 className="grow">استایلیست</h1>
        {chat.length > 0 && <button className="ulink small" onClick={() => up((x) => ({ ...x, chat: [] }), 'گفتگو پاک شد')}>گفتگوی تازه</button>}</div>
      <p className="muted" style={{ marginTop: 0 }}>
        {ai.text ? `هوش مصنوعی رایگان (${ai.model}) فقط از لباس‌های کمد خودت پیشنهاد می‌دهد.` : 'حالت قواعد محلی — بدون هوش مصنوعی و بدون اینترنت.'} هر پیام، پیشنهاد قبلی را دقیق‌تر می‌کند.
      </p>
      {!chat.length && <div className="chips wrap" style={{ marginTop: 8 }}>{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => send(p)}>{p}</button>)}</div>}
      <div className="chat">
        {chat.map((t) => t.role === 'user' ? <div key={t.id} className="bubble me">{t.text}</div> : (
          <div key={t.id} className="bubble them">
            <p>{t.text}</p>
            {t.result?.ok && t.result.looks.map((l) => <LookCard key={l.id} look={l} byId={byId} actions={<>
              <button className="btn" onClick={() => up((x) => saveLook(x, l), 'ذخیره شد')}>ذخیره</button>
              <button className="btn ghost" onClick={() => up((x) => planLook(x, today(), l.ids, l.title), 'برای امروز برنامه‌ریزی شد')}>برای امروز</button>
              <button className="btn line" onClick={() => up((x) => markWorn(x, l.ids), 'ثبت شد')}>پوشیدم</button>
            </>} />)}
            {t.result?.ok && <small className="muted">{t.result.source === 'ai' ? 'هوش مصنوعی · شناسه‌ها بررسی شد' : 'قواعد محلی'}</small>}
          </div>))}
        {busy && <div className="bubble them"><span className="spinner dark" /></div>}
        <div ref={end} />
      </div>
      {(cur?.locked.length || cur?.excluded.length || locks.length) ? <div className="chips wrap">
        {[...new Set([...(cur?.locked ?? []), ...locks])].map((id) => <button key={id} className="chip lock" onClick={() => locks.includes(id) ? setLocks(locks.filter((x) => x !== id)) : drop('locked', id)}>🔒 {byId(id)?.name} ×</button>)}
        {(cur?.excluded ?? []).map((id) => <button key={id} className="chip ex" onClick={() => drop('excluded', id)}>🚫 {byId(id)?.name} ×</button>)}
      </div> : null}
      {chat.length > 0 && <div className="chips">{FOLLOWS.map((p) => <button key={p} className="chip" onClick={() => send(p)}>{p}</button>)}</div>}
      <form className="ask sticky" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={chat.length ? 'مثلاً: همین کت را نگه دار، کفش را عوض کن' : 'امروز کجا می‌روی؟'} />
        <button className="btn" disabled={busy || !text.trim()} aria-label="بفرست">{busy ? <span className="spinner" /> : <Icon n="send" s={18} />}</button>
      </form>
    </>
  );
}

// ---------- Looks ----------
function Looks({ s, up, byId, go, api }: { s: State; up: Up; byId: ById; go: (t: Tab) => void; api: string }) {
  const [tryIds, setTryIds] = useState<string[] | null>(null);
  const [date, setDate] = useState(today());
  const [view, setView] = useState<'looks' | 'trips' | 'cols'>('looks');
  const [toCol, setToCol] = useState<string | null>(null);
  const [share, setShare] = useState<Look | null>(null);
  return (
    <>
      <h1>لوک‌بوک</h1>
      <div className="seg" role="tablist">{([['looks', 'استایل‌ها'], ['cols', 'مجموعه‌ها'], ['trips', 'سفرها']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
      {view === 'trips' ? <Trips s={s} up={up} byId={byId} /> : view === 'cols' ? <Collections s={s} up={up} byId={byId} /> : <>
      <p className="muted" style={{ marginTop: 8 }}>{fa(s.saved.length)} استایل ذخیره‌شده</p>
      {s.saved.length ? s.saved.map((l) => <LookCard key={l.id} look={l} byId={byId} compact actions={<>
        <input type="date" className="input" dir="ltr" style={{ width: 150, padding: 8 }} value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn ghost" onClick={() => up((x) => planLook(x, date, l.ids, l.title), 'به تقویم اضافه شد')}>برنامه</button>
        <button className="btn ghost" onClick={() => setToCol(l.id)}>مجموعه</button>
        <button className="btn ghost" onClick={() => setTryIds(l.ids)}>پرو</button>
        <button className="btn ghost" onClick={() => setShare(l)}>هم‌رسانی</button>
        <button className="btn danger" onClick={() => up((x) => unsaveLook(x, l.id))}>حذف</button>
      </>} />) : <div className="empty"><p>هنوز استایلی ذخیره نکرده‌ای.</p><button className="btn" onClick={() => go('stylist')}>بپرس از استایلیست</button></div>}
      {toCol && <AddToCollection s={s} up={up} entry={{ kind: 'look', id: toCol }} close={() => setToCol(null)} />}
      {tryIds && <TryOn api={api} ids={tryIds} byId={byId} close={() => setTryIds(null)} />}
      {share && <ShareSheet api={api} look={share} s={s} close={() => setShare(null)} done={() => { setShare(null); up((x) => x, 'هم‌رسانی شد؛ در «کشف ← جامعه» می‌بینی'); }} />}
      </>}
    </>
  );
}

// ---------- Plan ----------
function Plan({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  const now = toJalali(today());
  const [m, setM] = useState({ jy: now.jy, jm: now.jm });
  const [day, setDay] = useState<string | null>(null);
  const [adding, setAdding] = useState<'plan' | 'log' | null>(null);
  const weeks = monthGrid(m.jy, m.jm), st = monthStats(s, m.jy, m.jm);
  const on = (d: string) => entriesOn(s, d);
  return (
    <>
      <div className="calhead">
        <button className="ib" aria-label="ماه قبل" onClick={() => setM(shiftMonth(m.jy, m.jm, -1))}><Icon n="back" s={20} /></button>
        <h1>{MONTHS[m.jm - 1]} {fa(m.jy)}</h1>
        <button className="ib" aria-label="ماه بعد" onClick={() => setM(shiftMonth(m.jy, m.jm, 1))} style={{ transform: 'scaleX(-1)' }}><Icon n="back" s={20} /></button>
      </div>
      <div className="cal" role="grid" aria-label="تقویم ماه">
        {WEEKDAYS.map((w) => <span key={w} className="wd">{w}</span>)}
        {weeks.flat().map((d, i) => d ? (
          <button key={d} className={'cday' + (d === today() ? ' today' : '') + (d === day ? ' sel' : '')} onClick={() => setDay(d)} aria-label={faDate(d)}>
            <b>{fa(toJalali(d).jd)}</b>
            <span className="cdots">{on(d).slice(0, 3).map((p) => <i key={p.id} className={p.worn ? 'w' : 'p'} />)}</span>
          </button>) : <span key={'x' + i} />)}
      </div>
      <p className="muted small" style={{ margin: '6px 2px 0' }}><i className="dot-w" /> پوشیده · <i className="dot-p" /> برنامه</p>
      <h2 className="sec">آمار {MONTHS[m.jm - 1]}</h2>
      <div className="card">
        {st.outfits ? <>
          <p style={{ marginTop: 0 }}>{fa(st.outfits)} استایل در {fa(st.days)} روز ثبت شد.</p>
          <b className="small">پرکاربردترین</b>
          <div className="statrow">{st.most.map(({ g, n }) => <div key={g.id} className="stat"><Pic g={g} /><span>{g.name}</span><small className="muted">{fa(n)} بار</small></div>)}</div>
        </> : <p className="muted" style={{ marginTop: 0 }}>این ماه هنوز چیزی ثبت نشده. روی یک روز بزن و «پوشیدم» را ثبت کن.</p>}
        {st.least.length > 0 && <><b className="small">این ماه پوشیده نشد ({fa(st.unworn)})</b>
          <div className="statrow">{st.least.map((g) => <div key={g.id} className="stat"><Pic g={g} /><span>{g.name}</span></div>)}</div></>}
      </div>
      {day && <Sheet close={() => { setDay(null); setAdding(null); }}>
        <h2 style={{ marginTop: 4 }}>{faDate(day)}</h2>
        {on(day).length ? on(day).map((p) => <div key={p.id} className="drow">
          <div className="mini">{p.ids.slice(0, 3).map((id) => <Pic key={id} g={byId(id)} />)}</div>
          <div className="grow"><b>{p.title}</b><div className="muted small">{p.worn ? 'پوشیده شد' : 'برنامه'}</div></div>
          {!p.worn && day <= today() && <button className="btn line" onClick={() => up((x) => markWorn(x, p.ids, day), 'ثبت شد')}>پوشیدم</button>}
          <button className="ib" aria-label="حذف" onClick={() => up((x) => unplan(x, p.id))}><Icon n="close" s={16} /></button>
        </div>) : <p className="muted">برای این روز چیزی نیست.</p>}
        {!adding && <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <button className="pill grow" disabled={!s.saved.length} onClick={() => setAdding('plan')}>+ برنامه از لوک‌بوک</button>
          {day <= today() && <button className="pill outline" disabled={!s.saved.length} onClick={() => setAdding('log')}>ثبت پوشیده</button>}
        </div>}
        {!s.saved.length && <p className="muted small">برای افزودن، ابتدا یک استایل در لوک‌بوک ذخیره کن.</p>}
        {adding && s.saved.map((l) => <button key={l.id} style={{ display: 'block', width: '100%', textAlign: 'start' }} onClick={() => { up((x) => adding === 'log' ? markWorn(x, l.ids, day) : addToDay(x, day, l.ids, l.title, uid()), adding === 'log' ? 'ثبت شد' : 'برنامه‌ریزی شد'); setAdding(null); }}><LookCard look={l} byId={byId} compact /></button>)}
      </Sheet>}
    </>
  );
}

// ---------- Profile ----------
type Account = ReturnType<typeof useAccount>;
function Profile({ s, up, close, api, setApi, ai, account }: { s: State; up: Up; close: () => void; api: string; setApi: (v: string) => void; ai: { text: boolean; vision: boolean; model?: string }; account: Account }) {
  const [url, setUrl] = useState(api);
  const st = stats(s);
  const file = useRef<HTMLInputElement>(null);
  const exportData = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' })); a.download = `poosha-${today()}.json`; a.click(); };
  return (
    <Sheet close={close}>
      <h1 style={{ fontSize: 22 }}>نمایه</h1>
      <AccountCard account={account} api={api} />
      <label className="field"><span>نام</span><input className="input" value={s.profile.name} onChange={(e) => up((x) => ({ ...x, profile: { ...x.profile, name: e.target.value } }))} /></label>
      <div className="field"><span>سبک من</span><div className="chips wrap">{['مینیمال', 'کلاسیک', 'رنگی', 'اسپرت', 'رسمی', 'خیابانی'].map((t) => { const on = s.profile.styles.includes(t); return <button key={t} className={'chip' + (on ? ' on' : '')} onClick={() => up((x) => ({ ...x, profile: { ...x.profile, styles: on ? x.profile.styles.filter((y) => y !== t) : [...x.profile.styles, t] } }))}>{t}</button>; })}</div></div>
      <h2>آمار کمد</h2>
      <div className="card">{(Object.keys(CATEGORIES) as Category[]).filter((c) => st.byCat[c]).map((c) => (
        <div key={c} className="row" style={{ padding: '4px 0' }}><span className="grow">{CATEGORIES[c]}</span><div style={{ height: 6, width: `${(st.byCat[c] / st.total) * 50}%`, background: 'var(--accent)', borderRadius: 3 }} /><b style={{ width: 28, textAlign: 'left' }}>{fa(st.byCat[c])}</b></div>))}
        {st.top[0]?.wearCount ? <p className="muted" style={{ marginBottom: 0 }}>پرکاربردترین: {st.top[0].name} ({fa(st.top[0].wearCount)} بار)</p> : null}
      </div>
      <h2>هوش مصنوعی</h2>
      <div className="card">
        <p style={{ marginTop: 0 }}>{ai.text ? `✓ متصل · ${ai.model}${ai.vision ? ' · تشخیص عکس فعال' : ''}` : 'وصل نیست — استایلیست با قواعد محلی کار می‌کند.'}</p>
        <label className="field"><span>آدرس سرور پوشا</span><input className="input" dir="ltr" value={url} placeholder="http://127.0.0.1:8000" onChange={(e) => setUrl(e.target.value)} /></label>
        <button className="btn ghost" onClick={() => setApi(url.trim())}>ذخیره و بررسی</button>
      </div>
      <AvatarSetup api={api} />
      <h2>یادآورها</h2>
      <p className="muted small">یادآور استایل روزانه و شب قبل از سفر در اپ گوشی است و روی خود گوشی زمان‌بندی می‌شود. هشدار کاهش قیمت تا وصل شدن فید مجاز فروشگاه خاموش است.</p>
      <h2>داده‌ها</h2>
      <div className="row wrap">
        <button className="btn ghost" onClick={exportData}>خروجی JSON</button>
        <button className="btn ghost" onClick={() => file.current?.click()}>بازیابی از فایل</button>
        {s.wardrobe.some((g) => g.sample) && <button className="btn line" onClick={() => up(clearSamples, 'لباس‌های نمونه حذف شدند')}>حذف نمونه‌ها</button>}
        <button className="btn danger" onClick={() => { if (confirm('همه‌ی داده‌های این دستگاه پاک شود؟')) up(() => initialState(false), 'پاک شد'); }}>پاک‌کردن همه</button>
      </div>
      <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const st2 = migrate(JSON.parse(await f.text())); up(() => st2, 'بازیابی شد'); } catch { alert('فایل معتبر نیست'); } }} />
      <p className="muted" style={{ fontSize: 12, marginTop: 20 }}>داده‌ها روی همین دستگاه ذخیره می‌شوند. عکس‌ها فقط با اجازه‌ی تو به سرور پوشای خودت فرستاده می‌شوند.</p>
    </Sheet>
  );
}

// ---------- Account (OTP sign-in + sync) ----------
const STATUS: Record<SyncStatus, string> = { idle: 'همگام', syncing: 'در حال همگام‌سازی…', offline: 'آفلاین — بعداً همگام می‌شود', error: 'همگام‌سازی ناموفق بود' };
function AccountCard({ account, api }: { account: Account; api: string }) {
  const { client, user, status, lastSync, sync } = account;
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'target' | 'code'>('target');
  const [hint, setHint] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr(e instanceof TypeError ? 'سرور پوشا در دسترس نیست.' : (e as Error).message); } finally { setBusy(false); } };
  if (!api || !client) return <div className="card notice">برای ورود و همگام‌سازی، آدرس سرور پوشا را پایین همین صفحه وارد کن.</div>;
  if (user) return (
    <div className="card">
      <div className="look-title">{(user as User).email ?? (user as User).phone}</div>
      <p className="muted" style={{ margin: '4px 0 10px' }}>{STATUS[status]}{lastSync && status === 'idle' ? ' · ' + new Date(lastSync).toLocaleTimeString('fa-IR') : ''}</p>
      <div className="row wrap">
        <button className="btn ghost" onClick={sync}>همگام‌سازی</button>
        <button className="btn line" onClick={() => client.auth.logout()}>خروج</button>
        <button className="btn danger" onClick={() => go(async () => { if (window.confirm('حساب و همه‌ی داده‌های سرور برای همیشه حذف شود؟')) await client.auth.deleteAccount(); })}>حذف حساب</button>
      </div>
      {err && <div className="notice err" style={{ marginTop: 10 }}>{err}</div>}
    </div>
  );
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (step === 'target') go(async () => { const r = await client.auth.requestOtp(target); setHint(r.devCode ? `حالت توسعه — کد: ${r.devCode}` : ''); setStep('code'); }); else go(async () => { await client.auth.verifyOtp(target, code); setStep('target'); setCode(''); }); }}>
      <div className="look-title">ورود / ثبت‌نام</div>
      <p className="muted" style={{ margin: '4px 0 10px', fontSize: 13.5 }}>کمدت روی همه‌ی دستگاه‌ها. بدون حساب هم همه‌چیز روی همین دستگاه کار می‌کند.</p>
      {step === 'target'
        ? <input className="input" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="ایمیل یا شماره موبایل" autoComplete="email" />
        : <>{hint && <p className="src ai" style={{ display: 'inline-block' }}>{hint}</p>}
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} placeholder="کد ۶ رقمی" dir="ltr" style={{ textAlign: 'center', letterSpacing: 8, marginTop: 6 }} autoFocus /></>}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy || (step === 'target' ? !target.trim() : code.length < 6)}>{busy ? <span className="spinner" /> : step === 'target' ? 'ارسال کد' : 'ورود'}</button>
        {step === 'code' && <button type="button" className="btn ghost" onClick={() => setStep('target')}>تغییر</button>}
      </div>
      {err && <div className="notice err" style={{ marginTop: 10 }}>{err}</div>}
    </form>
  );
}
