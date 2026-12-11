'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIES, OCCASIONS, SEASONS, COLORS, clearSamples, colorHex, colorLabel, fa, faDate, initialState, markWorn, migrate,
  parseRequest, planLook, removeGarment, saveLook, stats, styleRules, today, unplan, unsaveLook, upsertGarment,
  type Category, type Garment, type Look, type Occasion, type Season, type State, type StyleResult,
} from '@poosha/core';
import { clientFor, useAccount, type SyncStatus } from './api';
import type { User } from '@poosha/api-client';

const KEY = 'poosha.v2';
const API_KEY = 'poosha.api';
type Tab = 'today' | 'closet' | 'stylist' | 'looks' | 'plan';

// ---------- icons ----------
const P: Record<string, string> = {
  today: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z', closet: 'M8 3 3 6l-2 5 5 2 2-3v11h8V10l2 3 5-2-2-5-5-3c-1 3-7 3-8 0z',
  stylist: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  looks: 'M6 3h12v18l-6-4-6 4z', plan: 'M4 5h16v16H4zM8 2v6m8-6v6M4 10h16', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18',
  send: 'M3 12h14m-6-6 6 6-6 6', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3', camera: 'M3 7h4l2-3h6l2 3h4v14H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
};
const Icon = ({ n, s = 22 }: { n: string; s?: number }) => (
  <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[n]} /></svg>
);
const SIL: Record<Category, string> = {
  top: 'M8 3 3 6l-2 5 5 2 2-3v11h8V10l2 3 5-2-2-5-5-3c-1 3-7 3-8 0z', bottom: 'M6 2h12l1 20h-5l-2-12-2 12H5z',
  dress: 'M9 2h6l-1 5 5 15H5l5-15z', layer: 'M8 2 2 6v16h6V9l4 4 4-4v13h6V6l-6-4-4 4z', shoes: 'M2 15c3 0 5-3 6-7h4c0 3 2 5 6 5 2 0 4 1 4 4v2H2z',
  bag: 'M4 8h16l1 13H3zM8 8V5a4 4 0 0 1 8 0v3', accessory: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
};

function Pic({ g, className = '' }: { g?: Garment; className?: string }) {
  if (!g) return <div className={'pic ' + className} />;
  if (g.image) return <div className={'pic ' + className}><img src={g.image} alt={g.name} /></div>;
  const hex = colorHex(g.color);
  const light = ['#f7f6f2', '#eee4d0', '#d8c3a5', '#e8a0b4', '#e5b83b'].includes(hex);
  return (
    <div className={'pic ' + className} role="img" aria-label={g.name}>
      <div className="swatch" style={{ background: `linear-gradient(160deg, ${hex}22, ${hex}55)` }}>
        <svg viewBox="0 0 24 24"><path d={SIL[g.category]} fill={hex} stroke={light ? '#00000033' : 'none'} strokeWidth={0.5} /></svg>
      </div>
    </div>
  );
}

