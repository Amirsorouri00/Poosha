// Reminders computed from the user's own data and scheduled on the device (no push server, nothing sent out).
// Price-drop reminders stay off without an authorised feed.
import { fa, today, type State } from './index.ts';
import { packingList } from './trip.ts';

export interface Reminders { daily?: { hour: number; minute: number }; trips?: boolean }
export interface Reminder { id: string; at: string; title: string; body: string; route: string }
/** iOS keeps at most 64 pending local notifications; stay under it. */
export const MAX_PENDING = 60;

const at = (day: string, h: number, m: number) => { const d = new Date(day + 'T00:00:00'); d.setHours(h, m, 0, 0); return d; };
const plus = (day: string, n: number) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return today(d); };
export const timeLabel = (h: number, m: number) => fa(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);

/** Next reminders after `now`, soonest first: daily outfit (naming a planned look when there is one) and the evening before each trip. */
export function planReminders(s: State, r: Reminders, now = new Date(), days = 14): Reminder[] {
  const out: Reminder[] = [];
  const d0 = today(now);
  if (r.daily) for (let i = 0; i < days; i++) {
    const day = plus(d0, i), when = at(day, r.daily.hour, r.daily.minute);
    if (when <= now) continue;
    const planned = s.plan.filter((p) => p.date === day && !p.worn);
    out.push({ id: `daily:${day}`, at: when.toISOString(), title: 'استایل امروز', route: planned.length ? '/plan' : '/',
      body: planned.length ? `برنامه‌ی امروز: ${planned.map((p) => p.title).join('، ')}` : 'پوشا برای امروز چند استایل از کمدت آماده کرده است.' });
  }
  if (r.trips) for (const t of s.trips ?? []) {
    const start = t.stops[0]?.from; if (!start) continue;
    const when = at(plus(start, -1), 20, 0);
    if (when <= now) continue;
    const pack = packingList(s.wardrobe, t), done = pack.filter((p) => t.packed[p.g.id]).length;
    out.push({ id: `trip:${t.id}`, at: when.toISOString(), title: `فردا: ${t.title}`, route: `/trip?id=${t.id}`,
      body: done >= pack.length ? 'چمدان آماده است. سفر خوش!' : `چمدان: ${fa(done)} از ${fa(pack.length)} تکه بسته شده.` });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, MAX_PENDING);
}
