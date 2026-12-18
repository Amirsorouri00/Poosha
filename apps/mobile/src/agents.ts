// Runs expert agents on this phone, then the laptop, then rules (docs/agent-experts-plan.md), and keeps a quality log:
// every call and what the user did with its answer. No photo is logged; the log goes to the laptop when it is reachable.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import {
  AGENTS, diff, fingerprint, ladder, safeOutput, tierOf,
  type AgentId, type AgentLogCall, type AgentLogOutcome, type AgentResult, type Outcome, type Rung,
} from '@poosha/core/agents';
import { uid } from '@poosha/core';
import { client } from './store';

export const TIER = tierOf({ totalMemory: Device.totalMemory, os: Platform.OS, modelId: Device.modelId });
const APP = String(Constants.expoConfig?.version ?? '');
const QUEUE = 'poosha.agentlog', DEVICE = 'poosha.device';

type PhoneRunner = (input: Record<string, unknown>) => Promise<{ output: unknown; confidence: number; model: string }>;
const phone = new Map<AgentId, PhoneRunner>();
/** On-device models register here once loaded (development build only; Expo Go has none, so the laptop answers). */
export const registerPhone = (id: AgentId, run: PhoneRunner) => phone.set(id, run);
export const phoneReady = (id: AgentId) => phone.has(id);
/** Resolves once cached phone models are registered (at start-up), so the first calls do not go to the laptop needlessly. */
let cachedDone: () => void = () => {};
const cached = new Promise<void>((r) => (cachedDone = r));
export const phoneCachedRegistered = () => cachedDone();

let laptopUp: boolean | null = null, checked = 0;
const laptopVersion = new Map<string, string>();
async function laptop(): Promise<boolean> {
  if (laptopUp !== null && Date.now() - checked < 60_000) return laptopUp;
  checked = Date.now();
  try {
    const r = await Promise.race([client.agents.list(), new Promise<never>((_, j) => setTimeout(() => j(new Error('timeout')), 2500))]);
    laptopUp = r.agents.some((a) => a.served);
    laptopVersion.clear();
    for (const a of r.agents) if (a.served) laptopVersion.set(a.id, a.version);
  } catch { laptopUp = false; }
  return laptopUp;
}
/** "a3-attributes@0.2 (phone)" → "0.2" */
const versionOf = (model: string) => /@(\S+)/.exec(model)?.[1];

let deviceId: string | null = null;
async function device() {
  if (deviceId) return deviceId;
  deviceId = (await AsyncStorage.getItem(DEVICE)) ?? uid();
  await AsyncStorage.setItem(DEVICE, deviceId);
  return deviceId;
}

async function enqueue(e: AgentLogCall | AgentLogOutcome) {
  const q = JSON.parse((await AsyncStorage.getItem(QUEUE)) ?? '[]') as unknown[];
  q.push(e);
  await AsyncStorage.setItem(QUEUE, JSON.stringify(q.slice(-2000)));
  if (q.length >= 20) void flushAgentLog();
}

/**
 * Sends queued log events to the laptop. Safe to call often; keeps them if the laptop is away.
 * Returns how many were sent and how many still wait, with the reason when sending failed.
 */
let flushing: Promise<{ sent: number; waiting: number; error?: string }> | null = null;
export function flushAgentLog() {
  return (flushing ??= (async () => {
    const q = JSON.parse((await AsyncStorage.getItem(QUEUE)) ?? '[]') as unknown[];
    let sent = 0;
    try {
      for (; sent < q.length; sent += 200) await client.agents.log(q.slice(sent, sent + 200));
      sent = q.length;
    } catch (e) {
      // keep what was not sent, plus anything queued meanwhile
      const now = JSON.parse((await AsyncStorage.getItem(QUEUE)) ?? '[]') as unknown[];
      await AsyncStorage.setItem(QUEUE, JSON.stringify(now.slice(sent)));
      return { sent, waiting: now.length - sent, error: e instanceof Error ? e.message : String(e) };
    }
    const now = JSON.parse((await AsyncStorage.getItem(QUEUE)) ?? '[]') as unknown[];
    await AsyncStorage.setItem(QUEUE, JSON.stringify(now.slice(sent)));
    return { sent, waiting: now.length - sent };
  })().finally(() => { flushing = null; }));
}