async function resize(file: File, max = 640): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((ok, err) => { img.onload = ok; img.onerror = err; img.src = url; });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', 0.82);
}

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

  useEffect(() => {
    let raw: unknown = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    setS(migrate(raw));
    const host = location.hostname;
    setApi(localStorage.getItem(API_KEY) ?? (host === 'localhost' || host === '127.0.0.1' ? 'http://127.0.0.1:8000' : ''));
  }, []);
  useEffect(() => { if (s) localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  useEffect(() => {
    if (!api) { setAi({ text: false, vision: false }); return; }
    clientFor(api).ai.status().then(setAi).catch(() => setAi({ text: false, vision: false }));
  }, [api]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); } }, [toast]);

  const account = useAccount(api, s, setS);
  if (!s) return <div className="shell" />;
  const up = (f: (x: State) => State, msg?: string) => { setS((x) => (x ? f(x) : x)); if (msg) setToast(msg); };
  const byId = (id: string) => s.wardrobe.find((g) => g.id === id);
  const styleWith = (id: string) => { setLocks([id]); setView(null); setTab('stylist'); };

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">پوشا<small>{faDate(today())}</small></div>
        <button className="avatar" onClick={() => setProfile(true)} aria-label="نمایه">{(s.profile.name || 'پ')[0]}</button>
      </div>

      {tab === 'today' && <Today s={s} up={up} byId={byId} go={setTab} api={api} />}
      {tab === 'closet' && <Closet s={s} open={setView} add={() => setEdit({})} />}
      {tab === 'stylist' && <Stylist s={s} up={up} byId={byId} api={api} ai={ai} locks={locks} setLocks={setLocks} />}
      {tab === 'looks' && <Looks s={s} up={up} byId={byId} go={setTab} />}
      {tab === 'plan' && <Plan s={s} up={up} byId={byId} />}

      {tab === 'closet' && <button className="fab" aria-label="افزودن لباس" onClick={() => setEdit({})}><Icon n="plus" s={26} /></button>}

      <nav className="tabbar"><div className="in">
        {([['today', 'امروز'], ['closet', 'کمد'], ['stylist', 'استایلیست'], ['looks', 'استایل‌ها'], ['plan', 'تقویم']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}><Icon n={k} />{l}</button>
        ))}
      </div></nav>

      {view && (
        <Sheet close={() => setView(null)}>
          <Pic g={view} className="detail" />
          <h1 style={{ marginTop: 14 }}>{view.name}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {CATEGORIES[view.category]} · {colorLabel(view.color)} · {SEASONS[view.season]}{view.brand ? ' · ' + view.brand : ''}
          </p>
          <div className="chips" style={{ marginTop: 8 }}>{view.occasions.map((o) => <span key={o} className="chip">{OCCASIONS[o].emoji} {OCCASIONS[o].label}</span>)}</div>
          <div className="row" style={{ margin: '8px 0 16px' }}>
            <div className="card stat"><b>{fa(view.wearCount)}</b><span>بار پوشیده</span></div>
            <div className="card stat"><b>{view.lastWorn ? faDate(view.lastWorn, { day: 'numeric', month: 'short' }) : '—'}</b><span>آخرین بار</span></div>
            {view.price ? <div className="card stat"><b>{fa(Math.round(view.price / Math.max(1, view.wearCount)).toLocaleString())}</b><span>هزینه هر بار</span></div> : null}
          </div>
          <button className="btn full" onClick={() => styleWith(view.id)}>✨ استایل با این لباس</button>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn ghost grow" onClick={() => { setEdit(view); setView(null); }}>ویرایش</button>
            <button className="btn danger grow" onClick={() => { if (confirm('این لباس از کمد و استایل‌ها حذف شود؟')) { up((x) => removeGarment(x, view.id), 'حذف شد'); setView(null); } }}>حذف</button>
          </div>
          {view.sample && <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>این یک لباس نمونه است.</p>}
        </Sheet>
      )}
      {edit && <Editor g={edit} api={api} vision={ai.vision} close={() => setEdit(null)} save={(g) => { up((x) => upsertGarment(x, g as Garment), g.id ? 'ذخیره شد' : 'به کمد اضافه شد'); setEdit(null); }} />}
      {profile && <Profile s={s} up={up} close={() => setProfile(false)} api={api} setApi={(v) => { localStorage.setItem(API_KEY, v); setApi(v); }} ai={ai} account={account} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Sheet({ close, children }: { close: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog"><div className="grab" />{children}</div></div>;
}

type Up = (f: (x: State) => State, msg?: string) => void;
type ById = (id: string) => Garment | undefined;

function LookCard({ look, byId, actions, compact }: { look: Look; byId: ById; actions?: React.ReactNode; compact?: boolean }) {
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="row"><div className="look-title grow">{look.title}</div>
        <span className={'src' + (look.source === 'ai' ? ' ai' : '')}>{look.source === 'ai' ? 'هوش مصنوعی' : look.source === 'rules' ? 'قواعد محلی' : 'دستی'}</span></div>
      <div className="outfit">{look.ids.map((id) => { const g = byId(id); return g ? <div key={id}><Pic g={g} /><div className="lbl">{g.name}</div></div> : null; })}</div>
      {!compact && look.reason && <p className="reason">{look.reason}</p>}
      {actions && <div className="row wrap" style={{ marginTop: 12 }}>{actions}</div>}
    </div>
  );
}

// ---------- Today ----------
function Today({ s, up, byId, go, api }: { s: State; up: Up; byId: ById; go: (t: Tab) => void; api: string }) {
  const [occ, setOcc] = useState<Occasion>('daily');
  const [variant, setVariant] = useState(0);
  const planned = s.plan.find((p) => p.date === today());
  const res = useMemo(() => styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }, 3), [s.wardrobe, occ]);
  const look: Look | null = planned ? { id: planned.id, ids: planned.ids, title: planned.title, occasion: occ, source: 'manual', createdAt: today() } : res.ok ? res.looks[variant % res.looks.length] : null;
  const st = stats(s);
  const upcoming = s.plan.filter((p) => p.date > today()).slice(0, 3);
  void api;
  return (
    <>
      <h1>{s.profile.name ? `سلام ${s.profile.name}` : 'سلام'} 👋</h1>
      <p className="muted" style={{ marginTop: 0 }}>امروز چه می‌پوشی؟</p>
      {!planned && <div className="chips">{(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
        <button key={o} className={'chip' + (o === occ ? ' on' : '')} onClick={() => { setOcc(o); setVariant(0); }}>{OCCASIONS[o].emoji} {OCCASIONS[o].label}</button>))}</div>}
      {look ? (
        <LookCard look={look} byId={byId} actions={<>
          {planned?.worn ? <span className="src ai">✓ امروز پوشیدی</span> : <button className="btn" onClick={() => up((x) => markWorn(x, look.ids), 'ثبت شد · پوشیدنی‌ها به‌روز شد')}>پوشیدمش</button>}
          {!planned && <button className="btn ghost" onClick={() => setVariant((v) => v + 1)}>پیشنهاد دیگر</button>}
          <button className="btn line" onClick={() => up((x) => saveLook(x, look), 'در استایل‌ها ذخیره شد')}>ذخیره</button>
        </>} />
      ) : (
        <div className="notice">{!res.ok ? res.reason : ''} <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => go('closet')}>افزودن لباس</button></div>
      )}
      <h2>کمد من <small><button onClick={() => go('closet')}>همه ←</button></small></h2>
      <div className="card row">
        <div className="stat"><b>{fa(st.total)}</b><span>لباس</span></div>
        <div className="stat"><b>{fa(s.saved.length)}</b><span>استایل ذخیره</span></div>
        <div className="stat"><b>{fa(st.worn)}</b><span>روز ثبت‌شده</span></div>
        <div className="stat"><b>{fa(st.never.length)}</b><span>هنوز نپوشیده</span></div>
      </div>
      {st.never.length > 0 && <>
        <h2>دوباره کشفشان کن <small>نپوشیده</small></h2>
        <div className="grid">{st.never.slice(0, 3).map((g) => <div key={g.id} className="tile"><Pic g={g} /><div className="cap">{g.name}</div></div>)}</div>
      </>}
      {upcoming.length > 0 && <>
        <h2>برنامه‌ی پیش رو <small><button onClick={() => go('plan')}>تقویم ←</button></small></h2>
        <div className="card">{upcoming.map((p) => <div key={p.id} className="day"><div className="d"><b>{faDate(p.date, { day: 'numeric' })}</b><span>{faDate(p.date, { weekday: 'short' })}</span></div><div className="grow">{p.title}</div><div className="mini">{p.ids.slice(0, 4).map((id) => <Pic key={id} g={byId(id)} />)}</div></div>)}</div>
      </>}
    </>
  );
}

