// Scores a stylist model on held-out synthetic cases (made by stylist-data.mjs) with the apps' own validator.
// Usage: node scripts/stylist-eval.mjs <dataDir> <model> [n]    env LLM_URL (default http://127.0.0.1:11434/v1)
import { readFileSync } from 'node:fs';
import { buildPrompt, parseModelLooks } from '../packages/core/src/index.ts';

const [dir, model, n = '60'] = process.argv.slice(2);
const url = (process.env.LLM_URL ?? 'http://127.0.0.1:11434/v1').replace(/\/$/, '');
const cases = JSON.parse(readFileSync(`${dir}/test-cases.json`, 'utf8')).slice(0, Number(n));
let parsed = 0, valid = 0, invented = 0, honest = 0, noMatch = 0, wanted = 0, got = 0; const ms = [];
for (const c of cases) {
  const p = buildPrompt(c.w, c.req, c.count), t0 = Date.now();
  const res = await fetch(url + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: p.system }, { role: 'user', content: p.user }] }) });
  const text = res.ok ? (await res.json()).choices[0].message.content : ''; ms.push(Date.now() - t0);
  let raw = [];
  try { raw = JSON.parse(text.match(/\{[\s\S]*\}/)[0]).looks ?? []; parsed++; } catch { /* unparseable */ }
  invented += raw.flatMap((l) => l.ids ?? []).filter((x) => !c.w.some((g) => g.id === x)).length;
  if (!c.ok) { noMatch++; if (raw.length === 0) honest++; continue; }
  // Count only looks valid as the model wrote them (no lock repair), to measure the model itself.
  const key = (ids) => [...new Set(ids)].sort().join();
  const rawKeys = new Set(raw.map((l) => key((l.ids ?? []).filter((x) => typeof x === 'string'))));
  const strict = parseModelLooks(text, c.w, c.req).filter((l) => rawKeys.has(key(l.ids)));
  wanted++; got += Math.min(strict.length, c.count) / c.count; if (strict.length) valid++;
}
const med = ms.sort((a, b) => a - b)[ms.length >> 1];
console.log(JSON.stringify({ model, cases: cases.length, parsedJson: parsed, casesWithValidLook: `${valid}/${wanted}`, looksFilled: (got / Math.max(1, wanted)).toFixed(2), inventedIds: invented, honestNoMatch: `${honest}/${noMatch}`, medianMs: med }));
