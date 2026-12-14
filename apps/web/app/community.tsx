'use client';
// Community on the web: feed, weekly Top 100, people, profiles, one look with comments and restyle, sharing a look,
// and the moderator queue. Profiles start private; nothing is shared until a look is posted.
import { useCallback, useEffect, useState } from 'react';
import { fa, saveLook, uid, type Garment, type Look, type State } from '@poosha/core';
import { noMatchText } from '@poosha/core/inspo';
import { HANDLE, audienceText, lookToSnap, restyle, statusText, type Card, type Post, type PostPiece, type ProfileView } from '@poosha/core/social';
import { clientFor } from './api';
import { Icon, Pic, Sheet } from './kit';

type Up = (f: (x: State) => State, msg?: string) => void;
type View = { k: 'feed' | 'top' | 'people' | 'mod' } | { k: 'user'; h: string } | { k: 'post'; id: string };
const at = (h: string) => '@' + h;
const ago = (t: number) => { const m = Math.max(1, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? `${fa(m)} دقیقه پیش` : m < 1440 ? `${fa(Math.round(m / 60))} ساعت پیش` : `${fa(Math.round(m / 1440))} روز پیش`; };
const flip = (l: Post[], id: string) => l.map((x) => (x.id === id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1), weekLikes: x.weekLikes === undefined ? undefined : x.weekLikes + (x.liked ? -1 : 1) } : x));
const pg = (g: PostPiece): Partial<Garment> => ({ ...g, image: g.image ?? undefined });