// ---------- Closet ----------
function Closet({ s, open, add }: { s: State; open: (g: Garment) => void; add: () => void }) {
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');
  const list = s.wardrobe.filter((g) => (cat === 'all' || g.category === cat) && (!q || (g.name + colorLabel(g.color) + (g.brand ?? '')).includes(q)));
  return (
    <>
      <h1>کمد</h1>
      <p className="muted" style={{ marginTop: 0 }}>{fa(s.wardrobe.length)} لباس</p>
      <input className="input" placeholder="جستجو در کمد…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips" style={{ marginTop: 8 }}>
        <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => setCat('all')}>همه</button>
        {(Object.keys(CATEGORIES) as Category[]).map((c) => { const n = s.wardrobe.filter((g) => g.category === c).length; return n ? <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{CATEGORIES[c]} {fa(n)}</button> : null; })}
      </div>
      {list.length ? (
        <div className="grid">{list.map((g) => (
          <button key={g.id} className="tile" onClick={() => open(g)}>
            <Pic g={g} />{g.sample && <span className="badge">نمونه</span>}<div className="cap">{g.name}</div>
          </button>))}</div>
      ) : (
        <div className="empty"><p>{s.wardrobe.length ? 'چیزی پیدا نشد.' : 'کمدت خالی است. اولین لباست را اضافه کن.'}</p><button className="btn" onClick={add}>افزودن لباس</button></div>
      )}
    </>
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

// ---------- Stylist ----------
const PROMPTS = ['برای جلسه کاری فردا، بدون جین', 'یک استایل راحت برای کافه با دوستان', 'برای مهمانی شب', 'برای سفر سه‌روزه'];
function Stylist({ s, up, byId, api, ai, locks, setLocks }: { s: State; up: Up; byId: ById; api: string; ai: { text: boolean; model?: string }; locks: string[]; setLocks: React.Dispatch<React.SetStateAction<string[]>> }) {
  const [text, setText] = useState('');
  const [occ, setOcc] = useState<Occasion>('daily');
  const [ex, setEx] = useState<string[]>([]);
  const [res, setRes] = useState<StyleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<'lock' | 'ex' | null>(null);
  const run = async (t = text) => {
    const req = parseRequest(t, s.wardrobe, { occasion: occ, locked: locks, excluded: ex });
    if (t.trim()) setOcc(req.occasion);
    setEx(req.excluded);
    setBusy(true);
    try { setRes(api ? await clientFor(api).ai.style(s.wardrobe, req, 3) : styleRules(s.wardrobe, req, 3)); }
    finally { setBusy(false); }
  };
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <>
      <h1>استایلیست</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {ai.text ? `هوش مصنوعی رایگان (${ai.model}) فقط از لباس‌های کمد خودت پیشنهاد می‌دهد.` : 'حالت قواعد محلی — بدون هوش مصنوعی و بدون اینترنت. برای هوش مصنوعی، سرور پوشا را در نمایه وصل کن.'}
      </p>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="امروز کجا می‌روی؟" />
        <button className="btn" disabled={busy} aria-label="بفرست">{busy ? <span className="spinner" /> : <Icon n="send" s={18} />}</button>
      </form>
      <div className="chips" style={{ marginTop: 8 }}>{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => { setText(p); run(p); }}>{p}</button>)}</div>
      <div className="chips">{(Object.keys(OCCASIONS) as Occasion[]).map((o) => <button key={o} className={'chip' + (o === occ ? ' on' : '')} onClick={() => setOcc(o)}>{OCCASIONS[o].emoji} {OCCASIONS[o].label}</button>)}</div>
      <div className="chips">
        <button className="chip" onClick={() => setPick(pick === 'lock' ? null : 'lock')}>🔒 قفل لباس</button>
        <button className="chip" onClick={() => setPick(pick === 'ex' ? null : 'ex')}>🚫 حذف لباس</button>
        {locks.map((id) => <button key={id} className="chip lock" onClick={() => setLocks(locks.filter((x) => x !== id))}>🔒 {byId(id)?.name} ×</button>)}
        {ex.map((id) => <button key={id} className="chip ex" onClick={() => setEx(ex.filter((x) => x !== id))}>{byId(id)?.name}</button>)}
      </div>
      {pick && <div className="card" style={{ marginBottom: 10 }}>
        <p className="muted" style={{ marginTop: 0 }}>{pick === 'lock' ? 'کدام لباس‌ها حتماً باشند؟' : 'کدام لباس‌ها نباشند؟'}</p>
        <div className="grid">{s.wardrobe.map((g) => { const on = (pick === 'lock' ? locks : ex).includes(g.id); return (
          <button key={g.id} className="tile" style={{ outline: on ? '2px solid var(--accent)' : 'none' }} onClick={() => pick === 'lock' ? (setLocks((l) => toggle(l, g.id)), setEx((e) => e.filter((x) => x !== g.id))) : (setEx((e) => toggle(e, g.id)), setLocks((l) => l.filter((x) => x !== g.id)))}>
            <Pic g={g} /><div className="cap">{g.name}</div></button>); })}</div>
        <button className="btn full" style={{ marginTop: 10 }} onClick={() => { setPick(null); run(); }}>پیشنهاد بده</button>
      </div>}
      {!pick && !res && <button className="btn full" onClick={() => run()}>✨ پیشنهاد بده</button>}
      {res && !res.ok && <div className="notice">{res.reason} <br />می‌توانی لباس اضافه کنی یا یکی از حذف‌ها را برداری.</div>}
      {res?.ok && <>
        <h2>{fa(res.looks.length)} پیشنهاد <small>{res.source === 'ai' ? 'هوش مصنوعی · شناسه‌ها بررسی شد' : 'قواعد محلی'}</small></h2>
        {res.looks.map((l) => <LookCard key={l.id} look={l} byId={byId} actions={<>
          <button className="btn" onClick={() => up((x) => saveLook(x, l), 'ذخیره شد')}>ذخیره</button>
          <button className="btn ghost" onClick={() => up((x) => planLook(x, today(), l.ids, l.title), 'برای امروز برنامه‌ریزی شد')}>برای امروز</button>
          <button className="btn line" onClick={() => up((x) => markWorn(x, l.ids), 'ثبت شد')}>پوشیدم</button>
        </>} />)}
      </>}
    </>
  );
}

