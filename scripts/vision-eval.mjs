// Scores a local vision model on the /ai/read and /ai/pieces prompts with hand-labelled photos.
// Photos: the public CatVTON demo set (huggingface.co/spaces/zhengchong/CatVTON, resource/demo/example), kept outside the repo.
// Usage: LLM_URL=http://127.0.0.1:11434/v1 node scripts/vision-eval.mjs ~/PooshaModels/evalimg qwen2.5vl:7b
import fs from 'node:fs';
const [DIR, MODEL = 'qwen2.5vl:7b'] = process.argv.slice(2), URL_ = process.env.LLM_URL || 'http://127.0.0.1:11434/v1';
const CATS = ['top','bottom','dress','layer','shoes','bag','accessory'];
const COLORS = ['black','white','cream','beige','grey','navy','brown','denim','olive','burgundy','red','pink','green','blue','yellow','orange','purple'];
const OCCS = ['daily','work','party','gym','cafe','travel','formal'];
// Single garments: file, accepted categories, accepted colours.
const read = [
  ['condition_overall_21744571_51588794_1000.jpg', ['dress'], ['red','pink','green']],
  ['condition_overall_22153949_52376342_1000.jpg', ['dress'], ['yellow','green']],
  ['condition_overall_23962182_54027982_1000.jpg', ['dress'], ['cream','beige']],
  ['condition_overall_24047235_54199143_1000.jpg', ['dress'], ['white','cream']],
  ['condition_upper_21514384_52353349_1000.jpg', ['layer','top'], ['grey']],
  ['condition_upper_22790049_53294275_1000.jpg', ['top'], ['cream','white']],
  ['condition_upper_23255574_53383833_1000.jpg', ['top'], ['brown']],
  ['condition_upper_24083449_54173465_2048.jpg', ['top'], ['black']],
];
// Outfit photos: file, expected "category:colour" pieces (any listed colour counts).
const outfits = [
  ['person_men_Simon_1.png', [['top',['white']], ['bottom',['white','cream','beige']], ['shoes',['white','grey']]]],
  ['person_men_model_7.png', [['top',['navy','blue']], ['bottom',['white']]]],
  ['person_women_049713_0.jpg', [['top',['purple']], ['bottom',['black']], ['shoes',['purple']]]],
  ['person_women_1-model_3.png', [['top',['white']], ['bottom',['denim','blue']]]],
];
const img = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,` + fs.readFileSync(`${DIR}/${f}`).toString('base64');
async function ask(prompt, f) {
  const t = Date.now();
  const res = await fetch(`${URL_}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
    model: MODEL, max_tokens: 600, temperature: 0.1, response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: img(f) } }] }] }) });
  let d = null; try { d = JSON.parse((await res.json()).choices[0].message.content.match(/\{[\s\S]*\}/)[0]); } catch {}
  return [d, Date.now() - t];
}
const ms = [], r = { cat: 0, col: 0, persian: 0, parsed: 0 };
const readPrompt = `Identify the single main garment in this photo. Reply JSON only: {"name":"short Persian name","category":one of ${JSON.stringify(CATS)},"color":one of ${JSON.stringify(COLORS)},"occasions":subset of ${JSON.stringify(OCCS)}}`;
for (const [f, cs, cols] of read) {
  const [d, t] = await ask(readPrompt, f); ms.push(t);
  if (d) r.parsed++; if (cs.includes(d?.category)) r.cat++; if (cols.includes(d?.color)) r.col++; if (/[؀-ۿ]/.test(d?.name || '')) r.persian++;
  console.log('read', f.slice(0, 28), '→', d?.category, d?.color, d?.name, `${t}ms`);
}
const piecesPrompt = `List every garment and shoe worn in this outfit photo. Reply JSON only: {"pieces":[{"category":one of ${JSON.stringify(CATS)},"color":one of ${JSON.stringify(COLORS)}}]}`;
const p = { expected: 0, found: 0, extra: 0, parsed: 0 }; const pms = [];
for (const [f, want] of outfits) {
  const [d, t] = await ask(piecesPrompt, f); pms.push(t);
  const got = (d?.pieces || []).filter(x => CATS.includes(x?.category) && COLORS.includes(x?.color)); if (d) p.parsed++;
  const used = new Set();
  for (const [c, cols] of want) { p.expected++; const i = got.findIndex((g, j) => !used.has(j) && g.category === c && cols.includes(g.color)); if (i >= 0) { used.add(i); p.found++; } }
  p.extra += got.length - used.size;
  console.log('pieces', f, '→', got.map(g => `${g.category}:${g.color}`).join(' '), `${t}ms`);
}
const med = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(JSON.stringify({ model: MODEL, read: { n: read.length, ...r, medianMs: med(ms) }, pieces: { photos: outfits.length, ...p, medianMs: med(pms) } }));