// Send the log when the app starts and whenever it goes to the background, so nothing waits for a button.
setTimeout(() => void flushAgentLog(), 5000);
AppState.addEventListener('change', (s) => { if (s === 'background') void flushAgentLog(); });

export type Ran<T> = AgentResult<T> & { callId: string };

/**
 * Runs one agent. Tries each rung in order; a rung that fails, or answers below the agent's threshold, hands over to the
 * next. `rules` is the always-available fallback (labelled as rules in the result).
 */
export async function runAgent<T>(id: AgentId, input: Record<string, unknown>, rules?: () => T): Promise<Ran<T>> {
  const spec = AGENTS[id];
  if (!phoneReady(id)) await Promise.race([cached, new Promise((r) => setTimeout(r, 3000))]);
  // the laptop rung only for agents the laptop serves (B4 on the phone has no laptop twin in apps/agents)
  const rungs = ladder(id, TIER, { phone: phoneReady(id), laptop: (await laptop()) && laptopVersion.has(id) });
  const callId = uid();
  let from: Rung | undefined, res: AgentResult<T> | null = null;
  const why: Record<string, string> = {}; // logged, so a fallback can be read later (an error, or a low answer)
  for (const rung of rungs) {
    const t0 = Date.now();
    try {
      if (rung === 'phone') {
        const r = await phone.get(id)!(input);
        res = { output: r.output as T, confidence: r.confidence, model: r.model, ms: Date.now() - t0, ranOn: 'phone' };
      } else if (rung === 'laptop') {
        const r = await client.agents.run<T>(id, input);
        res = { ...r, ms: Date.now() - t0 };
      } else if (rules) {
        res = { output: rules(), confidence: 0, model: 'rules', ms: Date.now() - t0, ranOn: 'rules' };
      }
    } catch (e) {
      res = null;
      why[rung] = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    }
    if (res && (rung === 'rules' || res.confidence >= spec.threshold)) break;
    if (res && !why[rung]) why[rung] = `low ${res.confidence.toFixed(2)}`;
    // The laptop holds the same model as the phone: asking it again gives the same low answer, only slower.
    if (res && rung === 'phone' && laptopVersion.get(id) === versionOf(res.model)) break;
    from = from ?? rung;
    if (rung !== 'rules') res = res && res.confidence < spec.threshold ? res : null; // keep a low answer in case nothing better comes
  }
  if (!res) {
    void enqueue({
      kind: 'call', call_id: callId, device: await device(), agent: id, model: 'none', ran_on: 'rules', tier: TIER, fallback_from: from ?? '',
      input_fp: fingerprint(input), output: { failed: true }, confidence: 0, ms: 0, app: APP, ts: Date.now() / 1000, edit: { why },
    });
    throw new Error('این کار الان انجام نمی‌شود');
  }
  if (from && from !== res.ranOn) res.fallbackFrom = from;
  delete why[res.ranOn];
  void enqueue({
    kind: 'call', call_id: callId, device: await device(), agent: id, model: res.model.slice(0, 160), ran_on: res.ranOn, tier: TIER,
    fallback_from: res.fallbackFrom ?? '', input_fp: fingerprint(input), output: safeOutput(res.output), confidence: res.confidence,
    ms: res.ms, app: APP, ts: Date.now() / 1000, ...(Object.keys(why).length ? { edit: { why } } : {}),
  });
  return { ...res, callId };
}

/** Record what the user did with an agent's answer. For "edited", pass what the agent said and what the user kept. */
export async function agentOutcome(callId: string, agent: AgentId, outcome: Outcome, said?: Record<string, unknown>, now?: Record<string, unknown>) {
  await enqueue({ kind: 'outcome', call_id: callId, device: await device(), agent, outcome, edit: said && now ? diff(said, now) : {}, ts: Date.now() / 1000 });
}
