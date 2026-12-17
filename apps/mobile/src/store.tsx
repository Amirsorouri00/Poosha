import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Text } from './type';
import { initialState, clearSamples, migrate, type Garment, type State } from '@poosha/core';
import { createClient, emptyMeta, type User } from '@poosha/api-client';

const KEY = 'poosha.v2',
  META = 'poosha.sync';
// Dev: talk to the API on the machine running Metro. Override with EXPO_PUBLIC_POOSHA_API.
const host = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_URL = process.env.EXPO_PUBLIC_POOSHA_API ?? (host ? `http://${host}:8000` : 'http://127.0.0.1:8000');
export const client = createClient(API_URL, {
  get: AsyncStorage.getItem,
  set: AsyncStorage.setItem,
  remove: AsyncStorage.removeItem,
});

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';
interface Store {
  s: State;
  up: (f: (x: State) => State) => void;
  byId: (id: string) => Garment | undefined;
  user: User | null;
  sync: () => Promise<void>;
  status: SyncStatus;
  lastSync?: number;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

// Keep large Android photo batches below the per-row CursorWindow limit.
// Commit a generation only once all its chunks are durable.
async function read(key: string) {
  const v = await AsyncStorage.getItem(key);
  if (!v?.startsWith('parts:')) return v;
  const [, generation, count] = v.split(':');
  const chunks = await AsyncStorage.multiGet(
    Array.from({ length: Number(count) }, (_, i) => key + ':' + generation + ':' + i),
  );
  if (chunks.some(([, part]) => part === null)) throw Error('Missing storage chunk');
  return chunks.map(([, part]) => part).join('');
}
let writing = Promise.resolve();
async function write(key: string, value: string) {
  if (Platform.OS !== 'android') return AsyncStorage.setItem(key, value);
  const old = await AsyncStorage.getItem(key);
  const gen = Date.now().toString(36);
  if (value.length > 400000) {
    const count = Math.ceil(value.length / 400000);
    await AsyncStorage.multiSet(
      Array.from(
        { length: count },
        (_, i) => [key + ':' + gen + ':' + i, value.slice(i * 400000, (i + 1) * 400000)] as [string, string],
      ),
    );
    await AsyncStorage.setItem(key, 'parts:' + gen + ':' + count);
  } else await AsyncStorage.setItem(key, value);
  if (old?.startsWith('parts:')) {
    const [, generation, count] = old.split(':');
    await AsyncStorage.multiRemove(Array.from({ length: Number(count) }, (_, i) => key + ':' + generation + ':' + i));
  }
}
export async function guestWardrobe(): Promise<State | null> {
  await writing;
  const value = await read(KEY + ':guest');
  return value ? clearSamples(migrate(JSON.parse(value))) : null;
}
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>();
  useEffect(() => {
    client.user().then(setUser);
    return client.onAuth(setUser);
  }, []);
  if (user === undefined) return null;
  return (
    <Account key={user?.id ?? 'guest'} user={user}>
      {children}
    </Account>
  );
}

function Account({ children, user }: { children: React.ReactNode; user: User | null }) {
  const scope = user?.id ?? 'guest',
    key = KEY + ':' + scope,
    metaKey = META + ':' + scope;
  const [s, setS] = useState<State | null>(null),
    [error, setError] = useState('');
  const [status, setStatus] = useState<SyncStatus>('idle'),
    [lastSync, setLastSync] = useState<number>();
  const latest = useRef<State | null>(null),
    meta = useRef(emptyMeta()),
    busy = useRef(false),
    alive = useRef(true);
  latest.current = s;
  useEffect(() => {
    alive.current = true;
    let active = true;
    (async () => {
      await writing;
      // Assign old unscoped data once, to the session present at upgrade.
      const owner = await AsyncStorage.getItem('poosha.legacyOwner');
      if (!owner) {
        for (const k of ['poosha.avatar', 'poosha.renders']) {
          const data = await AsyncStorage.getItem(k);
          if (data) await AsyncStorage.setItem(k + ':' + scope, data);
        }
        await AsyncStorage.setItem('poosha.legacyOwner', scope);
      }
      const legacy = !owner || owner === scope;
      const v = (await read(key)) ?? (legacy ? await read(KEY) : null);
      const m = (await read(metaKey)) ?? (legacy && user ? await read(META) : null);
      const raw = v ? JSON.parse(v) : initialState(false);
      if (raw.version !== 2 || !Array.isArray(raw.wardrobe)) throw Error('Unknown wardrobe');
      const migrated = migrate(raw);
      const state = clearSamples({
        ...migrated,
        wardrobe: migrated.wardrobe.map((g) => (g.sample && g.image ? { ...g, sample: false } : g)),
      });
      state.wishlist = state.wishlist?.filter((w) => !w.sample);
      if (!active) return;
      meta.current = m ? JSON.parse(m) : emptyMeta();
      // An empty new device should pull the existing profile before pushing defaults.
      if (!m && user && !v) meta.current.shadow['profile:me'] = JSON.stringify(state.profile);
      setS(state);
    })().catch(() => setError('کمد باز نشد. داده‌های قبلی دست‌نخورده‌اند. فضای دستگاه را بررسی کن.'));
    return () => {
      active = false;
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!s) return;
    writing = writing
      .then(() => write(key, JSON.stringify(s)))
      .then(() => setError(''))
      .catch(() => setError('ذخیره نشد. فضای دستگاه را بررسی کن و برنامه را نبند.'));
  }, [s]);
  const sync = useCallback(async () => {
    if (!user || !alive.current || busy.current || !latest.current) return;
    busy.current = true;
    setStatus('syncing');
    const before = latest.current;
    try {
      if ((await client.user())?.id !== scope) return;
      const r = await client.sync(before, meta.current);
      if (!alive.current) return;
      if (latest.current !== before) {
        setTimeout(sync, 250);
        return;
      }
      // Never persist an advanced cursor ahead of the wardrobe it describes.
      const persist = writing.then(async () => {
        if (r.pulled) await write(key, JSON.stringify(r.state));
        await write(metaKey, JSON.stringify(r.meta));
      });
      writing = persist.catch(() => setError('ذخیره همگام‌سازی ناموفق بود.'));
      meta.current = r.meta;
      if (r.pulled) setS(r.state);
      await persist;
      setStatus('idle');
      setLastSync(Date.now());
    } catch (e) {
      setStatus(e instanceof TypeError ? 'offline' : 'error');
    } finally {
      busy.current = false;
    }
  }, [scope]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (a) => a === 'active' && sync());
    return () => sub.remove();
  }, [sync]);
  useEffect(() => {
    if (!s || !user) return;
    const t = setTimeout(sync, 1100);
    return () => clearTimeout(t);
  }, [s, sync]);
  const warning = error ? (
    <View style={{ padding: 20, paddingTop: 50, backgroundColor: '#ffe3dd' }}>
      <Text>{error}</Text>
    </View>
  ) : null;
  if (!s) return warning;
  const up = (f: (x: State) => State) => setS((x) => (x ? f(x) : x));
  return (
    <Ctx.Provider value={{ s, up, byId: (id) => s.wardrobe.find((g) => g.id === id), user, sync, status, lastSync }}>
      {warning}
      {children}
    </Ctx.Provider>
  );
}
