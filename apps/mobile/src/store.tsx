import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { migrate, type Garment, type State } from '@poosha/core';
import { createClient, emptyMeta, type SyncMeta, type User } from '@poosha/api-client';

const KEY = 'poosha.v2', META = 'poosha.sync';
// Dev: talk to the API on the machine running Metro. Override with EXPO_PUBLIC_POOSHA_API.
const host = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_URL = process.env.EXPO_PUBLIC_POOSHA_API ?? (host ? `http://${host}:8000` : 'http://127.0.0.1:8000');
export const client = createClient(API_URL, { get: AsyncStorage.getItem, set: AsyncStorage.setItem, remove: AsyncStorage.removeItem });

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';
interface Store {
  s: State; up: (f: (x: State) => State) => void; byId: (id: string) => Garment | undefined;
  user: User | null; sync: () => Promise<void>; status: SyncStatus; lastSync?: number;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<State | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSync, setLastSync] = useState<number>();
  const meta = useRef<SyncMeta>(emptyMeta());
  const latest = useRef<State | null>(null);
  const busy = useRef(false);
  latest.current = s;

  useEffect(() => {
    (async () => {
      const [v, m] = await Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(META)]);
      meta.current = m ? JSON.parse(m) : emptyMeta();
      setS(migrate(v ? JSON.parse(v) : null));
      setUser(await client.user());
    })();
    return client.onAuth((u) => { setUser(u); if (!u) { meta.current = emptyMeta(); AsyncStorage.removeItem(META); } });
  }, []);
  useEffect(() => { if (s) AsyncStorage.setItem(KEY, JSON.stringify(s)); }, [s]);

  const sync = useCallback(async () => {
    if (busy.current || !latest.current || !(await client.user())) return;
    busy.current = true; setStatus('syncing');
    try {
      const before = latest.current;
      const r = await client.sync(before, meta.current);
      meta.current = r.meta;
      await AsyncStorage.setItem(META, JSON.stringify(r.meta));
      // Keep edits made while the request was in flight; they go out next round.
      setS((cur) => (cur === before ? r.state : cur));
      setStatus('idle'); setLastSync(Date.now());
    } catch (e) {
      setStatus(e instanceof TypeError ? 'offline' : 'error');
    } finally { busy.current = false; }
  }, []);

  // Sync on sign-in, on app foreground, and shortly after each edit.
  useEffect(() => { if (user) sync(); }, [user, sync]);
  useEffect(() => { const sub = AppState.addEventListener('change', (a) => a === 'active' && sync()); return () => sub.remove(); }, [sync]);
  useEffect(() => { if (!user || !s) return; const t = setTimeout(sync, 1500); return () => clearTimeout(t); }, [s, user, sync]);

  if (!s) return null;
  const up = (f: (x: State) => State) => setS((x) => (x ? f(x) : x));
  return <Ctx.Provider value={{ s, up, byId: (id) => s.wardrobe.find((g) => g.id === id), user, sync, status, lastSync }}>{children}</Ctx.Provider>;
}
