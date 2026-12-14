'use client';
// Closet (v2 design): Closet | Wishlist tabs, add sheet, on-device processing queue with review, item page.
import { useEffect, useRef, useState } from 'react';
import {
  CATEGORIES, COLORS, OCCASIONS, SEASONS, colorLabel, fa, faDate, removeGarment, upsertGarment,
  type Category, type Garment, type Occasion, type Season, type State,
} from '@poosha/core';
import { draftName } from '@poosha/core/vision';
import { parseReceipt, type ReceiptItem } from '@poosha/core/receipt';
import { Icon, Pic, Sheet, processPhoto, resize, scanVideo, type Processed } from './kit';
import { DEVICE_MODEL, cleanFilled, cleanOnDevice, cleanOnServer, deviceModelReady, loadChoice, saveChoice, type Choice, type Cleaned } from './engines';
import type { Engine } from '@poosha/api-client';
import { clientFor } from './api';

type Up = (f: (x: State) => State, msg?: string) => void;
type Sort = 'new' | 'most' | 'least' | 'color';
const SORTS: Record<Sort, string> = { new: 'جدیدترین', most: 'پرپوش‌ترین', least: 'کم‌پوش‌ترین', color: 'رنگ' };
const COLOR_ORDER = Object.keys(COLORS);

