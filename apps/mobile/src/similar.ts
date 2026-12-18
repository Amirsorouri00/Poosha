// Similar items (A4): each photo becomes 256 numbers once, kept on this phone; similar photos give a high dot product.
// Vectors from different trained models are not comparable, so the cache keeps one model's vectors (its "space").
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { agentOutcome, runAgent } from './agents';
import { photoData } from './intake';

type Cache = { space: string; v: Record<string, number[]> };
const KEY = 'poosha.a4vectors';
let cache: Cache | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve(); // one photo at a time: the phone model runs one call at once

const load = async () => (cache ??= JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') ?? { space: '', v: {} });
const save = () => {
  clearTimeout(timer);
  timer = setTimeout(() => void AsyncStorage.setItem(KEY, JSON.stringify(cache)), 800);
};

/** iOS's image tools cannot open a web address: download it to the cache first (closet photos and shop images). */
async function local(src: string) {
  if (Platform.OS === 'web' || !/^https?:/i.test(src)) return src;
  const ext = /\.(png|webp|jpe?g)(\?|$)/i.exec(src)?.[1]?.toLowerCase().replace('jpeg', 'jpg') ?? 'jpg';
  const f = await File.downloadFileAsync(src, new File(Paths.cache, `a4-${Date.now()}.${ext}`), { idempotent: true });
  return f.uri;
}

/** Cache key of a closet photo: a new photo for the same item gets new vectors. */
export const photoKey = (id: string, image: string) => `g:${id}:${image.length}:${image.slice(-16)}`;

export type Vec = { vec: number[]; space: string; callId?: string };

/** The photo's vector, from the cache or by running A4 (phone, else laptop). null when A4 is unavailable. */
export function vectorOf(key: string, src: string): Promise<Vec | null> {
  const job = chain.then(async () => {
    const c = await load();
    if (c.v[key]) return { vec: c.v[key], space: c.space };
    try {
      let image = src;
      if (!src.startsWith('data:')) {
        const file = await local(src);
        image = await photoData(file, 320);
        if (file !== src) new File(file).delete();
      }
      const r = await runAgent<{ vector: number[]; space: string }>('a4-embedder', { image });
      if (r.ranOn === 'rules' || !r.output?.vector?.length) return null;
      if (r.output.space !== c.space) {
        c.space = r.output.space; // a newer model: older vectors no longer compare
        c.v = {};
      }
      c.v[key] = r.output.vector.map((x) => Math.round(x * 1000) / 1000);
      save();
      return { vec: c.v[key], space: c.space, callId: r.callId };
    } catch (e) {
      console.warn('A4: photo not compared', String(e).slice(0, 120));
      return null;
    }
  });
  chain = job.catch(() => null);
  return job;
}

const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

export type Candidate<T> = { key: string; image: string; item: T };
export type Match<T> = { item: T; sim: number };

/**
 * Ranks candidates by similarity to the target photo, filling in as vectors arrive. `state`: 'off' when A4 cannot run
 * (laptop away and no phone model), 'working' while photos are read, 'done'.
 */
export function useSimilar<T>(target: { key: string; image?: string } | null, candidates: Candidate<T>[], min = 0.5) {
  const [res, setRes] = useState<{ state: 'off' | 'working' | 'done'; matches: Match<T>[]; callId?: string }>({
    state: 'working',
    matches: [],
  });
  const sig = target?.key + '|' + candidates.map((c) => c.key).join(',');
  useEffect(() => {
    let alive = true;
    if (!target?.image) {
      setRes({ state: 'off', matches: [] });
      return;
    }
    setRes({ state: 'working', matches: [] });
    (async () => {
      const q = await vectorOf(target.key, target.image!);
      if (!alive) return;
      if (!q) return setRes({ state: 'off', matches: [] });
      const found: Match<T>[] = [];
      let failed = 0;
      for (const [n, c] of candidates.entries()) {
        const v = await vectorOf(c.key, c.image);
        if (!alive) return;
        if (!v) failed++;
        if (v && v.space === q.space) {
          const sim = dot(q.vec, v.vec);
          if (sim >= min) found.push({ item: c.item, sim });
        }
        const last = n === candidates.length - 1;
        // every photo failed to load (e.g. a shop's images blocked): say it could not compare, not "nothing similar"
        if (n % 4 === 3 || last)
          setRes({ state: last ? (failed === candidates.length ? 'off' : 'done') : 'working', matches: [...found].sort((a, b) => b.sim - a.sim), callId: q.callId });
      }
      if (!candidates.length) setRes({ state: 'done', matches: [], callId: q.callId });
    })();
    return () => {
      alive = false;
    };
  }, [sig]);
  return res;
}

/** Logs that the user acted on a suggestion: which kind and how similar, never the photos. */
export const similarPicked = (callId: string | undefined, kind: 'closet' | 'shop', sim: number) =>
  callId ? void agentOutcome(callId, 'a4-embedder', 'kept', { kind }, { sim: Math.round(sim * 100) / 100 }) : undefined;
