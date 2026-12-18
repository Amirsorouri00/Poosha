// @poosha/api-client — typed client for the Poosha API, shared by web and mobile.
// Handles session tokens (with refresh), media upload, offline-first sync and the AI stylist.
import {
  buildPrompt,
  parseModelLooks,
  seasonFor,
  styleRules,
  type StyleContext,
  type Garment,
  type Look,
  type PlanEntry,
  type Profile,
  type State,
  type StyleRequest,
  type StyleResult,
} from '@poosha/core';
import type { Card, LookSnap, Post, ProfileView } from '@poosha/core/social';
import type { Brand, ShopProduct } from '@poosha/core/shop';

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
}
export interface Session {
  access: string;
  refresh: string;
  expiresIn: number;
  user: User;
}
export interface KV {
  get(k: string): Promise<string | null>;
  set(k: string, v: string): Promise<void>;
  remove(k: string): Promise<void>;
}
export interface AiStatus {
  text: boolean;
  vision: boolean;
  model?: string;
  visionModel?: string;
}
export interface Engine {
  id: string;
  label: string;
  hosted: boolean;
  model?: string;
}
export interface Engines {
  read: Engine[];
  clean: Engine[];
}
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SESSION = 'poosha.session';

export function createClient(baseUrl: string, kv: KV) {
  const base = baseUrl.replace(/\/$/, '');
  let session: Session | null = null;
  let loading: Promise<void> | undefined;
  const listeners = new Set<(u: User | null) => void>();
  const emit = () => listeners.forEach((f) => f(session?.user ?? null));

  async function load() {
    return (loading ??= kv
      .get(SESSION)
      .then((v) => {
        session = JSON.parse(v || 'null');
      })
      .catch(() => {
        session = null;
      }));
  }
  async function setSession(s: Session | null) {
    session = s;
    if (s) await kv.set(SESSION, JSON.stringify(s));
    else await kv.remove(SESSION);
    emit();
  }
  async function raw(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
    await load();
    const headers = new Headers(init.headers);
    if (auth && session) headers.set('Authorization', 'Bearer ' + session.access);
    if (init.body && typeof init.body === 'string') headers.set('Content-Type', 'application/json');
    return fetch(base + path, { ...init, headers });
  }
  async function call<T>(path: string, body?: unknown, init: RequestInit = {}, auth = true): Promise<T> {
    const req = () =>
      raw(
        path,
        {
          method: body === undefined ? (init.method ?? 'GET') : 'POST',
          ...init,
          body: body === undefined ? init.body : JSON.stringify(body),
        },
        auth,
      );
    const owner = session?.user.id;
    let r = await req();
    if (
      r.status === 401 &&
      auth &&
      session &&
      session.user.id === owner &&
      (await refresh()) &&
      session.user.id === owner
    )
      r = await req();
    if (!r.ok) {
      let msg = `HTTP ${r.status}`;
      try {
        const j = await r.json();
        if (typeof j.detail === 'string') msg = j.detail;
      } catch {
        /* not JSON */
      }
      throw new ApiError(r.status, msg);
    }
    return r.json() as Promise<T>;
  }
  let refreshing: Promise<boolean> | undefined;
  function refresh() {
    return (refreshing ??= rotate().finally(() => {
      refreshing = undefined;
    }));
  }
  async function rotate(): Promise<boolean> {
    const original = session;
    if (!session) return false;
    const r = await fetch(base + '/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh: session.refresh }),
    });
    if (session !== original) return false;
    if (!r.ok) {
      await setSession(null);
      return false;
    }
    await setSession(await r.json());
    return true;
  }

  /** Uploads a data: URL (web) or file:// URI (React Native) and returns the hosted URL. */
  async function uploadImage(src: string, check?: () => void): Promise<string> {
    const form = new FormData();
    const type = /^data:(image\/\w+)/.exec(src)?.[1] ?? 'image/jpeg';
    if (src.startsWith('data:')) form.append('file', await (await fetch(src)).blob(), 'photo.' + type.split('/')[1]);
    else form.append('file', { uri: src, name: 'photo.jpg', type } as unknown as Blob);
    check?.();
    return (await call<{ url: string }>('/media', undefined, { method: 'POST', body: form })).url;
  }

  return {
    base,
    async user() {
      await load();
      return session?.user ?? null;
    },
    onAuth(f: (u: User | null) => void) {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    health: () => call<{ ok: boolean; dev: boolean }>('/health', undefined, {}, false),
    auth: {
      requestOtp: (target: string) =>
        call<{ sent: boolean; kind: 'email' | 'phone'; devCode?: string }>('/auth/otp/request', { target }, {}, false),
      async verifyOtp(target: string, code: string) {
        const s = await call<Session & { created: boolean }>('/auth/otp/verify', { target, code }, {}, false);
        await setSession(s);
        return s;
      },
      async google(idToken: string) {
        const s = await call<Session>('/auth/google', { idToken }, {}, false);
        await setSession(s);
        return s;
      },
      async logout() {
        if (session)
          await fetch(base + '/auth/logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh: session.refresh }),
          }).catch(() => {});
        await setSession(null);
      },
      deleteAccount: async () => {
        await call('/account', undefined, { method: 'DELETE' });
        await setSession(null);
      },
    },
    uploadImage,
    /** Product-link import for the web (browsers cannot read shop pages). Signed-in only; the server refuses private addresses. */
    importLink: {
      page: (url: string) => call<{ url: string; html: string }>('/import/page', { url }),
      image: (url: string) => call<{ dataUrl: string }>('/import/image', { url }),
    },
    ai: {
      status: () => call<AiStatus>('/ai/status', undefined, {}, false),
      /** AI looks when the server has a model and the user is signed in; otherwise the labeled local rules stylist. */
      /** onPhone: the B4 stylist on this phone (prompt in, model text out), tried first and with no account needed. */
      async style(wardrobe: Garment[], req: StyleRequest, count = 3, ctx: StyleContext = {}, onPhone?: (p: { system: string; user: string }) => Promise<string | null>): Promise<StyleResult> {
        const rules = styleRules(wardrobe, req, count, seasonFor(ctx.weather), ctx);
        if (!rules.ok) return rules;
        if (onPhone) {
          try {
            const text = await onPhone(buildPrompt(wardrobe, req, count));
            const looks = text ? parseModelLooks(text, wardrobe, req) : [];
            if (looks.length) return { ok: true, source: 'ai', onPhone: true, looks: looks.slice(0, count) };
          } catch {
            /* the server or the rules next */
          }
        }
        if (!session) return rules;
        try {
          const res = await call<{ text: string }>('/ai/style', { prompt: buildPrompt(wardrobe, req, count) });
          const looks = parseModelLooks(res.text, wardrobe, req);
          if (looks.length) return { ok: true, source: 'ai', looks: looks.slice(0, count) };
        } catch {
          /* fall back */
        }
        return rules;
      },
      /** Only call after the user consented to sending this photo to their Poosha server. */
      tag: (image: string) => call<Partial<Garment>>('/ai/tag', { image }),
      /** Engines the server has keys for. Keys never reach the client. */
      engines: () => call<Engines>('/ai/engines', undefined, {}, false),
      /** consent must reflect the user's explicit yes for hosted engines; the server refuses without it. */
      read: (image: string, engine: string, consent: boolean) =>
        call<Partial<Garment> & { engine: string; model: string }>('/ai/read', { image, engine, consent }),
      tryon: (person: string, garments: { image: string; kind: string }[], steps = 30) =>
        call<{ image: string; ms: number; steps: number; device: string }>('/tryon', { person, garments, steps }),
      tryonHealth: () => call<{ ready: boolean; device?: string; licence?: string }>('/tryon/health'),
      pieces: (image: string, engine: string, consent: boolean) =>
        call<{ pieces: { category: string; color: string }[]; engine: string; model: string }>('/ai/pieces', {
          image,
          engine,
          consent,
        }),
      clean: (image: string, engine: string, consent: boolean) =>
        call<{ image: string; engine: string; cutout: boolean }>('/ai/clean', { image, engine, consent }),
      /** Completes parts of a cut-out hidden by other clothes, on the laptop. filled=false when nothing was missing. */
      fill: (image: string, category: string) =>
        call<{ image: string; filled: boolean; engine: string; share: number }>('/ai/fill', { image, category }),
    },
    async sync(state: State, meta: SyncMeta) {
      await load();
      const owner = session?.user.id;
      const check = () => {
        if (!owner || session?.user.id !== owner) throw new Error('Account changed');
      };
      return syncState(state, meta, {
        call: (path, body) => {
          check();
          return call(path, body);
        },
        upload: (src) => {
          check();
          return uploadImage(src, check);
        },
      });
    },
    /** Expert agents served on the laptop (docs/agent-experts-plan.md) and their quality log. */
    agents: {
      list: () =>
        call<{ agents: { id: string; version: string; trained?: string; licence: string; served: boolean; test?: Record<string, unknown>; phone_pte_mb?: number }[] }>('/agents', undefined, {}, false),
      /** URL of a phone model file (phone.pte, labels.json, tokenizer.json), for the on-device downloader. */
      // The version is a path segment, not ?v=: react-native-executorch caches by URL without its query, so a new version
      // behind ?v= reused the old file.
      fileUrl: (id: string, name: string, version: string) => `${base}/agents/${id}/files/${encodeURIComponent(version)}/${name}`,
      run: <T = unknown>(id: string, input: Record<string, unknown>, locale = 'fa') =>
        call<{ output: T; confidence: number; ms: number; ranOn: 'laptop'; model: string }>('/agents/' + id, { input, locale }, {}, false),
      log: (events: unknown[]) => call<{ ok: boolean; n: number }>('/agents/log', { events }, {}, false),
    },
    /** Shops and brands collected where robots.txt allows; prices as listed on the collection date. */
    shops: {
      list: () =>
        call<{ shops: { id: string; label: string; collectedAt: string; source: string; count: number }[] }>(
          '/shops',
          undefined,
          {},
          false,
        ),
      brands: (shop?: string) =>
        call<{ brands: (Brand & { categories: Record<string, number> })[] }>(
          '/shops/brands' + (shop ? '?shop=' + shop : ''),
          undefined,
          {},
          false,
        ),
      products: (
        f: {
          shop?: string;
          brand?: string;
          category?: string;
          style?: string;
          q?: string;
          limit?: number;
          offset?: number;
        } = {},
      ) =>
        call<{ total: number; products: ShopProduct[] }>(
          '/shops/products?' +
            new URLSearchParams(
              Object.entries(f)
                .filter(([, v]) => v !== undefined && v !== '')
                .map(([k, v]) => [k, String(v)]),
            ),
          undefined,
          {},
          false,
        ),
    },
    /** Community. Nothing is shared until the user posts a look; profiles start private. */
    social: {
      me: () => call<Card & { bio: string; requests: number; moderator: boolean }>('/social/me'),
      updateMe: (p: Partial<Card & { bio: string }>) => call<Card & { bio: string }>('/social/me', p, { method: 'PUT' }),
      search: (q: string) => call<{ people: Card[] }>('/social/search?q=' + encodeURIComponent(q)),
      profile: (handle: string) => call<ProfileView>('/social/u/' + encodeURIComponent(handle)),
      follow: (handle: string) =>
        call<{ follow: string }>('/social/follow/' + encodeURIComponent(handle), undefined, { method: 'POST' }),
      unfollow: (handle: string) =>
        call<{ follow: string }>('/social/follow/' + encodeURIComponent(handle), undefined, { method: 'DELETE' }),
      removeFollower: (handle: string) =>
        call('/social/followers/' + encodeURIComponent(handle), undefined, { method: 'DELETE' }),
      requests: () => call<{ requests: Card[] }>('/social/requests'),
      answer: (handle: string, accept: boolean) =>
        call('/social/requests/' + encodeURIComponent(handle) + (accept ? '/accept' : '/decline'), undefined, {
          method: 'POST',
        }),
      feed: (before?: number) => call<{ posts: Post[] }>('/social/feed' + (before ? '?before=' + before : '')),
      top: () => call<{ posts: Post[] }>('/social/top'),
      post: (id: string) => call<Post>('/social/posts/' + id),
      share: (
        look: LookSnap,
        o: { caption?: string; place?: string; audience?: 'followers' | 'public'; restyleOf?: string },
      ) => call<Post>('/social/posts', { look, ...o }),
      remove: (id: string) => call('/social/posts/' + id, undefined, { method: 'DELETE' }),
      like: (id: string, on: boolean) =>
        call<{ liked: boolean }>('/social/posts/' + id + '/like', undefined, { method: on ? 'POST' : 'DELETE' }),
      comment: (id: string, text: string) => call<Post>('/social/posts/' + id + '/comments', { text }),
      deleteComment: (id: string) => call('/social/comments/' + id, undefined, { method: 'DELETE' }),
      block: (handle: string, on: boolean) =>
        call('/social/block/' + encodeURIComponent(handle), undefined, { method: on ? 'POST' : 'DELETE' }),
      blocks: () => call<{ people: Card[] }>('/social/blocks'),
      report: (target: 'post' | 'comment' | 'user', id: string, reason = '') =>
        call('/social/report', { target, id, reason }),
      queue: () => call<{ posts: (Post & { reports: string[] })[] }>('/social/mod/queue'),
      verdict: (id: string, v: 'ok' | 'hidden') => call('/social/mod/' + id + '/' + v, undefined, { method: 'POST' }),
    },
  };
}