export function Closet({ s, open, onAdd, up }: { s: State; open: (g: Garment) => void; onAdd: () => void; up: Up }) {
  const [tab, setTab] = useState<'closet' | 'wish'>('closet');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [sortOpen, setSortOpen] = useState(false);
  const [q, setQ] = useState<string | null>(null);
  const [sel, setSel] = useState<string[] | null>(null);
  const [filter, setFilter] = useState<{ colors: string[]; season: Season | 'any' }>({ colors: [], season: 'any' });
  const [filterOpen, setFilterOpen] = useState(false);
  const w = s.wardrobe;
  const list = w
    .filter((g) => (cat === 'all' || g.category === cat) && (!q || (g.name + colorLabel(g.color) + (g.brand ?? '')).includes(q))
      && (!filter.colors.length || filter.colors.includes(g.color)) && (filter.season === 'any' || g.season === filter.season || g.season === 'all'))
    .sort((a, b) => sort === 'new' ? b.createdAt.localeCompare(a.createdAt) : sort === 'most' ? b.wearCount - a.wearCount : sort === 'least' ? a.wearCount - b.wearCount : COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color));
  const nFilters = filter.colors.length + (filter.season === 'any' ? 0 : 1);
  return (
    <div className="closet">
      <div className="tabs2">
        <button className={tab === 'closet' ? 'on' : ''} onClick={() => setTab('closet')}>کمد</button>
        <button className={tab === 'wish' ? 'on' : ''} onClick={() => setTab('wish')}>علاقه‌مندی‌ها</button>
      </div>
      {tab === 'wish' ? (
        <div className="empty"><Icon n="heart" s={30} /><p>علاقه‌مندی‌ها به‌زودی: لباس‌هایی که دوست داری بخری، با هشدار قیمت فقط از فروشگاه‌های مجاز.</p></div>
      ) : <>
        <button className="pill block" onClick={onAdd}><Icon n="plus" s={18} />افزودن به کمد</button>
        <div className="listbar">
          <div style={{ position: 'relative' }}>
            <button className="sortbtn" onClick={() => setSortOpen((o) => !o)}>{SORTS[sort]}<Icon n="chev" s={16} /></button>
            <div className="muted small">{fa(list.length)} لباس</div>
            {sortOpen && <div className="menu">{(Object.keys(SORTS) as Sort[]).map((k) => <button key={k} className={k === sort ? 'on' : ''} onClick={() => { setSort(k); setSortOpen(false); }}>{SORTS[k]}{k === sort && <Icon n="check" s={16} />}</button>)}</div>}
          </div>
          <div className="row" style={{ gap: 0 }}>
            <button className={'ib' + (q !== null ? ' on' : '')} aria-label="جستجو" onClick={() => setQ(q === null ? '' : null)}><Icon n="search" /></button>
            <button className={'ib' + (sel ? ' on' : '')} aria-label="انتخاب" onClick={() => setSel(sel ? null : [])}><Icon n="select" /></button>
            <button className={'ib' + (nFilters ? ' on' : '')} aria-label="فیلتر" onClick={() => setFilterOpen(true)}><Icon n="filter" />{nFilters ? <i className="dotn">{fa(nFilters)}</i> : null}</button>
          </div>
        </div>
        {q !== null && <input className="input" autoFocus placeholder="جستجو با نام، رنگ یا برند…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />}
        <div className="chips">
          <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => setCat('all')}>همه</button>
          {(Object.keys(CATEGORIES) as Category[]).map((c) => { const n = w.filter((g) => g.category === c).length; return n ? <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(cat === c ? 'all' : c)}>{CATEGORIES[c]} <small>{fa(n)}</small></button> : null; })}
        </div>
        {list.length ? (
          <div className="pgrid">{list.map((g) => { const on = sel?.includes(g.id); return (
            <button key={g.id} className="ptile" onClick={() => sel ? setSel(on ? sel.filter((x) => x !== g.id) : [...sel, g.id]) : open(g)}>
              <Pic g={g} />{g.sample && <span className="badge">نمونه</span>}{sel && <span className={'tick' + (on ? ' on' : '')}>{on && <Icon n="check" s={12} w={2.6} />}</span>}
              <b>{g.brand || CATEGORIES[g.category]}</b><span>{g.name}</span>
            </button>); })}</div>
        ) : (
          <div className="empty"><p>{w.length ? 'چیزی با این فیلترها پیدا نشد.' : 'کمدت خالی است. از عکس‌هایت شروع کن؛ پوشا هر لباس را جدا و تمیز می‌کند.'}</p>{!w.length && <button className="pill" onClick={onAdd}>افزودن به کمد</button>}</div>
        )}
        {sel && <div className="selbar"><span>{fa(sel.length)} انتخاب شده</span>
          <button className="pill sm white" disabled={!sel.length} onClick={() => { if (confirm(`${fa(sel.length)} لباس از کمد حذف شود؟`)) { up((x) => sel.reduce((st, id) => removeGarment(st, id), x), 'حذف شد'); setSel(null); } }}><Icon n="trash" s={16} />حذف</button>
          <button className="pill sm ghostdark" onClick={() => setSel(null)}>لغو</button></div>}
      </>}
      {filterOpen && <Sheet close={() => setFilterOpen(false)}>
        <h2 style={{ marginTop: 4 }}>فیلتر</h2>
        <div className="field"><span>رنگ</span><div className="colors">{Object.entries(COLORS).map(([k, c]) => { const on = filter.colors.includes(k); return <button key={k} aria-label={c.label} title={c.label} className={'dot' + (on ? ' on' : '')} style={{ background: c.hex }} onClick={() => setFilter((f) => ({ ...f, colors: on ? f.colors.filter((x) => x !== k) : [...f.colors, k] }))} />; })}</div></div>
        <div className="field"><span>فصل</span><div className="chips wrap">{(['any', 'spring', 'summer', 'autumn', 'winter'] as const).map((x) => <button key={x} className={'chip' + (filter.season === x ? ' on' : '')} onClick={() => setFilter((f) => ({ ...f, season: x }))}>{x === 'any' ? 'همه' : SEASONS[x]}</button>)}</div></div>
        <div className="row"><button className="pill grow" onClick={() => setFilterOpen(false)}>نمایش {fa(list.length)} لباس</button><button className="pill outline" onClick={() => setFilter({ colors: [], season: 'any' })}>پاک کردن</button></div>
      </Sheet>}
    </div>
  );
}

