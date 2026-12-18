// B3 outfit harmony: scores how well a look's pieces go together (category and colour), on the phone when the model is
// there, else on the laptop. Looks keep the rules' order when no score is available (no laptop, Expo Go, web offline).
import { useEffect, useMemo, useState } from 'react';
import { lookKey, type Garment, type Look } from '@poosha/core';
import { agentOutcome, runAgent } from './agents';

type Score = { score: number; callId: string; ranOn: string };
const cache = new Map<string, Score | null>(); // null: tried and failed, do not ask again this session

export function useHarmony(looks: Look[], byId: (id: string) => Garment | undefined) {
  const [, bump] = useState(0);
  const keys = looks.map((l) => lookKey(l.ids)).join('|');
  useEffect(() => {
    let live = true;
    (async () => {
      for (const l of looks) {
        const k = lookKey(l.ids);
        if (cache.has(k)) continue;
        const pieces = l.ids.map(byId).filter((g): g is Garment => !!g).map((g) => ({ category: g.category, color: g.color }));
        if (pieces.length < 2) { cache.set(k, null); continue; }
        try {
          const r = await runAgent<{ score: number }>('b3-compat', { pieces });
          cache.set(k, { score: r.output.score, callId: r.callId, ranOn: r.ranOn });
        } catch {
          cache.set(k, null);
        }
        if (live) bump((n) => n + 1);
      }
    })();
    return () => { live = false; };
  }, [keys]);
  const scored = looks.map((l, i) => ({ l, i, s: cache.get(lookKey(l.ids)) ?? null }));
  const all = scored.every((x) => x.s);
  // Blend the rules' order (taste, weather, rotation) with harmony; only once every look has a score, so cards do not jump.
  const sorted = useMemo(
    () => (all ? [...scored].sort((a, b) => a.i / looks.length - a.s!.score - (b.i / looks.length - b.s!.score)).map((x) => x.l) : looks),
    [keys, all],
  );
  return {
    looks: sorted,
    score: (l: Look) => cache.get(lookKey(l.ids)) ?? undefined,
    /** What the user did with a look: saved it (kept) or disliked it (deleted). Feeds the B3 quality log. */
    judged: (l: Look, outcome: 'kept' | 'deleted') => {
      const s = cache.get(lookKey(l.ids));
      if (s) void agentOutcome(s.callId, 'b3-compat', outcome);
    },
  };
}
