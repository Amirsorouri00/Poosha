// Synthetic training data for the local stylist fine-tune (M6). Random made-up closets in Persian, the exact
// prompt the apps send (buildPrompt), and the rules stylist's answer as the target. No real user data.
// Usage: node scripts/stylist-data.mjs <outDir> [train=1000] [valid=100] [test=60]
import { mkdirSync, writeFileSync } from 'node:fs';
import { COLORS, OCCASIONS, buildPrompt, styleRules } from '../packages/core/src/index.ts';

const out = process.argv[2] ?? 'stylist-data';
const [nTrain, nValid, nTest] = [3, 4, 5].map((i, k) => Number(process.argv[i] ?? [2000, 100, 60][k]));
let seed = 20261214;
const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(r() * a.length)];
const some = (a, n) => [...a].sort(() => r() - 0.5).slice(0, n);
const OCC = Object.keys(OCCASIONS);
const KINDS = {
  top: [['پیراهن', ['work', 'formal', 'daily']], ['تی‌شرت', ['daily', 'gym', 'travel', 'cafe']], ['بافت', ['daily', 'cafe', 'travel', 'work']], ['شومیز', ['work', 'cafe', 'party']], ['بلوز', ['party', 'cafe', 'work']]],
  bottom: [['شلوار پارچه‌ای', ['work', 'formal', 'daily']], ['جین', ['daily', 'cafe', 'travel']], ['دامن', ['party', 'cafe', 'work']], ['شلوار ورزشی', ['gym', 'travel']], ['شلوار کتان', ['daily', 'work', 'travel']]],
  dress: [['پیراهن بلند', ['party', 'formal', 'cafe']]],
  layer: [['کت', ['work', 'formal', 'party']], ['بارانی', ['daily', 'work', 'travel']], ['کاپشن', ['daily', 'travel']], ['مانتو', ['work', 'daily', 'cafe']]],
  shoes: [['کفش چرم', ['work', 'formal', 'party']], ['کتانی', ['daily', 'gym', 'travel', 'cafe']], ['لوفر', ['work', 'cafe', 'daily']], ['بوت', ['daily', 'travel', 'party']]],
  bag: [['کیف دوشی', ['work', 'daily', 'cafe']], ['کیف کراس', ['party', 'cafe', 'travel']]],
  accessory: [['شال', ['cafe', 'party', 'daily']], ['کمربند', ['work', 'formal']]],
};
const NOTES = ['', '', 'برای جلسه کاری فردا', 'یه چیز راحت', 'برای مهمانی امشب', 'رسمی‌تر باشه', 'برای کافه با دوستان', 'سفر دارم'];
// Varied ID styles so the model copies IDs instead of learning one format (the apps use s01…, UUIDs and others).
let idStyle = 0, seq = 0;
const id = () => {
  seq++;
  switch (idStyle) {
    case 0: return 'g' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0');
    case 1: return 's' + String(seq).padStart(2, '0');
    case 2: return Math.floor(r() * 0xffffffff).toString(16).padStart(8, '0') + '-' + Math.floor(r() * 0xffff).toString(16).padStart(4, '0');
    default: return 'item-' + seq;
  }
};

function closet(noShoes) {
  idStyle = Math.floor(r() * 4); seq = 0;
  const big = r() < 0.4 ? 2 : 1;
  const counts = { top: (2 + Math.floor(r() * 4)) * big, bottom: (2 + Math.floor(r() * 3)) * big, dress: r() < 0.3 ? 1 : 0, layer: Math.floor(r() * 3), shoes: noShoes ? 0 : 1 + Math.floor(r() * 3), bag: Math.floor(r() * 2), accessory: Math.floor(r() * 2) };
  return Object.entries(counts).flatMap(([cat, n]) => Array.from({ length: n }, () => {
    const [noun, occ] = pick(KINDS[cat]), color = pick(Object.keys(COLORS));
    return { id: id(), name: `${noun} ${COLORS[color].label}`, category: cat, color, occasions: some(occ, 1 + Math.floor(r() * occ.length)), season: 'all', wearCount: 0, createdAt: '2026-12-14' };
  }));
}

function example() {
  const noShoes = r() < 0.08, w = closet(noShoes);
  const occasion = pick(OCC);
  const lockPool = r() < 0.5 ? w.filter((g) => ['layer', 'shoes'].includes(g.category)) : w.filter((g) => ['layer', 'shoes', 'top', 'bottom'].includes(g.category));
  const locked = r() < 0.6 ? some(lockPool, 1 + Math.floor(r() * 2)).filter((g, i, a) => a.findIndex((x) => x.category === g.category) === i).map((g) => g.id) : [];
  const excluded = r() < 0.35 ? some(w.filter((g) => !locked.includes(g.id)), 1).map((g) => g.id) : [];
  const req = { occasion, locked, excluded, note: pick(NOTES) || undefined };
  const count = 1 + Math.floor(r() * 3);
  const res = styleRules(w, req, count);
  const prompt = buildPrompt(w, req, count);
  const answer = res.ok ? { looks: res.looks.map((l) => ({ ids: l.ids, title: l.title, reason: l.reason })) } : { looks: [], reason: res.reason };
  return { w, req, count, messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }, { role: 'assistant', content: JSON.stringify(answer) }], ok: res.ok };
}

mkdirSync(out, { recursive: true });
for (const [name, n] of [['train', nTrain], ['valid', nValid], ['test', nTest]]) {
  const rows = Array.from({ length: n }, example);
  writeFileSync(`${out}/${name}.jsonl`, rows.map(({ messages }) => JSON.stringify({ messages })).join('\n') + '\n');
  if (name === 'test') writeFileSync(`${out}/test-cases.json`, JSON.stringify(rows.map(({ w, req, count, ok }) => ({ w, req, count, ok }))));
  console.log(name, n, 'no-match', rows.filter((x) => !x.ok).length);
}