export function Community({ s, up, api }: { s: State; up: Up; api: string }) {
  const c = api ? clientFor(api) : null;
  const [signed, setSigned] = useState<boolean | null>(null);
  const [view, setView] = useState<View>({ k: 'feed' });
  const [me, setMe] = useState<(Card & { requests: number; moderator: boolean }) | null>(null);
  useEffect(() => { if (!c) { setSigned(false); return; } c.user().then((u) => { setSigned(!!u); if (u) c.social.me().then(setMe).catch(() => {}); }); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c || !signed) return <p className="muted" style={{ marginTop: 12 }}>برای دیدن و هم‌رسانی لوک‌ها از «پروفایل» وارد شو. تا وقتی خودت لوکی را هم‌رسانی نکنی، چیزی از تو دیده نمی‌شود.</p>;
  const go = (v: View) => { setView(v); scrollTo(0, 0); };
  return (
    <div style={{ marginTop: 10 }}>
      <div className="chips wrap">
        {([['feed', 'دنبال‌شده‌ها'], ['top', 'برترین‌های هفته'], ['people', 'افراد']] as const).map(([k, l]) => <button key={k} className={'chip' + (view.k === k ? ' on' : '')} onClick={() => go({ k })}>{l}</button>)}
        {me && <button className={'chip' + (view.k === 'user' && view.h === me.handle ? ' on' : '')} onClick={() => go({ k: 'user', h: me.handle })}>پروفایل من{me.requests ? ` · ${fa(me.requests)} درخواست` : ''}</button>}
        {me?.moderator && <button className={'chip' + (view.k === 'mod' ? ' on' : '')} onClick={() => go({ k: 'mod' })}>صف بررسی</button>}
      </div>
      {view.k === 'feed' || view.k === 'top' ? <List key={view.k} c={c} top={view.k === 'top'} go={go} />
        : view.k === 'people' ? <People c={c} go={go} />
        : view.k === 'user' ? <Profile key={view.h} c={c} h={view.h} go={go} onMe={() => c.social.me().then(setMe)} />
        : view.k === 'post' ? <PostView key={view.id} c={c} id={view.id} s={s} up={up} go={go} />
        : <Mod c={c} />}
    </div>
  );
}

type C = ReturnType<typeof clientFor>;
type Go = (v: View) => void;

function PostCard({ p, go, onLike, rank }: { p: Post; go: Go; onLike: () => void; rank?: number }) {
  return (
    <div className="lookcard" style={{ marginTop: 10, cursor: 'pointer' }} onClick={() => go({ k: 'post', id: p.id })}>
      <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
        {rank && <b style={{ fontSize: 18 }}>{fa(rank)}</b>}
        <button className="ulink grow" style={{ textAlign: 'start' }} onClick={(e) => { e.stopPropagation(); go({ k: 'user', h: p.by.handle }); }}><b>{p.by.name || at(p.by.handle)}</b> <small className="muted">{at(p.by.handle)} · {ago(p.created)}{p.place ? ` · ${p.place}` : ''} · {audienceText(p.audience)}</small></button>
      </div>
      <b>{p.look.title}</b>
      {p.restyleOf && <div className="muted small">بازسازی {p.restyleOf.by ? 'لوک ' + at(p.restyleOf.by.handle) : 'یک لوک'} با کمد خودش</div>}
      <div className="row" style={{ gap: 6, marginTop: 6 }}>{p.look.pieces.slice(0, 4).map((g, i) => <div key={i} style={{ width: 72 }}><Pic g={pg(g)} /></div>)}</div>
      {p.caption && <p className="small">{p.caption}</p>}
      {p.status !== 'ok' && <p className="warn small">{statusText[p.status]}</p>}
      <div className="row small muted" style={{ gap: 12, alignItems: 'center' }}>
        <button className="btn ghost" aria-pressed={p.liked} onClick={(e) => { e.stopPropagation(); onLike(); }}><Icon n="heart" /> {p.liked ? 'پسندیدی' : 'پسند'}</button>
        <span>{fa(p.weekLikes ?? p.likes)}{p.weekLikes !== undefined ? ' این هفته' : ''}</span><span>{fa(p.comments)} نظر</span>
      </div>
    </div>
  );
}

function List({ c, top, go }: { c: C; top: boolean; go: Go }) {
  const [posts, setPosts] = useState<Post[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { (top ? c.social.top() : c.social.feed()).then((r) => setPosts(r.posts)).catch((e) => setErr(e.message)); }, [c, top]);
  const like = (p: Post) => { setPosts((l) => l && flip(l, p.id)); c.social.like(p.id, !p.liked).catch(() => setPosts((l) => l && flip(l, p.id))); };
  if (err) return <p className="warn">{err}</p>;
  if (!posts) return <p className="muted">در حال بارگذاری…</p>;
  return posts.length ? <>{posts.map((p, i) => <PostCard key={p.id} p={p} go={go} rank={top ? i + 1 : undefined} onLike={() => like(p)} />)}</>
    : <p className="muted">{top ? 'این هفته هنوز لوک عمومی پسندیده‌شده‌ای نیست.' : 'هنوز چیزی نیست. کسی را دنبال کن یا از لوک‌بوک یک لوک هم‌رسانی کن.'}</p>;
}

function People({ c, go }: { c: C; go: Go }) {
  const [q, setQ] = useState(''), [people, setPeople] = useState<Card[]>([]);
  return (<>
    <input className="input" style={{ marginTop: 10 }} value={q} placeholder="نام کاربری یا نام" onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length >= 2) c.social.search(e.target.value).then((r) => setPeople(r.people)).catch(() => {}); else setPeople([]); }} />
    <p className="muted small">پروفایل‌های خصوصی فقط با نام کاربری دقیق پیدا می‌شوند.</p>
    {people.map((p) => <button key={p.handle} className="lookcard" style={{ display: 'block', width: '100%', textAlign: 'start', marginTop: 8 }} onClick={() => go({ k: 'user', h: p.handle })}><b>{p.name || at(p.handle)}</b> <small className="muted">{at(p.handle)} · {p.public ? 'عمومی' : 'خصوصی'}</small></button>)}
  </>);
}

