import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, markWorn, upsertGarment } from '../src/index.ts';
import { addToDay, monthGrid, monthLength, monthStats, toGregorian, toJalali } from '../src/calendar.ts';

test('Jalali conversion: known dates, leap Esfand, round trip', () => {
  assert.deepEqual(toJalali('2025-03-21'), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(toJalali('2026-12-13'), { jy: 1405, jm: 9, jd: 22 });
  assert.equal(toGregorian(1403, 12, 30), '2025-03-20'); // 1403 is leap
  assert.equal(monthLength(1403, 12), 30);
  assert.equal(monthLength(1404, 12), 29);
  for (let d = new Date('2024-01-01T12:00:00'); d < new Date('2027-01-01'); d.setDate(d.getDate() + 13)) {
    const iso = d.toISOString().slice(0, 10), j = toJalali(iso);
    assert.equal(toGregorian(j.jy, j.jm, j.jd), iso);
  }
});

test('month grid starts on Saturday: 1 Dey 1405 is a Tuesday', () => {
  const g = monthGrid(1405, 10);
  assert.equal(g[0].indexOf(toGregorian(1405, 10, 1)), 3); // ش ی د س
  assert.equal(g.flat().filter(Boolean).length, 30);
});

test('several looks per day and monthly most/least worn', () => {
  let s = initialState(false);
  for (const n of ['a', 'b', 'c', 'd']) s = upsertGarment(s, { name: n, category: n === 'c' ? 'shoes' : n === 'b' ? 'bottom' : 'top', color: 'black', occasions: ['daily'], season: 'all', createdAt: '2026-11-01' });
  const [a, b, c, d] = s.wardrobe.map((g) => g.id).reverse();
  s = addToDay(s, '2026-12-13', [a, b, c], 'روز', 'p1');
  s = addToDay(s, '2026-12-13', [d, b, c], 'شب', 'p2');
  s = addToDay(s, '2026-12-13', [a, b, c], 'تکراری', 'p3');
  assert.equal(s.plan.filter((p) => p.date === '2026-12-13').length, 2);
  s = markWorn(s, [a, b, c], '2026-12-13');
  s = markWorn(s, [a, b, c], '2026-12-14');
  const m = monthStats(s, 1405, 9);
  assert.equal(m.outfits, 2);
  assert.equal(m.days, 2);
  assert.equal(m.most[0].n, 2);
  assert.deepEqual(m.least.map((g) => g.id), [d]);
});
