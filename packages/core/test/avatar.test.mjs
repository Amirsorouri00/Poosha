import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '../src/index.ts';
import { keepRenders, tryOnPlan } from '../src/avatar.ts';

test('try-on plan: top then bottom, layer and shoes noted, pieces without photos skipped honestly', () => {
  const w = sampleCloset().map((g) => ({ ...g, image: g.name === 'جین راسته' ? undefined : 'data:image/png;base64,AA' }));
  const by = (id) => w.find((g) => g.id === id);
  const id = (n) => w.find((g) => g.name === n).id;
  const p = tryOnPlan([id('کت سرمه‌ای'), id('پیراهن سفید'), id('شلوار مشکی'), id('کفش چرم مشکی')], by);
  assert.deepEqual(p.garments.map((g) => g.kind), ['upper', 'lower']);
  assert.equal(p.garments[0].id, id('پیراهن سفید'));
  assert.equal(p.skipped.length, 2);
  const noPhoto = tryOnPlan([id('تی‌شرت مشکی'), id('جین راسته')], by);
  assert.deepEqual(noPhoto.garments.map((g) => g.kind), ['upper']);
  assert.match(noPhoto.skipped[0], /عکس ندارد/);
  let r = [];
  for (let i = 0; i < 15; i++) r = keepRenders(r, { id: 'r' + i, lookIds: [], image: '', at: '', ms: 0 });
  assert.equal(r.length, 12); assert.equal(r[0].id, 'r14');
});