function Profile({ c, h, go, onMe }: { c: C; h: string; go: Go; onMe: () => void }) {
  const [p, setP] = useState<ProfileView | null>(null), [err, setErr] = useState('');
  const [reqs, setReqs] = useState<Card[]>([]), [blocked, setBlocked] = useState<Card[]>([]);
  const [form, setForm] = useState<{ handle: string; name: string; bio: string } | null>(null);
  const load = useCallback(async (handle = h) => {
    try { const v = await c.social.profile(handle); setP(v); if (v.me) { setReqs((await c.social.requests()).requests); setBlocked((await c.social.blocks()).people); } }
    catch (e) { setErr((e as Error).message); }
  }, [c, h]);
  useEffect(() => { load(); }, [load]);
  const act = (f: () => Promise<unknown>, after: () => unknown = () => load()) => f().then(after).catch((e) => alert(e.message));
  const like = (x: Post) => { setP((v) => v && { ...v, posts: flip(v.posts, x.id) }); c.social.like(x.id, !x.liked).catch(() => load()); };
  if (err) return <p className="warn">{err}</p>;
  if (!p) return <p className="muted">در حال بارگذاری…</p>;
  return (<>
    <h2 className="sec">{p.name || at(p.handle)} <small className="muted">{at(p.handle)}</small></h2>
    {p.bio && <p>{p.bio}</p>}
    <p className="muted small">{fa(p.followers)} دنبال‌کننده · {fa(p.following)} دنبال‌شده · {p.public ? 'پروفایل عمومی' : 'پروفایل خصوصی'}</p>
    {!p.me && <div className="row" style={{ gap: 8 }}>
      <button className={p.follow === 'none' ? 'pill small' : 'pill small outline'} onClick={() => act(() => (p.follow === 'none' ? c.social.follow(p.handle) : c.social.unfollow(p.handle)))}>{p.follow === 'following' ? 'دنبال می‌کنی · لغو' : p.follow === 'requested' ? 'درخواست فرستاده شد · لغو' : 'دنبال کردن'}</button>
      {p.followsMe && <button className="btn ghost" onClick={() => act(() => c.social.removeFollower(p.handle))}>حذف از دنبال‌کننده‌ها</button>}
      <button className="btn ghost" onClick={() => act(() => c.social.report('user', p.handle, 'گزارش از پروفایل'), () => alert('گزارش ثبت شد'))}>گزارش</button>
      <button className="btn danger" onClick={() => confirm('مسدود شود؟ هر دو دیگر هم را نمی‌بینید.') && act(() => c.social.block(p.handle, true), () => go({ k: 'feed' }))}>مسدود کردن</button>
    </div>}
    {p.me && <div className="lookcard" style={{ marginTop: 8 }}>
      {form ? <>
        <input className="input" dir="ltr" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value.trim().toLowerCase() })} placeholder="نام کاربری" />
        {!HANDLE.test(form.handle) && <p className="warn small">۳ تا ۲۴ حرف انگلیسی کوچک، عدد، نقطه یا _</p>}
        <input className="input" style={{ marginTop: 6 }} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="نام نمایشی" />
        <textarea className="input" style={{ marginTop: 6 }} maxLength={160} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="درباره‌ی من" />
        <button className="pill small" style={{ marginTop: 6 }} disabled={!HANDLE.test(form.handle)} onClick={() => act(() => c.social.updateMe(form), () => { setForm(null); onMe(); go({ k: 'user', h: form.handle }); })}>ذخیره</button>
      </> : <button className="btn ghost" onClick={() => setForm({ handle: p.handle, name: p.name, bio: p.bio })}>ویرایش پروفایل</button>}
      <label className="row" style={{ gap: 8, marginTop: 10 }}><input type="checkbox" checked={p.public} onChange={(e) => act(() => c.social.updateMe({ public: e.target.checked }))} /><b>پروفایل عمومی</b></label>
      <p className="muted small">{p.public ? 'همه می‌توانند پروفایل و لوک‌هایی را که «عمومی» هم‌رسانی می‌کنی ببینند و بدون درخواست دنبالت کنند.' : 'فقط دنبال‌کننده‌هایی که تأیید کرده‌ای لوک‌هایت را می‌بینند.'} کمد و آواتار تو هیچ‌وقت دیده نمی‌شود.</p>
      {reqs.length > 0 && <><b className="small">درخواست‌های دنبال کردن</b>{reqs.map((r) => <div key={r.handle} className="row" style={{ gap: 6, marginTop: 4 }}>
        <span className="grow small">{r.name || at(r.handle)} · {at(r.handle)}</span>
        <button className="pill small" onClick={() => act(() => c.social.answer(r.handle, true), () => { load(); onMe(); })}>تأیید</button>
        <button className="pill small outline" onClick={() => act(() => c.social.answer(r.handle, false), () => { load(); onMe(); })}>رد</button></div>)}</>}
      {blocked.length > 0 && <><b className="small" style={{ display: 'block', marginTop: 8 }}>مسدودشده‌ها</b>{blocked.map((b) => <div key={b.handle} className="row" style={{ gap: 6 }}>
        <span className="grow small">{at(b.handle)}</span><button className="btn ghost" onClick={() => act(() => c.social.block(b.handle, false))}>رفع مسدودی</button></div>)}</>}
      <p className="muted small">برای هم‌رسانی، در لوک‌بوک روی «هم‌رسانی» یک لوک بزن.</p>
    </div>}
    {p.locked ? <p className="muted">این پروفایل خصوصی است. بعد از تأیید درخواستت، لوک‌هایش را می‌بینی.</p>
      : p.posts.length ? p.posts.map((x) => <PostCard key={x.id} p={x} go={go} onLike={() => like(x)} />) : <p className="muted">هنوز لوکی هم‌رسانی نشده.</p>}
  </>);
}

