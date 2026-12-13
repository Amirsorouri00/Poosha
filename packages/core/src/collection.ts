// Collections (capsules, seasonal edits): named, ordered groups of saved looks and closet pieces, with a cover.
// Kept on the device. Sharing produces a plain-text summary; no photos leave the device.
import { CATEGORIES, colorLabel, today, type Garment, type Look, type State } from './index.ts';

export type Entry = { kind: 'look' | 'item'; id: string };
export interface Collection { id: string; name: string; note?: string; entries: Entry[]; cover?: Entry; createdAt: string }

export const SUGGESTED = ['کپسول کاری', 'کمد زمستانی', 'سفر', 'مهمانی‌ها', 'آخر هفته'];
const same = (a: Entry, b: Entry) => a.kind === b.kind && a.id === b.id;
const put = (s: State, c: Collection): State => ({ ...s, collections: (s.collections ?? []).map((x) => (x.id === c.id ? c : x)) });
const get = (s: State, id: string) => (s.collections ?? []).find((c) => c.id === id);

export function createCollection(s: State, name: string, id: string): State {
  const n = name.trim() || 'مجموعه‌ی تازه';
  return { ...s, collections: [{ id, name: n.slice(0, 40), entries: [], createdAt: today() }, ...(s.collections ?? [])] };
}
export function renameCollection(s: State, id: string, name: string, note?: string): State {
  const c = get(s, id); return c ? put(s, { ...c, name: name.trim().slice(0, 40) || c.name, note: note?.trim().slice(0, 140) || undefined }) : s;
}
export function deleteCollection(s: State, id: string): State { return { ...s, collections: (s.collections ?? []).filter((c) => c.id !== id) }; }

/** Adds an entry once; the first entry becomes the cover until one is chosen. */
export function addEntry(s: State, id: string, e: Entry): State {
  const c = get(s, id); if (!c || c.entries.some((x) => same(x, e))) return s;
  return put(s, { ...c, entries: [...c.entries, e] });
}
export function toggleEntry(s: State, id: string, e: Entry): State {
  const c = get(s, id); if (!c) return s;
  return c.entries.some((x) => same(x, e)) ? removeEntry(s, id, e) : addEntry(s, id, e);
}
export function removeEntry(s: State, id: string, e: Entry): State {
  const c = get(s, id); if (!c) return s;
  return put(s, { ...c, entries: c.entries.filter((x) => !same(x, e)), cover: c.cover && same(c.cover, e) ? undefined : c.cover });
}
/** Moves an entry by ±1 (reorder without drag, accessible on both platforms). */
export function moveEntry(s: State, id: string, e: Entry, by: -1 | 1): State {
  const c = get(s, id); if (!c) return s;
  const i = c.entries.findIndex((x) => same(x, e)), j = i + by;
  if (i < 0 || j < 0 || j >= c.entries.length) return s;
  const entries = [...c.entries]; [entries[i], entries[j]] = [entries[j], entries[i]];
  return put(s, { ...c, entries });
}
export function setCover(s: State, id: string, e: Entry): State { const c = get(s, id); return c && c.entries.some((x) => same(x, e)) ? put(s, { ...c, cover: e }) : s; }

/** Entries that still exist (deleted looks or garments are skipped, never shown as broken). */
export function resolve(s: State, c: Collection): ({ e: Entry; look: Look } | { e: Entry; item: Garment })[] {
  const out: ({ e: Entry; look: Look } | { e: Entry; item: Garment })[] = [];
  for (const e of c.entries) {
    if (e.kind === 'look') { const look = s.saved.find((l) => l.id === e.id); if (look) out.push({ e, look }); }
    else { const item = s.wardrobe.find((g) => g.id === e.id); if (item) out.push({ e, item }); }
  }
  return out;
}
/** Garment ids for the cover image: the chosen cover, otherwise the first entry that still exists. */
export function coverIds(s: State, c: Collection): string[] {
  const r = resolve(s, c);
  const pick = (c.cover && r.find((x) => same(x.e, c.cover!))) || r[0];
  if (!pick) return [];
  return 'look' in pick ? pick.look.ids : [pick.item.id];
}
/** Unique pieces in a collection, from its looks and items. */
export function piecesIn(s: State, c: Collection): Garment[] {
  const ids = new Set<string>();
  for (const x of resolve(s, c)) ('look' in x ? x.look.ids : [x.item.id]).forEach((i) => ids.add(i));
  return [...ids].map((i) => s.wardrobe.find((g) => g.id === i)).filter((g): g is Garment => !!g);
}
/** Plain-text share: name, note, each look with its pieces, and loose pieces. */
export function shareText(s: State, c: Collection): string {
  const name = (id: string) => { const g = s.wardrobe.find((x) => x.id === id); return g ? `${g.name} (${colorLabel(g.color)})` : ''; };
  const lines = [`«${c.name}» در پوشا`, ...(c.note ? [c.note] : []), ''];
  for (const x of resolve(s, c)) lines.push('look' in x ? `• ${x.look.title}: ${x.look.ids.map(name).filter(Boolean).join('، ')}` : `• ${x.item.name} · ${CATEGORIES[x.item.category]}`);
  return lines.join('\n');
}