/** Dark "Add to closet" sheet: pick several photos or take one; manual entry for items without a photo. */
export function AddSheet({ close, start, manual, link, receipt, multi }: { close: () => void; start: (files: File[]) => void; manual: () => void; link: ((url: string) => Promise<void>) | null; receipt: () => void; multi: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fromLink = async () => {
    if (!link || !url.trim()) return;
    setBusy(true); setErr('');
    try { await link(url.trim()); } catch (e) { setErr(e instanceof Error && e.message ? e.message : 'این لینک خوانده نشد.'); } finally { setBusy(false); }
  };
  const [urls, setUrls] = useState<string[]>([]);
  const lib = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null), vid = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState<{ done: number; total: number; stop: { stop: boolean } } | null>(null);
  const runScan = async (f: File) => {
    const stop = { stop: false };
    setScan({ done: 0, total: 1, stop }); setErr('');
    try {
      const r = await scanVideo(f, (done, total) => setScan((s) => s && { ...s, done, total }), stop);
      if (stop.stop) return;
      if (!r.files.length) setErr('در این ویدیو لباسی که کامل و واضح دیده شود پیدا نشد. هر لباس را یکی‌یکی، کامل در کادر و حدود دو ثانیه ثابت نگه دار.');
      else start(r.files);
    } catch (e) { setErr(e instanceof Error ? e.message : 'این ویدیو باز نشد.'); } finally { setScan(null); }
  };
  useEffect(() => { const u = files.map((f) => URL.createObjectURL(f)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [files]);
  const add = (l: FileList | null) => l && setFiles((f) => [...f, ...Array.from(l).filter((x) => x.type.startsWith('image/'))].slice(0, 60));
  return (
    <Sheet close={close} dark>
      <div className="sheethead"><span style={{ width: 38 }} /><b>افزودن به کمد</b>
        <button className="ib round" aria-label="تأیید" disabled={!files.length} onClick={() => start(files)}><Icon n="check" s={18} w={2} /></button></div>
      <div className="sources">
        <button onClick={() => lib.current?.click()}><Icon n="image" />عکس‌ها</button>
        <button onClick={() => cam.current?.click()}><Icon n="camera" />دوربین</button>
        <button onClick={multi}><Icon n="select" />چند لباس در یک عکس</button>
        <button onClick={() => vid.current?.click()}><Icon n="video" />ویدیو</button>
        <button onClick={() => setLinkOpen((o) => !o)} aria-expanded={linkOpen}><Icon n="link" />لینک فروشگاه</button>
        <button onClick={receipt}><Icon n="receipt" />رسید خرید</button>
        <button onClick={manual}><Icon n="pencil" />دستی</button>
      </div>
      {linkOpen && (link ? (
        <form className="linkform" onSubmit={(e) => { e.preventDefault(); fromLink(); }}>
          <input dir="ltr" type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="لینک صفحه‌ی محصول" autoFocus />
          <button className="pill white" disabled={busy || !url.trim()}>{busy ? 'در حال خواندن…' : 'بخوان'}</button>
          <p className="hint">{err || 'نام، برند و عکس را از خود صفحه‌ی محصول می‌خوانیم؛ قیمت و موجودی خوانده نمی‌شود. پیش از افزودن، همه را بررسی می‌کنی.'}</p>
        </form>
      ) : <p className="hint">برای افزودن از لینک در نسخه‌ی وب، در نمایه وارد حساب شو (مرورگر نمی‌تواند صفحه‌ی فروشگاه‌ها را مستقیم بخواند). در اپ گوشی بدون ورود هم کار می‌کند.</p>)}
      <input ref={lib} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <input ref={vid} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) runScan(f); }} />
      {scan && <div className="scanning" role="status"><div className="progress"><i style={{ width: `${(scan.done / scan.total) * 100}%` }} /></div><p className="hint">در حال بررسی ویدیو روی همین دستگاه: {fa(scan.done)} از {fa(scan.total)} فریم</p><button className="pill white" onClick={() => { scan.stop.stop = true; setScan(null); }}>توقف</button></div>}
      {!linkOpen && err && <p className="hint" style={{ color: '#ffb4a8' }}>{err}</p>}
      <p className="hint">{files.length ? `${fa(files.length)} عکس انتخاب شده. پوشا روی همین دستگاه پس‌زمینه را حذف می‌کند و دسته و رنگ را حدس می‌زند؛ عکسی جایی فرستاده نمی‌شود.` : 'هر لباس را جدا، روی یک سطح ساده، عکس بگیر. می‌توانی چند عکس را با هم انتخاب کنی.'}</p>
      {files.length > 0 && <div className="camroll">{urls.map((u, i) => (
        <button key={u} onClick={() => setFiles((f) => f.filter((_, j) => j !== i))} aria-label="برداشتن"><img src={u} alt="" /><span className="tick on"><Icon n="check" s={12} w={2.6} /></span></button>))}</div>}
      {files.length > 0 && <button className="pill white block" style={{ marginTop: 14 }} onClick={() => start(files)}>پردازش {fa(files.length)} عکس</button>}
    </Sheet>
  );
}