function PostView({ c, id, s, up, go }: { c: C; id: string; s: State; up: Up; go: Go }) {
  const [p, setP] = useState<Post | null>(null), [err, setErr] = useState(''), [text, setText] = useState('');
  const [mine, setMine] = useState<ReturnType<typeof restyle> | null>(null), [saved, setSaved] = useState<Look | null>(null), [sharing, setSharing] = useState(false);
  const load = useCallback(() => c.social.post(id).then(setP).catch((e) => setErr(e.message)), [c, id]);
  useEffect(() => { load(); }, [load]);
  const act = (f: () => Promise<unknown>, after: () => unknown = load) => f().then(after).catch((e) => alert(e.message));
  if (err) return <p className="warn">{err}</p>;
  if (!p) return <p className="muted">در حال بارگذاری…</p>;
  return (<>
    <button className="ulink" onClick={() => go({ k: 'user', h: p.by.handle })}><b>{p.by.name || at(p.by.handle)}</b> <small className="muted">{at(p.by.handle)} · {ago(p.created)}{p.place ? ` · ${p.place}` : ''} · {audienceText(p.audience)}</small></button>
    <h2 className="sec">{p.look.title}</h2>
    {p.status !== 'ok' && <p className="warn small">{statusText[p.status]}</p>}
    <div className="grid">{p.look.pieces.map((g, i) => <div key={i} className="tile"><Pic g={pg(g)} /><div className="cap">{g.name}</div></div>)}</div>
    {p.caption && <p>{p.caption}</p>}
    <div className="row" style={{ gap: 8, alignItems: 'center' }}>
      <button className="btn ghost" aria-pressed={p.liked} onClick={() => { setP({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) }); c.social.like(p.id, !p.liked).catch(load); }}><Icon n="heart" /> {p.liked ? 'پسندیدی' : 'پسند'} · {fa(p.likes)}</button>
      {p.mine ? <button className="btn danger" onClick={() => confirm('این پست حذف شود؟') && act(() => c.social.remove(p.id), () => go({ k: 'feed' }))}>حذف پست</button> : <>
        <button className="btn ghost" onClick={() => act(() => c.social.report('post', p.id, 'نامناسب'), () => alert('گزارش ثبت شد؛ بررسی می‌شود.'))}>گزارش</button>
        <button className="btn danger" onClick={() => confirm('مسدود شود؟') && act(() => c.social.block(p.by.handle, true), () => go({ k: 'feed' }))}>مسدود کردن {at(p.by.handle)}</button></>}
    </div>
    {!p.mine && <div className="lookcard" style={{ marginTop: 10 }}>
      <b>با کمد خودم بسازم</b>
      {!mine ? <div><button className="pill small" style={{ marginTop: 6 }} onClick={() => setMine(restyle(p.look, s.wardrobe))}>بازسازی این لوک</button></div> : <>
        {mine.matches.map((m, i) => <div key={i} className="row" style={{ gap: 8, alignItems: 'center', marginTop: 6 }}>
          <div style={{ width: 44 }}><Pic g={m.best ?? { category: m.piece.category, color: m.piece.color }} /></div>
          <span className={'small' + (m.best ? '' : ' muted')}>{m.best ? `${m.best.name}${m.quality === 'close' ? ' · رنگ نزدیک' : ''}` : noMatchText(m)}</span></div>)}
        {mine.missing.length > 0 && <p className="muted small">برای کامل شدن کم دارد: {mine.missing.join('، ')}</p>}
        {mine.ids.length ? <div className="row" style={{ gap: 8, marginTop: 6 }}>
          <button className="pill small" disabled={!!saved} onClick={() => { const l: Look = { id: uid(), ids: mine.ids, title: `به سبک ${at(p.by.handle)}`, reason: 'بازسازی با کمد خودم', occasion: (p.look.occasion || 'daily') as Look['occasion'], source: 'manual', createdAt: '' }; up((x) => saveLook(x, l), 'در لوک‌بوک ذخیره شد'); setSaved(l); }}>{saved ? 'در لوک‌بوک ذخیره شد' : 'ذخیره در لوک‌بوک'}</button>
          {saved && <button className="pill small outline" onClick={() => setSharing(true)}>هم‌رسانی بازسازی</button>}
        </div> : <p className="muted small">هیچ تکه‌ی مشابهی در کمدت نیست.</p>}
      </>}
    </div>}
    <h2 className="sec">نظرها · {fa(p.commentList?.length ?? 0)}</h2>
    {(p.commentList ?? []).map((m) => <div key={m.id} className="lookcard" style={{ marginTop: 6 }}>
      <div className="row"><b className="small grow">{m.by.name || at(m.by.handle)} <small className="muted">· {ago(m.created)}</small></b>
        {m.canDelete && <button className="btn ghost" onClick={() => act(() => c.social.deleteComment(m.id))}>حذف</button>}
        {!m.mine && <button className="btn ghost" onClick={() => act(() => c.social.report('comment', m.id, 'نامناسب'), () => alert('گزارش ثبت شد'))}>گزارش</button>}</div>
      <div>{m.text}</div></div>)}
    <div className="row" style={{ gap: 8, marginTop: 10 }}>
      <input className="input grow" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="نظرت را بنویس" onKeyDown={(e) => e.key === 'Enter' && text.trim() && act(() => c.social.comment(p.id, text), () => { setText(''); load(); })} />
      <button className="pill small" disabled={!text.trim()} onClick={() => act(() => c.social.comment(p.id, text), () => { setText(''); load(); })}>فرستادن</button>
    </div>
    {sharing && saved && <ShareSheet api="" client={c} look={saved} s={s} restyleOf={p.id} close={() => setSharing(false)} done={(x) => { setSharing(false); go({ k: 'post', id: x.id }); }} />}
  </>);
}

