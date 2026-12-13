// Persian (Jalali) calendar: month grids, several looks per day and monthly wear stats.
// Conversion uses the standard 33-year-cycle arithmetic (Borkowski), valid for 1178–3177 AP. No Intl needed,
// so it works the same in browsers and on Hermes.
import { lookKey, type Garment, type PlanEntry, type State } from './index.ts';

const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
const div = (a: number, b: number) => Math.trunc(a / b);

function jalCal(jy: number) {
  let gy = jy + 621, leapJ = -14, jp = BREAKS[0], jump = 0;
  for (let i = 1; i < BREAKS.length; i++) {
    const jm = BREAKS[i]; jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(jump % 33, 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div((n % 33) + 3, 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = ((((n + 1) % 33) - 1) % 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}
function g2d(gy: number, gm: number, gd: number) {
  const d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * ((gm + 9) % 12) + 2, 5) + gd - 34840408;
  return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
}
function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(j % 1461, 4) * 5 + 308;
  const gd = div(i % 153, 5) + 1, gm = (div(i, 153) % 12) + 1, gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}
function j2d(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}
export function toJalali(iso: string): { jy: number; jm: number; jd: number } {
  const [gy, gm, gd] = iso.split('-').map(Number);
  const jdn = g2d(gy, gm, gd);
  let jy = gy - 621;
  const r = jalCal(jy), jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: (k % 31) + 1 };
    k -= 186;
  } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
  return { jy, jm: 7 + div(k, 30), jd: (k % 30) + 1 };
}
const iso = (g: { gy: number; gm: number; gd: number }) => `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
export const toGregorian = (jy: number, jm: number, jd: number): string => iso(d2g(j2d(jy, jm, jd)));
export const monthLength = (jy: number, jm: number) => (jm <= 6 ? 31 : jm <= 11 ? 30 : jalCal(jy).leap === 0 ? 30 : 29);
export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']; // Saturday first

/** Weeks of the Jalali month, Saturday first; null pads days outside the month. */
export function monthGrid(jy: number, jm: number): (string | null)[][] {
  const first = toGregorian(jy, jm, 1);
  const lead = (new Date(first + 'T12:00:00').getDay() + 1) % 7; // Sat=0
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= monthLength(jy, jm); d++) cells.push(toGregorian(jy, jm, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const shiftMonth = (jy: number, jm: number, by: number) => { const n = jy * 12 + (jm - 1) + by; return { jy: Math.floor(n / 12), jm: (n % 12) + 1 }; };

export const entriesOn = (s: State, date: string): PlanEntry[] => s.plan.filter((p) => p.date === date);

/** Adds a look to a day (several per day allowed; the same look twice on one day is ignored). */
export function addToDay(s: State, date: string, ids: string[], title: string, id: string): State {
  if (s.plan.some((p) => p.date === date && lookKey(p.ids) === lookKey(ids))) return s;
  return { ...s, plan: [...s.plan, { id, date, ids, title, worn: false }].sort((a, b) => a.date.localeCompare(b.date)) };
}

export interface MonthStats { days: number; outfits: number; most: { g: Garment; n: number }[]; least: Garment[]; unworn: number }
/** Wear in a Jalali month from logged (worn) entries. Least worn = owned before the month ended and not worn in it. */
export function monthStats(s: State, jy: number, jm: number): MonthStats {
  const from = toGregorian(jy, jm, 1), to = toGregorian(jy, jm, monthLength(jy, jm));
  const worn = s.plan.filter((p) => p.worn && p.date >= from && p.date <= to);
  const n = new Map<string, number>();
  for (const p of worn) for (const id of p.ids) n.set(id, (n.get(id) ?? 0) + 1);
  const owned = s.wardrobe.filter((g) => !g.sample && g.createdAt <= to);
  const most = [...n.entries()].map(([id, c]) => ({ g: s.wardrobe.find((x) => x.id === id)!, n: c })).filter((x) => x.g).sort((a, b) => b.n - a.n).slice(0, 3);
  const zero = owned.filter((g) => !n.has(g.id));
  return { days: new Set(worn.map((p) => p.date)).size, outfits: worn.length, most, least: zero.slice(0, 6), unworn: zero.length };
}
