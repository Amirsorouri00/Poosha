import test from 'node:test';
import assert from 'node:assert/strict';
import { lookKey, sampleCloset, styleRules } from '../src/index.ts';
import { followUp } from '../src/chat.ts';

const w = sampleCloset();
const id = (n) => w.find((g) => g.name === n).id;
const cat = (x) => w.find((g) => g.id === x).category;
const run = (f) => styleRules(w, f.req, 3, undefined, { taste: { items: {}, pairs: {}, hidden: f.seen } });

test('a conversation keeps context: work → no jeans → keep navy jacket → change shoes → another', () => {
  let f = followUp('برای جلسه کاری فردا', undefined, [], w);
  assert.equal(f.req.occasion, 'work');
  let r = run(f);
  f = followUp('بدون جین', f.req, r.looks, w);
  assert.equal(f.req.occasion, 'work', 'occasion kept');
  assert.ok(f.req.excluded.includes(id('جین راسته')));
  r = run(f);
  f = followUp('با کت سرمه‌ای', f.req, r.looks, w);
  assert.ok(f.req.locked.includes(id('کت سرمه‌ای')));
  r = run(f);
  assert.ok(r.ok && r.looks.every((l) => l.ids.includes(id('کت سرمه‌ای')) && !l.ids.includes(id('جین راسته'))));
  const shoes = r.looks[0].ids.find((x) => cat(x) === 'shoes');
  f = followUp('کفش را عوض کن', f.req, r.looks, w);
  assert.ok(f.req.excluded.includes(shoes) && f.req.locked.includes(id('کت سرمه‌ای')));
  r = run(f);
  assert.ok(r.ok && r.looks.every((l) => !l.ids.includes(shoes)));
  const before = r.looks.map((l) => lookKey(l.ids));
  f = followUp('یکی دیگر', f.req, r.looks, w);
  const r2 = run(f);
  assert.ok(!r2.ok || r2.looks.every((l) => !before.includes(lookKey(l.ids))), 'no repeats');
  f = followUp('از اول، برای مهمانی', f.req, r2.ok ? r2.looks : [], w);
  assert.deepEqual([f.req.occasion, f.req.locked, f.req.excluded], ['party', [], []]);
});