function Mod({ c }: { c: C }) {
  const [list, setList] = useState<(Post & { reports: string[] })[]>([]), [err, setErr] = useState('');
  const load = useCallback(() => c.social.queue().then((r) => setList(r.posts)).catch((e) => setErr(e.message)), [c]);
  useEffect(() => { load(); }, [load]);
  if (err) return <p className="warn">{err}</p>;
  return list.length ? <>{list.map((p) => <div key={p.id} className="lookcard" style={{ marginTop: 10 }}>
    <b>{p.look.title} · {at(p.by.handle)}</b>
    <div className="muted small">{p.status === 'pending' ? 'بررسی خودکار انجام نشد (سرویس خاموش بود)' : p.reports.length ? `${fa(p.reports.length)} گزارش` : 'بررسی خودکار علامت زد'}</div>
    <div className="row" style={{ gap: 6, marginTop: 6 }}>{p.look.pieces.map((g, i) => <div key={i} style={{ width: 80 }}><Pic g={pg(g)} /></div>)}</div>
    {p.caption && <p className="small">{p.caption}</p>}
    <div className="row" style={{ gap: 8 }}><button className="pill small" onClick={() => c.social.verdict(p.id, 'ok').then(load)}>مشکلی ندارد</button><button className="pill small outline" onClick={() => c.social.verdict(p.id, 'hidden').then(load)}>پنهان کن</button></div>
  </div>)}</> : <p className="muted">چیزی برای بررسی نیست.</p>;
}

