// Today's weather for the stylist, from Open-Meteo (free, no key). Only the profile city's rounded
// coordinates are sent, never GPS; the user turns it on with one tap and can turn it off.
import type { WeatherNow } from './index';

/** Built-in city centres (rounded to 0.1°), so no geocoding call and no device location are needed. */
export const CITIES: Record<string, [number, number]> = {
  'تهران': [35.7, 51.4], 'مشهد': [36.3, 59.6], 'اصفهان': [32.7, 51.7], 'شیراز': [29.6, 52.5], 'تبریز': [38.1, 46.3],
  'کرج': [35.8, 51.0], 'اهواز': [31.3, 48.7], 'قم': [34.6, 50.9], 'کرمانشاه': [34.3, 47.1], 'رشت': [37.3, 49.6],
  'یزد': [31.9, 54.4], 'کرمان': [30.3, 57.1], 'بندرعباس': [27.2, 56.3], 'ارومیه': [37.6, 45.1], 'همدان': [34.8, 48.5],
  'ساری': [36.6, 53.1], 'اراک': [34.1, 49.7], 'زاهدان': [29.5, 60.9], 'قزوین': [36.3, 50.0], 'گرگان': [36.8, 54.4],
};

export const cityCoords = (city: string): [number, number] | null => CITIES[city.trim().replace(/ي/g, 'ی')] ?? null;

export function weatherUrl(city: string): string | null {
  const c = cityCoords(city);
  if (!c) return null;
  return `https://api.open-meteo.com/v1/forecast?latitude=${c[0]}&longitude=${c[1]}` +
    '&current=temperature_2m,apparent_temperature,weather_code,precipitation' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto';
}

// WMO weather codes → short Persian labels.
function label(code: number): string {
  if (code === 0) return 'آفتابی';
  if (code <= 2) return 'کمی ابری';
  if (code === 3) return 'ابری';
  if (code <= 48) return 'مه';
  if (code <= 57) return 'نم‌نم باران';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'بارانی';
  if (code <= 77 || code === 85 || code === 86) return 'برفی';
  if (code >= 95) return 'رعد و برق';
  return 'متغیر';
}

/** Parses an Open-Meteo forecast response; null when it is not the expected shape. */
export function parseWeather(j: unknown): WeatherNow | null {
  const o = j as { current?: Record<string, number>; daily?: Record<string, number[]> } | null;
  const c = o?.current, d = o?.daily;
  if (!c || typeof c.temperature_2m !== 'number') return null;
  const code = c.weather_code ?? -1;
  const pop = d?.precipitation_probability_max?.[0] ?? 0;
  return {
    tempC: Math.round(c.temperature_2m),
    feelsC: Math.round(c.apparent_temperature ?? c.temperature_2m),
    hiC: Math.round(d?.temperature_2m_max?.[0] ?? c.temperature_2m),
    loC: Math.round(d?.temperature_2m_min?.[0] ?? c.temperature_2m),
    rain: (c.precipitation ?? 0) > 0 || pop >= 50 || (code >= 51 && code <= 82) || code >= 95,
    label: label(code),
  };
}

/** Fetches today's weather for the city, cached for an hour by the caller's kv. */
export async function fetchWeather(city: string, f: typeof fetch = fetch): Promise<WeatherNow | null> {
  const url = weatherUrl(city);
  if (!url) return null;
  try { const r = await f(url); return r.ok ? parseWeather(await r.json()) : null; } catch { return null; }
}

/** Open-Meteo forecasts reach 16 days ahead; later dates get no forecast (the stylist then uses the calendar season). */
export const FORECAST_DAYS = 16;
export function forecastUrl(city: string, from: string, to: string, now = new Date()): string | null {
  const c = cityCoords(city);
  if (!c) return null;
  const last = new Date(now); last.setDate(last.getDate() + FORECAST_DAYS - 1);
  const lastIso = last.toISOString().slice(0, 10), todayIso = now.toISOString().slice(0, 10);
  const a = from < todayIso ? todayIso : from, b = to > lastIso ? lastIso : to;
  if (a > b) return null;
  return `https://api.open-meteo.com/v1/forecast?latitude=${c[0]}&longitude=${c[1]}` +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max' +
    `&start_date=${a}&end_date=${b}&timezone=auto`;
}
/** Daily forecast → date → weather. */
export function parseForecast(j: unknown): Record<string, WeatherNow> {
  const d = (j as { daily?: Record<string, (number | string)[]> } | null)?.daily;
  const out: Record<string, WeatherNow> = {};
  if (!d || !Array.isArray(d.time)) return out;
  d.time.forEach((t, i) => {
    const hi = Number(d.temperature_2m_max?.[i]), lo = Number(d.temperature_2m_min?.[i]);
    if (!Number.isFinite(hi) || !Number.isFinite(lo)) return;
    const fh = Number(d.apparent_temperature_max?.[i] ?? hi), fl = Number(d.apparent_temperature_min?.[i] ?? lo), code = Number(d.weather_code?.[i] ?? -1);
    out[String(t)] = { tempC: Math.round((hi + lo) / 2), feelsC: Math.round((fh + fl) / 2), hiC: Math.round(hi), loC: Math.round(lo),
      rain: Number(d.precipitation_probability_max?.[i] ?? 0) >= 50 || (code >= 51 && code <= 82) || code >= 95, label: label(code) };
  });
  return out;
}
/** Forecast for every city of a trip; cities without coordinates or dates beyond the window are left out. */
export async function fetchTripForecast(stops: { city: string; from: string; to: string }[], f: typeof fetch = fetch): Promise<Record<string, Record<string, WeatherNow>>> {
  const out: Record<string, Record<string, WeatherNow>> = {};
  for (const s of stops) {
    const url = forecastUrl(s.city, s.from, s.to);
    if (!url) continue;
    try { const r = await f(url); if (r.ok) out[s.city] = { ...(out[s.city] ?? {}), ...parseForecast(await r.json()) }; } catch { /* no forecast */ }
  }
  return out;
}
