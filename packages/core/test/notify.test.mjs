import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, planLook, today } from '../src/index.ts';
import { MAX_PENDING, planReminders } from '../src/notify.ts';
import { newTrip, upsertTrip } from '../src/trip.ts';

test('reminders: daily at the chosen time naming planned looks, trip eve with packing count, capped, none when off', () => {
  const now = new Date('2026-12-13T10:00:00');
  let s = initialState();
  const ids = s.wardrobe.slice(0, 3).map((g) => g.id);
  s = planLook(s, '2026-12-14', ids, 'جلسه');
  const t = newTrip('شیراز', [{ city: 'شیراز', from: '2026-12-20', to: '2026-12-22' }], () => 't1');
  s = upsertTrip(s, t);
  assert.deepEqual(planReminders(s, {}, now), []);
  const r = planReminders(s, { daily: { hour: 8, minute: 30 }, trips: true }, now);
  assert.equal(r[0].id, 'daily:2026-12-14', 'today 08:30 already passed');
  assert.match(r[0].body, /جلسه/);
  assert.equal(new Date(r[0].at).getHours(), 8);
  const trip = r.find((x) => x.id === 'trip:t1');
  assert.equal(today(new Date(trip.at)), '2026-12-19');
  assert.match(trip.body, /چمدان/);
  assert.ok(planReminders(s, { daily: { hour: 8, minute: 0 } }, now, 200).length <= MAX_PENDING);
});