/** Share a saved look. Only its pieces (name, category, colour and optionally their photos) are sent. */
export function ShareSheet({ api, client, look, s, restyleOf, close, done }: { api: string; client?: C; look: Look; s: State; restyleOf?: string; close: () => void; done?: (p: Post) => void }) {
  const c = client ?? (api ? clientFor(api) : null);
  const [caption, setCaption] = useState(''), [place, setPlace] = useState(''), [photos, setPhotos] = useState(true);
  const [audience, setAudience] = useState<'followers' | 'public'>('followers'), [pub, setPub] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [signed, setSigned] = useState<boolean | null>(null);
  useEffect(() => { if (!c) { setSigned(false); return; } c.user().then((u) => { setSigned(!!u); if (u) c.social.me().then((m) => setPub(m.public)).catch(() => {}); }); }, [c]);
  const snap = lookToSnap(look, new Map(s.wardrobe.map((g) => [g.id, g])), photos);
  return (
    <Sheet close={close}>
      <h2 className="sec" style={{ marginTop: 0 }}>هم‌رسانی «{look.title}»</h2>
      {!signed ? <p className="muted">{signed === null ? '…' : 'برای هم‌رسانی از «پروفایل» وارد شو.'}</p> : !snap ? <p className="muted">این لوک تکه‌ی واقعی از کمدت ندارد؛ لباس‌های نمونه هم‌رسانی نمی‌شوند.</p> : <>
        <div className="row" style={{ gap: 6 }}>{snap.pieces.map((g, i) => <div key={i} style={{ width: 70 }}><Pic g={pg(g)} /></div>)}</div>
        <p className="muted small">فقط این تکه‌ها (نام، دسته، رنگ{photos ? ' و عکسشان' : ''}) فرستاده می‌شود. بقیه‌ی کمد، آواتار و عکس‌های پرو هم‌رسانی نمی‌شوند.</p>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} /> با عکس لباس‌ها</label>
        <textarea className="input" style={{ marginTop: 8 }} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="توضیح (اختیاری)" />
        <input className="input" style={{ marginTop: 6 }} maxLength={60} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="کجا؟ مثلاً تهران (اختیاری)" />
        <div className="chips" style={{ marginTop: 8 }}>
          <button className={'chip' + (audience === 'followers' ? ' on' : '')} onClick={() => setAudience('followers')}>دنبال‌کننده‌ها</button>
          {pub && <button className={'chip' + (audience === 'public' ? ' on' : '')} onClick={() => setAudience('public')}>همه (عمومی)</button>}
        </div>
        {!pub && <p className="muted small">پروفایلت خصوصی است، پس فقط دنبال‌کننده‌های تأییدشده می‌بینند. برای «عمومی» و برترین‌های هفته، پروفایل را در «کشف ← جامعه» عمومی کن.</p>}
        <p className="muted small">عکس‌ها اول روی سرور پوشا بررسی خودکار می‌شوند؛ تا آن موقع فقط خودت می‌بینی.</p>
        {err && <p className="warn small">{err}</p>}
        <button className="pill" disabled={busy} onClick={async () => { setBusy(true); setErr(''); try { const p = await c!.social.share(snap, { caption, place, audience, restyleOf }); (done ?? close)(p); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>{busy ? 'در حال هم‌رسانی…' : 'هم‌رسانی'}</button>
      </>}
    </Sheet>
  );
}
