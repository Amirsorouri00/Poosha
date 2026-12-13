import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '../src/index.ts';
import { newTrip, packingList, planTrip, swapEvent, tripErrors } from '../src/trip.ts';

const w = sampleCloset();
let n = 0; const id = () => 't' + n++;
const stops = [{ city: 'تهران', from: '2027-01-10', to: '2027-01-11' }, { city: 'شیراز', from: '2027-01-12', to: '2027-01-14' }];

test('multi-city trip → an outfit per event and a packing list that reuses pieces', () => {
  let t = newTrip('', stops, id);
  assert.equal(t.title, 'تهران، شیراز');
  assert.equal(t.events.length, 5);
  assert.deepEqual(t.events.map((e) => e.occasion), ['travel', 'daily', 'travel', 'daily', 'travel']);
  t.events.push({ id: id(), date: '2027-01-13', city: 'شیراز', occasion: 'party', title: 'شام' });
  const cold = { tempC: 2, feelsC: -1, hiC: 5, loC: -3, rain: false, label: 'ابری' };
  const warm = { tempC: 18, feelsC: 18, hiC: 20, loC: 9, rain: false, label: 'آفتابی' };
  const out = planTrip(w, t, { 'تهران': { '2027-01-10': cold, '2027-01-11': cold }, 'شیراز': { '2027-01-12': warm, '2027-01-13': warm, '2027-01-14': warm } });
  assert.equal(out.missing.length, 0);
  t = out.trip;
  for (const e of t.events) {
    const ids = t.looks[e.id];
    assert.ok(ids?.length, 'look for ' + e.title);
    assert.ok(ids.every((x) => w.some((g) => g.id === x)), 'owned only');
  }
  const coldLook = t.looks[t.events[0].id].map((x) => w.find((g) => g.id === x).category);
  assert.ok(coldLook.includes('layer'), 'cold Tehran day gets a layer');
  const pack = packingList(w, t);
  const total = Object.values(t.looks).reduce((s, l) => s + l.length, 0);
  assert.ok(pack.length < total, `reuse: ${pack.length} pieces for ${total} slots`);
  const before = t.looks[t.events[1].id];
  const t2 = swapEvent(w, t, t.events[1].id);
  assert.notDeepEqual(t2.looks[t.events[1].id], before);
  assert.deepEqual(t2.looks[t.events[3].id], t.looks[t.events[3].id], 'other events kept');
});

test('honest no-match per event and date validation', () => {
  const noShoes = w.filter((g) => g.category !== 'shoes');
  const out = planTrip(noShoes, newTrip('x', stops, id));
  assert.equal(out.missing.length, 5);
  assert.match(out.missing[0].reason, /کفش/);
  assert.ok(tripErrors([{ city: 'تهران', from: '2027-01-10', to: '2027-01-12' }, { city: 'قم', from: '2027-01-12', to: '2027-01-13' }]).some((e) => e.includes('هم‌پوشانی')));
  assert.equal(tripErrors(stops).length, 0);
});

test('a 5-day trip varies outfits while reusing pieces', () => {
  const t = planTrip(w, newTrip('', stops, id)).trip;
  const keys = Object.values(t.looks).map((l) => [...l].sort().join('|'));
  assert.ok(new Set(keys).size >= 4, `distinct outfits ${new Set(keys).size}`);
  assert.ok(packingList(w, t).length <= 12, `pieces ${packingList(w, t).length}`);
});