// ---------- Looks ----------
function Looks({ s, up, byId, go }: { s: State; up: Up; byId: ById; go: (t: Tab) => void }) {
  const [date, setDate] = useState(today());
  return (
    <>
      <h1>استایل‌ها</h1>
      <p className="muted" style={{ marginTop: 0 }}>{fa(s.saved.length)} استایل ذخیره‌شده</p>
      {s.saved.length ? s.saved.map((l) => <LookCard key={l.id} look={l} byId={byId} compact actions={<>
        <input type="date" className="input" dir="ltr" style={{ width: 150, padding: 8 }} value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn ghost" onClick={() => up((x) => planLook(x, date, l.ids, l.title), 'به تقویم اضافه شد')}>برنامه</button>
        <button className="btn danger" onClick={() => up((x) => unsaveLook(x, l.id))}>حذف</button>
      </>} />) : <div className="empty"><p>هنوز استایلی ذخیره نکرده‌ای.</p><button className="btn" onClick={() => go('stylist')}>بپرس از استایلیست</button></div>}
    </>
  );
}

// ---------- Plan ----------
function Plan({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i - 3); return today(d); });
  const [pickFor, setPickFor] = useState<string | null>(null);
  return (
    <>
      <h1>تقویم</h1>
      <p className="muted" style={{ marginTop: 0 }}>برنامه‌ی پوشش و تاریخچه‌ی پوشیدن</p>
      <div className="card">{days.map((d) => { const p = s.plan.find((x) => x.date === d); return (
        <div key={d} className="day" style={d === today() ? { background: 'var(--soft)', margin: '0 -16px', padding: '12px 16px' } : undefined}>
          <div className="d"><b>{faDate(d, { day: 'numeric' })}</b><span>{faDate(d, { weekday: 'short' })}</span></div>
          <div className="grow">{p ? <><div>{p.title}</div>{p.worn && <span className="src ai">پوشیده شد</span>}</> : <span className="muted">—</span>}</div>
          {p ? <><div className="mini">{p.ids.slice(0, 3).map((id) => <Pic key={id} g={byId(id)} />)}</div>
            <button aria-label="حذف" onClick={() => up((x) => unplan(x, p.id))}><Icon n="close" s={16} /></button></>
            : <button className="chip" disabled={!s.saved.length} onClick={() => setPickFor(d)}>+ استایل</button>}
        </div>); })}</div>
      {!s.saved.length && <p className="muted" style={{ fontSize: 13 }}>برای برنامه‌ریزی، ابتدا یک استایل ذخیره کن.</p>}
      {pickFor && <Sheet close={() => setPickFor(null)}>
        <h2 style={{ marginTop: 0 }}>{faDate(pickFor)}</h2>
        {s.saved.map((l) => <button key={l.id} style={{ display: 'block', width: '100%', textAlign: 'start' }} onClick={() => { up((x) => planLook(x, pickFor, l.ids, l.title), 'برنامه‌ریزی شد'); setPickFor(null); }}><LookCard look={l} byId={byId} compact /></button>)}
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
