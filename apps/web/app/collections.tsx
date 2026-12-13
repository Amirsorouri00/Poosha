'use client';
// Collections: named groups of saved looks and closet pieces, with a cover, reorder, rename and plain-text share.
import { useState } from 'react';
import { CATEGORIES, fa, uid, type Garment, type Look, type State } from '@poosha/core';
import {
  SUGGESTED, coverIds, createCollection, deleteCollection, moveEntry, piecesIn, removeEntry, renameCollection, resolve, setCover, shareText, toggleEntry,
  type Collection, type Entry,
} from '@poosha/core/collection';
import { Icon, Pic, Sheet } from './kit';
import { FlatLay } from './today';

type Up = (f: (x: State) => State, msg?: string) => void;
type ById = (id: string) => Garment | undefined;

export function Collections({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  const [open, setOpen] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const cols = s.collections ?? [];
  const col = cols.find((c) => c.id === open);
  return (
    <>
      <div className="row" style={{ alignItems: 'baseline', marginTop: 10 }}><h2 className="sec grow" style={{ margin: 0 }}>مجموعه‌ها</h2>
        <button className="pill small" onClick={() => setNaming(true)}>+ مجموعه‌ی تازه</button></div>
      {cols.length ? <div className="colgrid">{cols.map((c) => (
        <button key={c.id} className="colcard" onClick={() => setOpen(c.id)}>
          {coverIds(s, c).length ? <FlatLay ids={coverIds(s, c)} byId={byId} compact /> : <div className="colempty"><Icon n="bookmark" s={26} /></div>}
          <b>{c.name}</b><small className="muted">{fa(resolve(s, c).length)} مورد · {fa(piecesIn(s, c).length)} تکه</small>
        </button>))}</div> : <p className="muted small">کپسول کاری، کمد زمستانی یا هر مجموعه‌ای از استایل‌ها و لباس‌ها.</p>}
      {naming && <NameSheet close={() => setNaming(false)} save={(n) => { const id = uid(); up((x) => createCollection(x, n, id), 'مجموعه ساخته شد'); setNaming(false); setOpen(id); }} />}
      {col && <CollectionPage s={s} up={up} byId={byId} c={col} close={() => setOpen(null)} />}
    </>
  );
}

function NameSheet({ close, save, init = '', note: n0 = '' }: { close: () => void; save: (n: string, note: string) => void; init?: string; note?: string }) {
  const [name, setName] = useState(init), [note, setNote] = useState(n0);
  return (
    <Sheet close={close}>
      <h2 style={{ marginTop: 4 }}>{init ? 'ویرایش مجموعه' : 'مجموعه‌ی تازه'}</h2>
      <label className="field"><span>نام</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
      {!init && <div className="chips wrap">{SUGGESTED.map((x) => <button key={x} className="chip" onClick={() => setName(x)}>{x}</button>)}</div>}
      <label className="field"><span>یادداشت (اختیاری)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} /></label>
      <button className="pill block" disabled={!name.trim()} onClick={() => save(name, note)}>ذخیره</button>
    </Sheet>
  );
}

/** "Add to collection" for a saved look, from the lookbook. */
export function AddToCollection({ s, up, entry, close }: { s: State; up: Up; entry: Entry; close: () => void }) {
  const cols = s.collections ?? [];
  const has = (c: Collection) => c.entries.some((e) => e.kind === entry.kind && e.id === entry.id);
  return (
    <Sheet close={close}>
      <h2 style={{ marginTop: 4 }}>افزودن به مجموعه</h2>
      {cols.map((c) => <label key={c.id} className="packrow"><input type="checkbox" checked={has(c)} onChange={() => up((x) => toggleEntry(x, c.id, entry))} /><span className="grow">{c.name}</span><small className="muted">{fa(c.entries.length)}</small></label>)}
      <button className="ulink small" style={{ marginTop: 10 }} onClick={() => { const id = uid(); up((x) => toggleEntry(createCollection(x, 'مجموعه‌ی تازه', id), id, entry), 'به مجموعه‌ی تازه اضافه شد'); }}>+ مجموعه‌ی تازه با همین</button>
    </Sheet>
  );
}

