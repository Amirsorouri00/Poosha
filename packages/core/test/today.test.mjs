import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, lookKey, rateLook, sampleCloset, seasonFor, styleRules } from '../src/index.ts';
import { parseWeather, weatherUrl } from '../src/weather.ts';

const w = sampleCloset();
const req = { occasion: 'work', locked: [], excluded: [] };
const cold = { tempC: 3, feelsC: 0, hiC: 6, loC: -2, rain: false, label: 'ابری' };
const hot = { tempC: 34, feelsC: 36, hiC: 37, loC: 25, rain: false, label: 'آفتابی' };

test('cold day puts a layer in the top look; hot day leaves it out', () => {
  const c = styleRules(w, req, 3, seasonFor(cold), { weather: cold });
  const h = styleRules(w, req, 3, seasonFor(hot), { weather: hot });
  assert.ok(c.ok && h.ok);
  const hasLayer = (l) => l.ids.some((id) => w.find((g) => g.id === id).category === 'layer');
  assert.ok(hasLayer(c.looks[0]));
  assert.ok(!hasLayer(h.looks[0]));
});

test('👎 hides that exact look and lowers its pieces; 👍 lifts them', () => {
  let s = initialState();
  const first = styleRules(s.wardrobe, req, 3).looks[0];
  s = rateLook(s, first.ids, -1);
  const again = styleRules(s.wardrobe, req, 3, undefined, { taste: s.profile.taste });
  assert.ok(again.ok && again.looks.every((l) => lookKey(l.ids) !== lookKey(first.ids)));
  const liked = again.looks[1];
  for (let i = 0; i < 3; i++) s = rateLook(s, liked.ids, 1);
  const after = styleRules(s.wardrobe, req, 3, undefined, { taste: s.profile.taste });
  assert.equal(lookKey(after.looks[0].ids), lookKey(liked.ids));
  assert.ok(Object.values(s.profile.taste.items).some((v) => v < 0));
});

test('Open-Meteo parsing and city-only URL', () => {
  assert.match(weatherUrl('تهران'), /latitude=35\.7&longitude=51\.4/);
  assert.equal(weatherUrl('ناکجا'), null);
  const x = parseWeather({ current: { temperature_2m: 11.6, apparent_temperature: 9.2, weather_code: 61, precipitation: 0.4 }, daily: { temperature_2m_max: [14], temperature_2m_min: [5], precipitation_probability_max: [80] } });
  assert.deepEqual(x, { tempC: 12, feelsC: 9, hiC: 14, loC: 5, rain: true, label: 'بارانی' });
  assert.equal(parseWeather({ error: true }), null);
});

test('trip forecast: window clipped to 16 days, daily parsing', async () => {
  const { forecastUrl, parseForecast } = await import('../src/weather.ts');
  const now = new Date('2027-01-01T10:00:00Z');
  assert.match(forecastUrl('شیراز', '2027-01-10', '2027-01-30', now), /start_date=2027-01-10&end_date=2027-01-16/);
  assert.equal(forecastUrl('شیراز', '2027-02-10', '2027-02-12', now), null);
  const f = parseForecast({ daily: { time: ['2027-01-10'], weather_code: [3], temperature_2m_max: [10.4], temperature_2m_min: [1.2], apparent_temperature_max: [8], apparent_temperature_min: [-2], precipitation_probability_max: [10] } });
  assert.deepEqual(f['2027-01-10'], { tempC: 6, feelsC: 3, hiC: 10, loC: 1, rain: false, label: 'ابری' });
});