// ---------- offline-first sync ----------
/** photos: garment id → the server copy of its local photo. The device keeps its own copy; only synced records carry the URL. */
export interface SyncMeta {
  cursor: number;
  shadow: Record<string, string>;
  photos?: Record<string, { src: string; url: string }>;
}
export const emptyMeta = (): SyncMeta => ({ cursor: 0, shadow: {} });
type Kind = 'wish' | 'trip' | 'collection' | 'garment' | 'look' | 'plan' | 'profile';
interface Rec {
  kind: Kind;
  id: string;
  data: unknown;
}
interface Change {
  kind: Kind;
  id: string;
  data: unknown;
  deleted: boolean;
  updatedAt: number;
}
const key = (k: string, id: string) => k + ':' + id;

const LOCAL = /^(data:|file:|content:|ph:)/;
const fingerprint = (src: string) => `${src.length}:${src.slice(0, 48)}:${src.slice(-48)}`;
type Photos = NonNullable<SyncMeta['photos']>;
/** The synced form of a garment: its local photo swapped for the uploaded copy (or dropped if not uploaded yet). */
function forServer(g: Garment, photos: Photos): Garment {
  if (!g.image || !LOCAL.test(g.image)) return g;
  const up = photos[g.id];
  return { ...g, image: up && up.src === fingerprint(g.image) ? up.url : undefined };
}
function toRecords(s: State, photos: Photos = {}): Map<string, Rec> {
  const m = new Map<string, Rec>();
  for (const g of s.wardrobe)
    if (!g.sample) m.set(key('garment', g.id), { kind: 'garment', id: g.id, data: forServer(g, photos) });
  for (const l of s.saved) m.set(key('look', l.id), { kind: 'look', id: l.id, data: l });
  for (const p of s.plan) m.set(key('plan', p.id), { kind: 'plan', id: p.id, data: p });
  for (const w of s.wishlist ?? [])
    if (!w.sample) {
      const uploaded = photos['wish:' + w.id];
      const image =
        w.image && LOCAL.test(w.image) ? (uploaded?.src === fingerprint(w.image) ? uploaded.url : undefined) : w.image;
      m.set(key('wish', w.id), { kind: 'wish', id: w.id, data: { ...w, image } });
    }
  for (const t of s.trips ?? []) m.set(key('trip', t.id), { kind: 'trip', id: t.id, data: t });
  for (const c of s.collections ?? []) m.set(key('collection', c.id), { kind: 'collection', id: c.id, data: c });
  m.set(key('profile', 'me'), { kind: 'profile', id: 'me', data: s.profile });
  return m;
}
function merge<T extends { id: string }>(local: T[], incoming: Map<string, T | null>): T[] {
  const kept = local.filter((x) => incoming.get(x.id) !== null).map((x) => incoming.get(x.id) ?? x);
  const fresh = [...incoming.entries()].filter(([id, v]) => v && !local.some((x) => x.id === id)).map(([, v]) => v as T);
  return [...fresh, ...kept];
}