type Job = { id: string; file: File; seed?: Partial<Garment>; status: 'queued' | 'working' | 'ready' | 'error'; out?: Processed; draft: Partial<Garment>; look?: Look; error?: string; open?: boolean; ai?: Cleaned; aiError?: string; readBy?: string; filled?: string; filling?: boolean; fillNote?: string };
type Look = 'filled' | 'ai' | 'pretty' | 'cut' | 'photo';
const LOOKS: [Look, string][] = [['filled', 'تکمیل‌شده با هوش مصنوعی'], ['ai', 'هوش مصنوعی'], ['pretty', 'مرتب‌شده'], ['cut', 'بدون پس‌زمینه'], ['photo', 'عکس اصلی']];
const imageOf = (j: Job) => { const o = j.out; if (!o) return undefined; const l = j.look ?? 'photo'; return (l === 'filled' && j.filled) || (l === 'ai' && j.ai?.pretty) || (l === 'pretty' && o.pretty) || (l !== 'photo' && o.cutout) || o.photo; };
const hasLook = (j: Job, k: Look) => k === 'filled' ? !!j.filled : k === 'ai' ? !!j.ai : k === 'pretty' ? !!j.out?.pretty : k === 'cut' ? !!j.out?.cutout : true;

/** Processing queue + review: every item is checked by the user before it enters the closet. */
export function Review({ files, seeds, close, up, api, vision, multi }: { files: File[]; seeds?: Partial<Garment>[]; close: () => void; up: Up; api: string; vision: boolean; multi?: boolean }) {
  const [jobs, setJobs] = useState<Job[]>(() => files.map((f, i) => ({ id: `${Date.now()}-${i}`, file: f, seed: seeds?.[i], status: 'queued', draft: {} })));
  const [consent, setConsent] = useState(false);
  const [choice, setChoice] = useState<Choice>(loadChoice);
  const [avail, setAvail] = useState<{ clean: Engine[]; read: Engine[] }>({ clean: [], read: [] });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const server = api ? await clientFor(api).ai.engines().catch(() => ({ clean: [], read: [] })) : { clean: [], read: [] };
      const device = (await deviceModelReady()) ? [DEVICE_MODEL] : [];
      setAvail({ clean: [...device, ...server.clean], read: server.read });
    })();
  }, [api]);
  const patch = (id: string, p: Partial<Job> | ((j: Job) => Partial<Job>)) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...(typeof p === 'function' ? p(j) : p) } : j)));
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const j of jobs) {
        if (stop) return;
        patch(j.id, { status: 'working' });
        await new Promise((r) => setTimeout(r, 16));
        try {
          const out = await processPhoto(j.file);
          const a = out.analysis;
          patch(j.id, { status: 'ready', out, look: out.pretty && a.confidence >= 0.5 ? 'pretty' : out.cutout ? 'cut' : 'photo', draft: { name: draftName(a.category, a.color), category: a.category, color: a.color, season: 'all', occasions: ['daily'], ...j.seed } });
        } catch { patch(j.id, { status: 'error', error: 'این عکس باز نشد.' }); }
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pick = (p: Partial<Choice>) => { const c = { ...choice, ...p }; setChoice(c); saveChoice(c); setConsent(false); };
  const cleaner = avail.clean.find((x) => x.id === choice.clean), reader = avail.read.find((x) => x.id === choice.read);
  const outside = [cleaner, reader].filter((x): x is Engine => !!x?.hosted);
  // Runs the chosen engines on every ready item. Hosted engines only with the consent box ticked; failures keep the on-device result.
  const runEngines = async () => {
    setBusy(true);
    for (const j of jobs) {
      if (j.status !== 'ready' || !j.out) continue;
      const big = await resize(j.file, 1024);
      if (cleaner) {
        try {
          const ai = cleaner.id === DEVICE_MODEL.id ? await cleanOnDevice(big) : await cleanOnServer(api, big, cleaner.id, consent);
          patch(j.id, { ai, look: 'ai', aiError: undefined });
        } catch (e) { patch(j.id, { aiError: `${cleaner.label}: ${(e as Error).message}؛ نتیجه‌ی روی دستگاه نگه داشته شد.` }); }
      }
      if (reader) {
        try { const { engine: _e, model, ...t } = await clientFor(api).ai.read(big, reader.id, consent); patch(j.id, (x) => ({ draft: { ...x.draft, ...t }, readBy: `${reader.label} (${model})` })); }
        catch (e) { patch(j.id, (x) => ({ aiError: [x.aiError, `${reader.label}: ${(e as Error).message}`].filter(Boolean).join(' · ') })); }
      }
    }
    setBusy(false);
  };
  const fillJob = async (j: Job) => {
    const cut = j.ai?.cutout ?? j.out?.cutout;
    if (!cut || !api) return;
    patch(j.id, { filling: true, fillNote: undefined });
    try {
      const r = await clientFor(api).ai.fill(cut, j.draft.category ?? 'top');
      if (!r.filled) patch(j.id, { filling: false, fillNote: 'بخش پنهانی پیدا نشد؛ لباس کامل است.' });
      else { const f = await cleanFilled(r.image); patch(j.id, { filling: false, filled: f, look: 'filled',
        fillNote: `${fa(Math.round(r.share * 100))}٪ از لباس با هوش مصنوعی (${r.engine === 'sd-inpaint' ? 'Stable Diffusion' : 'OpenCV'}) روی لپ‌تاپ تکمیل شد. اگر نخواستی، «بدون پس‌زمینه» را بزن.` }); }
    } catch (e) { patch(j.id, { filling: false, fillNote: `تکمیل نشد: ${(e as Error).message}` }); }
  };
  const ready = jobs.filter((j) => j.status === 'ready');
  const done = jobs.filter((j) => j.status === 'ready' || j.status === 'error').length;
  // Several clothes from one photo: cut out (laptop Apple) and read (laptop Qwen) without waiting for a tap.
  const [autoRan, setAutoRan] = useState(false);
  useEffect(() => {
    if (!multi || autoRan || done < jobs.length || !avail.clean.length) return;
    const pref = { clean: avail.clean.some((x) => x.id === 'parts') ? 'parts' : choice.clean, read: avail.read.some((x) => x.id === 'qwen') ? 'qwen' : choice.read };
    if (pref.clean !== choice.clean || pref.read !== choice.read) { setChoice((c) => ({ ...c, ...pref })); return; }
    if (outside.length) return; // never send a photo to a hosted engine without consent
    setAutoRan(true); runEngines();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multi, autoRan, done, avail, choice]);
  const unsure = (j: Job) => !!j.out && (!j.out.analysis.ok || j.out.analysis.confidence < 0.5 || j.out.analysis.categoryConfidence < 0.6);
  const save = () => {
    up((s) => ready.reduce((st, j) => upsertGarment(st, {
      name: (j.draft.name ?? '').trim() || draftName(j.draft.category ?? 'top', j.draft.color ?? 'black'), category: j.draft.category ?? 'top', color: j.draft.color ?? 'black',
      occasions: j.draft.occasions?.length ? j.draft.occasions : ['daily'], season: j.draft.season ?? 'all', brand: j.draft.brand, notes: j.draft.notes,
      image: imageOf(j),
    }), s), `${fa(ready.length)} لباس به کمد اضافه شد`);
    close();
  };
  return (
    <div className="page">
      <div className="pagehead"><button className="ib" aria-label="بستن" onClick={close}><Icon n="close" /></button><b>لباس‌های جدید</b><span style={{ width: 40 }} /></div>
      <h1 style={{ fontSize: 22 }}>{done < jobs.length ? `در حال آماده‌سازی ${fa(done)} از ${fa(jobs.length)}` : `${fa(ready.length)} لباس آماده است`}</h1>
      <p className="muted" style={{ marginTop: 2, fontSize: 13.5 }}>{seeds?.length ? 'نام، برند، دسته و رنگ از صفحه‌ی محصول خوانده شد و پس‌زمینه‌ی عکس روی همین دستگاه حذف شد. پیش از افزودن نگاهشان کن.' : 'پس‌زمینه روی همین دستگاه حذف شد و دسته و رنگ از روی شکل و رنگ حدس زده شد. موارد علامت‌دار را نگاه کن.'}</p>
      <div className="progress"><i style={{ width: `${(done / jobs.length) * 100}%` }} /></div>
      {(avail.clean.length > 0 || avail.read.length > 0) && <div className="engines">
        <label>تمیز کردن عکس<select value={cleaner ? choice.clean : 'classic'} onChange={(e) => pick({ clean: e.target.value })}>
          <option value="classic">روش ساده روی دستگاه · رایگان</option>
          {avail.clean.map((x) => <option key={x.id} value={x.id}>{x.label}{x.hosted ? ' · روی سرور، پولی' : ' · رایگان، بدون ارسال'}</option>)}</select></label>
        <label>تشخیص لباس<select value={reader ? choice.read : 'rules'} onChange={(e) => pick({ read: e.target.value })}>
          <option value="rules">حدس روی دستگاه · رایگان</option>
          {avail.read.map((x) => <option key={x.id} value={x.id}>{x.label}{x.hosted ? ' · سرویس بیرونی، پولی' : ' · سرور خودم'}</option>)}</select></label>
        {outside.length > 0 && <label className="row consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          اجازه می‌دهم این عکس‌ها به {outside.map((x) => x.label).join(' و ')} فرستاده شوند. ممکن است برای هر عکس هزینه داشته باشد.</label>}
        {(cleaner || reader) && <button className="pill" disabled={busy || done < jobs.length || (outside.length > 0 && !consent)} onClick={runEngines}>{busy ? 'در حال اجرا…' : `اجرا روی ${fa(ready.length)} لباس`}</button>}
      </div>}
      {jobs.map((j) => (
        <div key={j.id} className="rrow">
          <div className="rthumb">{j.out ? <Pic g={{ image: imageOf(j), name: j.draft.name }} /> : <div className="pic"><span className="spinner dark" /></div>}</div>
          <div className="grow" style={{ minWidth: 0 }}>
            {j.status === 'ready' ? <>
              <input className="bare" value={j.draft.name ?? ''} onChange={(e) => patch(j.id, (x) => ({ draft: { ...x.draft, name: e.target.value } }))} aria-label="نام" />
              <div className="muted small">{CATEGORIES[j.draft.category!]} · {colorLabel(j.draft.color!)} · {SEASONS[j.draft.season!]}</div>
              {j.ai && <div className="muted small">عکس: {avail.clean.find((x) => x.id === j.ai!.engine)?.label ?? j.ai.engine}{j.readBy ? ` · تشخیص: ${j.readBy}` : ''}</div>}
              {!j.ai && j.readBy && <div className="muted small">تشخیص: {j.readBy}</div>}
              {j.aiError && <div className="warn"><Icon n="warn" s={14} />{j.aiError}</div>}
              {unsure(j) && !j.ai && <div className="warn"><Icon n="warn" s={14} />{!j.out!.analysis.ok ? j.out!.analysis.reason + ' عکس اصلی نگه داشته شد.' : j.out!.analysis.confidence < 0.5 ? 'لبه‌ی لباس مطمئن نیست؛ نتیجه را نگاه کن.' : 'دسته را بررسی کن.'}</div>}
            </> : <div className="muted small">{j.status === 'error' ? j.error : j.status === 'working' ? 'در حال حذف پس‌زمینه…' : 'در صف'}</div>}
          </div>
          {j.status === 'ready' && <button className="ib soft" aria-label="ویرایش" onClick={() => patch(j.id, { open: !j.open })}><Icon n="pencil" s={18} /></button>}
          {j.status !== 'working' && <button className="ib" aria-label="برداشتن" onClick={() => setJobs((js) => js.filter((x) => x.id !== j.id))}><Icon n="close" s={18} /></button>}
          {j.open && j.status === 'ready' && <div className="redit">
            <div className="chips wrap">{(Object.keys(CATEGORIES) as Category[]).map((c) => <button key={c} className={'chip' + (j.draft.category === c ? ' on' : '')} onClick={() => patch(j.id, (x) => ({ draft: { ...x.draft, category: c } }))}>{CATEGORIES[c]}</button>)}</div>
            <div className="colors">{Object.entries(COLORS).map(([k, c]) => <button key={k} aria-label={c.label} title={c.label} className={'dot sm' + (j.draft.color === k ? ' on' : '')} style={{ background: c.hex }} onClick={() => patch(j.id, (x) => ({ draft: { ...x.draft, color: k } }))} />)}</div>
            <div className="chips wrap">{(Object.keys(SEASONS) as Season[]).map((x) => <button key={x} className={'chip' + (j.draft.season === x ? ' on' : '')} onClick={() => patch(j.id, (y) => ({ draft: { ...y.draft, season: x } }))}>{SEASONS[x]}</button>)}</div>
            <div className="chips wrap">{(Object.keys(OCCASIONS) as Occasion[]).map((o) => { const on = j.draft.occasions?.includes(o); return <button key={o} className={'chip' + (on ? ' on' : '')} onClick={() => patch(j.id, (y) => ({ draft: { ...y.draft, occasions: on ? y.draft.occasions!.filter((z) => z !== o) : [...(y.draft.occasions ?? []), o] } }))}>{OCCASIONS[o].label}</button>; })}</div>
            {multi && api && (j.ai?.cutout || j.out?.cutout) && !j.filled && <button className="pill small outline" disabled={j.filling} onClick={() => fillJob(j)}>{j.filling ? 'در حال تکمیل روی لپ‌تاپ…' : 'تکمیل بخش‌های پنهان (هوش مصنوعی)'}</button>}
            {j.fillNote && <div className="muted small">{j.fillNote}</div>}
            {(j.out?.cutout || j.ai) && <div className="seg" role="radiogroup" aria-label="عکس لباس">{LOOKS.filter(([k]) => hasLook(j, k)).map(([k, l]) => <button key={k} role="radio" aria-checked={(j.look ?? 'photo') === k} className={(j.look ?? 'photo') === k ? 'on' : ''} onClick={() => patch(j.id, { look: k })}>{l}</button>)}</div>}
          </div>}
        </div>
      ))}
      <div className="bottombar"><button className="pill block" disabled={!ready.length || done < jobs.length} onClick={save}>{done < jobs.length ? 'کمی صبر کن…' : `افزودن ${fa(ready.length)} لباس به کمد`}</button></div>
    </div>
  );
}

/** Full-screen item page (v2): big product panel, brand, name, wear line, attributes, actions. */
export function ItemPage({ g, close, edit, style, remove }: { g: Garment; close: () => void; edit: () => void; style: () => void; remove: () => void }) {
  const [menu, setMenu] = useState(false);
  const cpw = g.price ? Math.round(g.price / Math.max(1, g.wearCount)) : 0;
  return (
    <div className="page item">
      <div className="hero"><Pic g={g} />
        <div className="herobar"><button className="ib round white" aria-label="بازگشت" onClick={close}><Icon n="back" /></button>
          <div style={{ position: 'relative' }}><button className="ib round white" aria-label="بیشتر" onClick={() => setMenu((m) => !m)}><Icon n="more" /></button>
            {menu && <div className="menu left"><button onClick={edit}><Icon n="pencil" s={16} />ویرایش</button><button className="danger" onClick={remove}><Icon n="trash" s={16} />حذف از کمد</button></div>}</div></div>
      </div>
      <div style={{ padding: '14px 2px 0' }}>
        {g.brand && <p className="brandline">{g.brand}</p>}
        <h1 style={{ fontSize: 21, margin: 0 }}>{g.name}</h1>
        <p className="muted small" style={{ margin: '2px 0 8px' }}>
          {g.wearCount ? `${fa(g.wearCount)} بار پوشیده` : 'هنوز نپوشیده'}{g.lastWorn ? ` · آخرین بار ${faDate(g.lastWorn, { day: 'numeric', month: 'long' })}` : ''}{cpw ? ` · ${fa(cpw.toLocaleString())} تومان هر بار` : ''}
        </p>
        {([['دسته', CATEGORIES[g.category]], ['رنگ', colorLabel(g.color)], ['فصل', SEASONS[g.season]], ['مناسبت', g.occasions.map((o) => OCCASIONS[o].label).join('، ')], ...(g.price ? [['قیمت خرید', `${fa(g.price.toLocaleString())} تومان`]] : [])] as [string, string][]).map(([a, b]) => (
          <div key={a} className="attr"><span>{a}</span><span>{b}</span></div>))}
        {g.sample && <p className="muted small" style={{ marginTop: 10 }}>این یک لباس نمونه است.</p>}
      </div>
      <div className="bottombar row"><button className="pill grow" onClick={style}><Icon n="spark" s={18} />استایل با این</button><button className="pill outline" onClick={edit}><Icon n="pencil" s={18} />ویرایش</button></div>
    </div>
  );
}

type Row = ReceiptItem & { on: boolean; color?: string };

/** Receipt / order import: paste the text, or read a receipt photo in this browser; tick items to add. */
export function ReceiptSheet({ close, up }: { close: () => void; up: Up }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ocr, setOcr] = useState<{ p: number } | null>(null);
  const [err, setErr] = useState('');
  const photo = useRef<HTMLInputElement>(null);
  const find = (t = text) => { const r = parseReceipt(t).map((x) => ({ ...x, on: true })); setRows(r); setErr(r.length ? '' : 'در این متن لباسی پیدا نشد. اگر نام لباس‌ها در رسید هست، متن را بررسی یا دستی اضافه کن.'); };
  const read = async (f: File) => {
    setOcr({ p: 0 }); setErr('');
    try {
      const { createWorker } = await import('tesseract.js');
      const base = new URL('ocr/', location.href).href;
      const w = await createWorker(['fas', 'eng'], 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true, workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => m.status === 'recognizing text' && setOcr({ p: m.progress }) });
      const { data } = await w.recognize(f);
      await w.terminate();
      setText(data.text); find(data.text);
    } catch { setErr('خواندن عکس رسید نشد. متن رسید را بچسبان.'); } finally { setOcr(null); }
  };
  const patch = (i: number, p: Partial<Row>) => setRows((r) => r && r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const chosen = rows?.filter((r) => r.on) ?? [];
  const add = () => {
    up((s) => chosen.reduce((st, r) => upsertGarment(st, { name: r.name, category: r.category, color: r.color ?? 'grey', occasions: ['daily'], season: 'all', notes: 'از رسید خرید' }), s), `${fa(chosen.length)} لباس به کمد اضافه شد`);
    close();
  };
  return (
    <div className="page">
      <div className="pagehead"><button className="ib" aria-label="بستن" onClick={close}><Icon n="close" /></button><b>رسید خرید</b><span style={{ width: 40 }} /></div>
      <p className="muted" style={{ fontSize: 13.5 }}>متن رسید، ایمیل یا پیامک سفارش را بچسبان، یا از رسید عکس بگیر. عکس روی همین دستگاه خوانده می‌شود و جایی فرستاده نمی‌شود. قیمت‌ها ذخیره نمی‌شوند.</p>
      <textarea className="receipt-text" dir="auto" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'مثلاً:\nشلوار جین راسته آبی  ۱٬۸۹۰٬۰۰۰ تومان\nکت تک پشمی سرمه‌ای  ۴٬۵۰۰٬۰۰۰ تومان'} aria-label="متن رسید" />
      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        <button className="pill" style={{ flex: 1 }} disabled={!text.trim() || !!ocr} onClick={() => find()}>پیدا کردن لباس‌ها</button>
        <button className="pill light" disabled={!!ocr} onClick={() => photo.current?.click()}><Icon n="camera" s={18} />عکس رسید</button>
      </div>
      <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(f); }} />
      {ocr && <><div className="progress"><i style={{ width: `${ocr.p * 100}%` }} /></div><p className="muted" style={{ fontSize: 13 }}>در حال خواندن رسید روی همین دستگاه… بار اول داده‌ی زبان (حدود ۴ مگابایت) از خود پوشا بارگیری می‌شود.</p></>}
      {err && <p className="muted" style={{ color: 'var(--warn)', fontSize: 13.5 }}>{err}</p>}
      {rows && rows.length > 0 && <div className="rlist">
        {rows.map((r, i) => (
          <div key={i} className={'rrow' + (r.on ? '' : ' off')}>
            <input type="checkbox" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} aria-label={'افزودن ' + r.name} />
            <Pic g={{ name: r.name, category: r.category, color: r.color ?? 'grey' }} />
            <div className="rfields">
              <input value={r.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="نام" />
              <div className="row" style={{ gap: 6 }}>
                <select value={r.category} onChange={(e) => patch(i, { category: e.target.value as Category })} aria-label="دسته">{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <select value={r.color ?? ''} onChange={(e) => patch(i, { color: e.target.value })} aria-label="رنگ" className={r.color ? '' : 'need'}>
                  {!r.color && <option value="">رنگ؟</option>}{Object.entries(COLORS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                {r.qty > 1 && <span className="muted" style={{ fontSize: 12 }}>{fa(r.qty)} عدد</span>}
              </div>
            </div>
          </div>))}
      </div>}
      {rows && rows.length > 0 && <button className="pill block" style={{ position: 'sticky', bottom: 16, marginTop: 16 }} disabled={!chosen.length} onClick={add}>افزودن {fa(chosen.length)} لباس به کمد</button>}
    </div>
  );
}
