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