interface Transport {
  call: <T>(path: string, body?: unknown) => Promise<T>;
  upload: (src: string) => Promise<string>;
}

/** Pushes local edits since the last sync, pulls remote ones, and returns the merged state. Last write wins per record. */
export async function syncState(
  state: State,
  meta: SyncMeta,
  t: Transport,
): Promise<{ state: State; meta: SyncMeta; pushed: number; pulled: number }> {
  // 1. Copy new local photos to the server so other devices can see them. This device keeps its own copy.
  let s = state;
  const photos: Photos = { ...(meta.photos ?? {}) };
  const media = [...s.wardrobe, ...(s.wishlist ?? []).map((w) => ({ ...w, id: 'wish:' + w.id }))];
  for (const g of media) {
    if (g.sample || !g.image || !LOCAL.test(g.image)) continue;
    const fp = fingerprint(g.image);
    if (photos[g.id]?.src === fp) continue;
    try {
      photos[g.id] = { src: fp, url: await t.upload(g.image) };
    } catch {
      /* stays local; retried next sync */
    }
  }
  for (const id of Object.keys(photos)) if (!media.some((g) => g.id === id)) delete photos[id];
  // 2. Diff against what the server last confirmed.
  const recs = toRecords(s, photos);
  const now = Date.now();
  const changes: Change[] = [];
  for (const [k, r] of recs) {
    const j = JSON.stringify(r.data);
    if (meta.shadow[k] !== j) changes.push({ ...r, deleted: false, updatedAt: now });
  }
  for (const k of Object.keys(meta.shadow))
    if (!recs.has(k)) {
      const [kind, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
      changes.push({ kind: kind as Kind, id, data: null, deleted: true, updatedAt: now });
    }
  // 3. Exchange.
  const res = await t.call<{ cursor: number; changes: Change[] }>('/sync', { since: meta.cursor, changes });
  const byKind = {
    wish: new Map<string, NonNullable<State['wishlist']>[number] | null>(),
    trip: new Map<string, NonNullable<State['trips']>[number] | null>(),
    collection: new Map<string, NonNullable<State['collections']>[number] | null>(),
    garment: new Map<string, Garment | null>(),
    look: new Map<string, Look | null>(),
    plan: new Map<string, PlanEntry | null>(),
  };
  let profile: Profile | undefined;
  for (const c of res.changes) {
    if (c.kind === 'profile') {
      if (!c.deleted && c.data) profile = c.data as Profile;
      continue;
    }
    const m = byKind[c.kind] as Map<string, unknown> | undefined;
    m?.set(c.id, c.deleted ? null : c.data);
  }
  // A garment coming back with our own uploaded copy, or with no photo yet (upload pending), keeps the local photo on this device.
  for (const [id, g] of byKind.garment) {
    const mine = s.wardrobe.find((x) => x.id === id);
    if (!g || !mine?.image || !LOCAL.test(mine.image)) continue;
    const ours = photos[id] && photos[id].src === fingerprint(mine.image) && g.image === photos[id].url;
    if (ours || !g.image) byKind.garment.set(id, { ...g, image: mine.image });
  }
  for (const [id, w] of byKind.wish) {
    const mine = s.wishlist?.find((x) => x.id === id);
    const uploaded = photos['wish:' + id];
    if (
      w &&
      mine?.image &&
      LOCAL.test(mine.image) &&
      (!w.image || (uploaded?.src === fingerprint(mine.image) && uploaded.url === w.image))
    )
      byKind.wish.set(id, { ...w, image: mine.image });
  }
  s = {
    ...s,
    trips: merge(s.trips ?? [], byKind.trip),
    collections: merge(s.collections ?? [], byKind.collection),
    wishlist: merge(s.wishlist ?? [], byKind.wish),
    wardrobe: merge(s.wardrobe, byKind.garment),
    saved: merge(s.saved, byKind.look),
    plan: merge(s.plan, byKind.plan).sort((a, b) => a.date.localeCompare(b.date)),
    profile: profile ? { ...s.profile, ...profile } : s.profile,
  };
  // 4. New shadow = what both sides now agree on.
  const shadow: Record<string, string> = {};
  for (const [k, r] of toRecords(s, photos)) shadow[k] = JSON.stringify(r.data);
  return { state: s, meta: { cursor: res.cursor, shadow, photos }, pushed: changes.length, pulled: res.changes.length };
}
