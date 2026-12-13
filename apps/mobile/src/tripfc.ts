// Trip forecasts cached on the phone, keyed by trip id.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Forecast } from '@poosha/core/trip';
const K = 'poosha.tripForecast';
export async function loadFc(id: string): Promise<Forecast> { try { return JSON.parse((await AsyncStorage.getItem(K)) || '{}')[id] ?? {}; } catch { return {}; } }
export async function saveFc(id: string, f: Forecast) { try { const all = JSON.parse((await AsyncStorage.getItem(K)) || '{}'); all[id] = f; await AsyncStorage.setItem(K, JSON.stringify(all)); } catch { /* ignore */ } }
