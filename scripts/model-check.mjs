// Real-model stylist check (M3 exit gate). Runs the Persian work-outfit case through an OpenAI-compatible
// model (default: local Ollama qwen2.5:7b) using the same prompt and validator as the apps.
// Usage: node scripts/model-check.mjs [model] [runs]     env LLM_URL (default http://127.0.0.1:11434/v1)
import { buildPrompt, parseModelLooks, parseRequest, sampleCloset, styleRules } from '../packages/core/src/index.ts';

const model = process.argv[2] ?? 'qwen2.5:7b', runs = Number(process.argv[3] ?? 5);
const url = (process.env.LLM_URL ?? 'http://127.0.0.1:11434/v1').replace(/\/$/, '');
const w = sampleCloset();
const id = (n) => w.find((g) => g.name === n).id;
const req = parseRequest('برای جلسه کاری فردا، بدون جین', w, { locked: [id('کت سرمه‌ای'), id('کفش چرم مشکی')] });

async function ask(prompt) {
  const t0 = Date.now();
  const r = await fetch(url + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0.4, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }] }) });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return { text: (await r.json()).choices[0].message.content, ms: Date.now() - t0 };
}

const rows = [];
for (let i = 0; i < runs; i++) {
  const { text, ms } = await ask(buildPrompt(w, req, 3));
  let raw = 0, invented = 0;
  try { for (const l of JSON.parse(text.match(/\{[\s\S]*\}/)[0]).looks ?? []) { raw++; invented += (l.ids ?? []).filter((x) => !w.some((g) => g.id === x)).length; } } catch { /* unparseable */ }
  const looks = parseModelLooks(text, w, req);
  const ok = looks.every((l) => req.locked.every((x) => l.ids.includes(x)) && !l.ids.includes(id('جین راسته')));
  rows.push({ run: i + 1, ms, rawLooks: raw, inventedIds: invented, validLooks: looks.length, locksAndExclusionKept: ok, firstTitle: looks[0]?.title ?? '—' });
}
console.table(rows);
// Honest no-match: no shoes left → the apps answer from the rules and never call the model.
const noShoes = styleRules(w.filter((g) => g.category !== 'shoes'), { occasion: 'work', locked: [], excluded: [] });
console.log('no shoes in closet →', noShoes.ok ? 'UNEXPECTED looks' : noShoes.reason);
const valid = rows.filter((r) => r.validLooks > 0).length;
console.log(`${model}: ${valid}/${runs} runs gave at least one valid look; invented IDs total ${rows.reduce((s, r) => s + r.inventedIds, 0)}; median ${rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(runs / 2)]} ms`);
