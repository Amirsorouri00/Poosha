// B10 style profile: the closet's photos (A4 vectors, shared with similar items) through B10's small head, plus the
// colours, suggest styles for the profile. The head is a JSON file from the laptop, kept on the phone per version.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { COLORS, type Garment } from '@poosha/core';
import { styleSuggestions, type StyleHead } from '@poosha/core/agents';
import { client } from './store';
import { photoKey, vectorOf } from './similar';

const KEY = 'poosha.b10head';
const valid = (h: StyleHead | null | undefined): h is StyleHead => !!h && Array.isArray(h.W) && Array.isArray(h.labels) && typeof h.space === 'string';

async function head(): Promise<StyleHead | null> {
  let kept = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as { version: string; head: StyleHead } | null;
  if (kept && !valid(kept.head)) kept = null; // an error page kept by an earlier version of this code
  try {
    const card = (await client.agents.list()).agents.find((a) => a.id === 'b10-style-profile');
    if (!card || kept?.version === card.version) return kept?.head ?? null;
    const r = await fetch(client.agents.fileUrl('b10-style-profile', 'head.json', card.version));
    const h = r.ok ? ((await r.json()) as StyleHead) : null;
    if (!valid(h)) return kept?.head ?? null;
    await AsyncStorage.setItem(KEY, JSON.stringify({ version: card.version, head: h }));
    return h;
  } catch {
    return kept?.head ?? null; // laptop away
  }
}

/** Suggested styles with shares, read from up to 24 closet photos; [] until ready or when nothing can be read. */
export function useStyleSuggestions(wardrobe: Garment[], on: boolean) {
  const [out, set] = useState<{ style: string; share: number }[]>([]);
  useEffect(() => {
    if (!on) return;
    let stop = false;
    (async () => {
      const neutral = wardrobe.map((g) => !!COLORS[g.color]?.neutral);
      const h = await head();
      const vecs = [];
      if (h)
        for (const g of wardrobe.filter((x) => x.image).slice(0, 24)) {
          if (stop) return;
          const v = await vectorOf(photoKey(g.id, g.image!), g.image!);
          if (v) vecs.push(v);
        }
      if (!stop) set(h ? styleSuggestions(vecs, neutral, h) : styleSuggestions([], neutral, { labels: [], space: '', W: [], b: [] }));
    })();
    return () => { stop = true; };
  }, [on, wardrobe]);
  return out;
}
