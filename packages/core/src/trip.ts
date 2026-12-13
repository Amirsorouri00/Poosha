// Trips: several cities with dates, one or more events per day, an outfit per event from the user's own closet
// (weather-aware when a forecast is known), a packing list that reuses pieces, and per-event swaps.
import {
  OCCASIONS, lookKey, seasonFor, styleRules, today,
  type Garment, type Occasion, type State, type Taste, type WeatherNow,
} from './index.ts';

export interface TripStop { city: string; from: string; to: string } // inclusive YYYY-MM-DD
export interface TripEvent { id: string; date: string; city: string; occasion: Occasion; title: string }
export interface Trip {
  id: string; title: string; stops: TripStop[]; events: TripEvent[];
  looks: Record<string, string[]>; // eventId → garment ids
  packed: Record<string, boolean>; // garmentId → packed
  createdAt: string;
}

const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return today(x); };
export const tripDays = (t: Pick<Trip, 'stops'>) => t.stops.flatMap((s) => { const out: { date: string; city: string }[] = []; for (let d = s.from; d <= s.to; d = addDays(d, 1)) out.push({ date: d, city: s.city }); return out; });

/** One event per day: «سفر» on travel days (first day and each city change), «روزمره» otherwise. */
export function defaultEvents(stops: TripStop[], id: () => string): TripEvent[] {
  const days = tripDays({ stops });
  return days.map((d, i) => {
    const travel = i === 0 || d.city !== days[i - 1].city || i === days.length - 1;
    const occasion: Occasion = travel ? 'travel' : 'daily';
    return { id: id(), date: d.date, city: d.city, occasion, title: travel ? `سفر · ${d.city}` : `${OCCASIONS.daily.label} · ${d.city}` };
  });
}

export function newTrip(title: string, stops: TripStop[], id: () => string): Trip {
  const s = [...stops].sort((a, b) => a.from.localeCompare(b.from));
  return { id: id(), title: title.trim() || s.map((x) => x.city).join('، '), stops: s, events: defaultEvents(s, id), looks: {}, packed: {}, createdAt: today() };
}

export const tripErrors = (stops: TripStop[]): string[] => {
  const e: string[] = [];
  if (!stops.length) e.push('دست‌کم یک شهر لازم است.');
  for (const s of stops) if (!s.city.trim() || !s.from || !s.to || s.to < s.from) e.push(`تاریخ‌های ${s.city || 'یک شهر'} درست نیست.`);
  const sorted = [...stops].sort((a, b) => a.from.localeCompare(b.from));
  for (let i = 1; i < sorted.length; i++) if (sorted[i].from <= sorted[i - 1].to) e.push(`${sorted[i - 1].city} و ${sorted[i].city} هم‌پوشانی دارند.`);
  if (tripDays({ stops }).length > 31) e.push('سفر بیشتر از ۳۱ روز است.');
  return e;
};

export type Forecast = Record<string, Record<string, WeatherNow>>; // city → date → weather

export interface PlanOut { trip: Trip; missing: { eventId: string; reason: string }[] }
/**
 * Picks an outfit per event. Pieces already chosen for the trip get a boost, so the suitcase stays small;
 * locked looks (user swaps) are kept. Honest no-match per event when the closet cannot dress it.
 */
export function planTrip(wardrobe: Garment[], trip: Trip, forecast: Forecast = {}, taste?: Taste, keep: string[] = []): PlanOut {
  const looks: Record<string, string[]> = {};
  const missing: PlanOut['missing'] = [];
  const used = new Map<string, number>();
  for (const id of keep) for (const g of trip.looks[id] ?? []) used.set(g, (used.get(g) ?? 0) + 1);
  for (const e of [...trip.events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (keep.includes(e.id) && trip.looks[e.id]) { looks[e.id] = trip.looks[e.id]; continue; }
    const weather = forecast[e.city]?.[e.date];
    const boost: Taste = { items: { ...(taste?.items ?? {}) }, pairs: taste?.pairs ?? {}, hidden: taste?.hidden ?? [] };
    for (const [g, n] of used) boost.items[g] = (boost.items[g] ?? 0) + Math.min(2.5, 1 + 0.5 * n); // reuse packed pieces
    const res = styleRules(wardrobe, { occasion: e.occasion, locked: [], excluded: [] }, 5, seasonFor(weather, new Date(e.date + 'T12:00:00')), { weather, taste: boost });
    if (!res.ok) { missing.push({ eventId: e.id, reason: res.reason }); continue; }
    // Vary the outfits: never the same as the previous event, and each exact outfit at most twice when others exist.
    const prev = Object.values(looks).at(-1);
    const times = (ids: string[]) => Object.values(looks).filter((l) => lookKey(l) === lookKey(ids)).length;
    const fresh = (l: { ids: string[] }) => (!prev || lookKey(l.ids) !== lookKey(prev));
    const pick = res.looks.find((l) => fresh(l) && times(l.ids) < 1) ?? res.looks.find((l) => fresh(l) && times(l.ids) < 2) ?? res.looks.find(fresh) ?? res.looks[0];
    looks[e.id] = pick.ids;
    for (const g of pick.ids) used.set(g, (used.get(g) ?? 0) + 1);
  }
  return { trip: { ...trip, looks }, missing };
}

/** Another outfit for one event, different from its current one; the rest of the trip is kept. */
export function swapEvent(wardrobe: Garment[], trip: Trip, eventId: string, forecast: Forecast = {}, taste?: Taste): Trip {
  const cur = trip.looks[eventId];
  const t2: Taste = { items: { ...(taste?.items ?? {}) }, pairs: taste?.pairs ?? {}, hidden: [...(taste?.hidden ?? []), ...(cur ? [lookKey(cur)] : [])] };
  const keep = trip.events.map((e) => e.id).filter((id) => id !== eventId);
  const out = planTrip(wardrobe, { ...trip, looks: { ...trip.looks, [eventId]: [] } }, forecast, t2, keep);
  return out.trip.looks[eventId] ? out.trip : trip;
}

export interface PackItem { g: Garment; uses: number }
/** Unique pieces to pack, grouped by category order, with how many events use each. */
export function packingList(wardrobe: Garment[], trip: Trip): PackItem[] {
  const uses = new Map<string, number>();
  for (const ids of Object.values(trip.looks)) for (const id of ids) uses.set(id, (uses.get(id) ?? 0) + 1);
  const order = ['layer', 'top', 'dress', 'bottom', 'shoes', 'bag', 'accessory'];
  return [...uses.entries()].map(([id, n]) => ({ g: wardrobe.find((x) => x.id === id)!, uses: n })).filter((x) => x.g)
    .sort((a, b) => order.indexOf(a.g.category) - order.indexOf(b.g.category) || b.uses - a.uses);
}

export function upsertTrip(s: State, t: Trip): State { return { ...s, trips: [t, ...(s.trips ?? []).filter((x) => x.id !== t.id)] }; }
export function removeTrip(s: State, id: string): State { return { ...s, trips: (s.trips ?? []).filter((x) => x.id !== id) }; }