function CollectionPage({ s, up, byId, c, close }: { s: State; up: Up; byId: ById; c: Collection; close: () => void }) {
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState<'look' | 'item' | null>(null);
  const items = resolve(s, c);
  const isCover = (e: Entry) => (c.cover ? c.cover.kind === e.kind && c.cover.id === e.id : items[0]?.e === e);
  const share = async () => {
    const text = shareText(s, c);
    try { if (navigator.share) await navigator.share({ title: c.name, text }); else { await navigator.clipboard.writeText(text); up((x) => x, 'متن مجموعه کپی شد'); } } catch { /* cancelled */ }
  };
  const Row = ({ e, children }: { e: Entry; children: React.ReactNode }) => (
    <div className="card colrow">
      {children}
      <div className="row" style={{ gap: 4 }}>
        <button className={'chip' + (isCover(e) ? ' on' : '')} onClick={() => up((x) => setCover(x, c.id, e))}>{isCover(e) ? 'جلد' : 'جلد کن'}</button>
        <span className="grow" />
        <button className="ib" aria-label="بالاتر" style={{ transform: 'rotate(-90deg)' }} onClick={() => up((x) => moveEntry(x, c.id, e, -1))}><Icon n="back" s={16} /></button>
        <button className="ib" aria-label="پایین‌تر" style={{ transform: 'rotate(90deg)' }} onClick={() => up((x) => moveEntry(x, c.id, e, 1))}><Icon n="back" s={16} /></button>
        <button className="ib" aria-label="برداشتن" onClick={() => up((x) => removeEntry(x, c.id, e))}><Icon n="close" s={16} /></button>
      </div>
    </div>);
  return (
    <div className="page">
      <div className="pagehead"><button className="ib" aria-label="بستن" onClick={close}><Icon n="close" /></button><b>{c.name}</b>
        <button className="ib" aria-label="حذف مجموعه" onClick={() => { up((x) => deleteCollection(x, c.id), 'مجموعه حذف شد'); close(); }}><Icon n="trash" s={18} /></button></div>
      {c.note && <p className="muted" style={{ marginTop: 0 }}>{c.note}</p>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="pill small" onClick={() => setPick('look')} disabled={!s.saved.length}>+ استایل</button>
        <button className="pill small outline" onClick={() => setPick('item')}>+ لباس</button>
        <button className="pill small outline" onClick={() => setEdit(true)}>ویرایش</button>
        <button className="pill small outline" onClick={share} disabled={!items.length}>اشتراک</button>
      </div>
      <p className="muted small">{fa(items.length)} مورد · {fa(piecesIn(s, c).length)} تکه‌ی جدا</p>
      {items.length ? items.map((x) => 'look' in x
        ? <Row key={x.e.kind + x.e.id} e={x.e}><b>{x.look.title}</b><FlatLay ids={x.look.ids} byId={byId} compact /></Row>
        : <Row key={x.e.kind + x.e.id} e={x.e}><div className="row"><div className="dthumb"><Pic g={x.item} /></div><span className="grow">{x.item.name}<small className="muted"> · {CATEGORIES[x.item.category]}</small></span></div></Row>)
        : <p className="muted">هنوز خالی است. یک استایل ذخیره‌شده یا لباس اضافه کن.</p>}
      {edit && <NameSheet init={c.name} note={c.note} close={() => setEdit(false)} save={(n, note) => { up((x) => renameCollection(x, c.id, n, note)); setEdit(false); }} />}
      {pick && <Sheet close={() => setPick(null)}>
        <h2 style={{ marginTop: 4 }}>{pick === 'look' ? 'افزودن استایل' : 'افزودن لباس'}</h2>
        {pick === 'look' ? s.saved.map((l: Look) => { const on = c.entries.some((e) => e.kind === 'look' && e.id === l.id); return (
          <label key={l.id} className="packrow"><input type="checkbox" checked={on} onChange={() => up((x) => toggleEntry(x, c.id, { kind: 'look', id: l.id }))} /><span className="grow">{l.title}</span><div className="mini">{l.ids.slice(0, 3).map((id) => <Pic key={id} g={byId(id)} />)}</div></label>); })
          : <div className="grid">{s.wardrobe.map((g) => { const on = c.entries.some((e) => e.kind === 'item' && e.id === g.id); return (
            <button key={g.id} className="tile" style={{ outline: on ? '2px solid var(--ink)' : 'none' }} onClick={() => up((x) => toggleEntry(x, c.id, { kind: 'item', id: g.id }))}><Pic g={g} /><div className="cap">{g.name}</div></button>); })}</div>}
        <button className="pill block" style={{ marginTop: 12 }} onClick={() => setPick(null)}>تمام</button>
      </Sheet>}
    </div>
  );
}
