'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { State } from '@poosha/core';
import { createClient, emptyMeta, type SyncMeta, type User } from '@poosha/api-client';

const kv = {
  get: async (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: async (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
  remove: async (k: string) => { try { localStorage.removeItem(k); } catch {} },
};
const clients = new Map<string, ReturnType<typeof createClient>>();
export type Client = ReturnType<typeof createClient>;
export const clientFor = (base: string): Client => {
  if (!clients.has(base)) clients.set(base, createClient(base, kv));
  return clients.get(base)!;
};

const META = 'poosha.sync';
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

/** Signs-in state plus background sync of the local closet with the Poosha API. */
export function useAccount(api: string, s: State | null, setS: (f: (x: State | null) => State | null) => void) {
  const client = api ? clientFor(api) : null;
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSync, setLastSync] = useState<number>();
  const latest = useRef(s);
  const busy = useRef(false);
  latest.current = s;

  useEffect(() => {
    if (!client) { setUser(null); return; }
    client.user().then(setUser);
    return client.onAuth((u) => { setUser(u); if (!u) kv.remove(META); });
  }, [client]);

  const sync = useCallback(async () => {
    if (!client || busy.current || !latest.current || !(await client.user())) return;
    busy.current = true; setStatus('syncing');
    try {
      const before = latest.current;
      let meta: SyncMeta = emptyMeta();
      try { meta = JSON.parse((await kv.get(META)) || 'null') ?? emptyMeta(); } catch {}
      const r = await client.sync(before, meta);
      await kv.set(META, JSON.stringify(r.meta));
      setS((cur) => (cur === before ? r.state : cur));
      setStatus('idle'); setLastSync(Date.now());
    } catch (e) { setStatus(e instanceof TypeError ? 'offline' : 'error'); }
    finally { busy.current = false; }
  }, [client, setS]);

  useEffect(() => { if (user) sync(); }, [user, sync]);
  useEffect(() => { if (!user || !s) return; const t = setTimeout(sync, 1500); return () => clearTimeout(t); }, [s, user, sync]);
  useEffect(() => { const f = () => document.visibilityState === 'visible' && sync(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [sync]);
  return { client, user, status, lastSync, sync };
}
