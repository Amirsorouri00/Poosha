import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset, parseRequest, styleRules, parseModelLooks } from '../src/index.ts';

const w = sampleCloset();
const id = (n) => w.find((g) => g.name === n).id;

test('Persian work outfit: navy jacket + black shoes locked, jeans excluded', () => {
  const req = parseRequest('برای جلسه کاری، بدون جین', w, { locked: [id('کت سرمه‌ای'), id('کفش چرم مشکی')] });
  assert.equal(req.occasion, 'work');
  assert.ok(req.excluded.includes(id('جین راسته')));
  const r = styleRules(w, req);
  assert.ok(r.ok && r.looks.length > 0);
  for (const l of r.looks) {
    assert.ok(l.ids.every((x) => w.some((g) => g.id === x)), 'owned ids only');
    assert.ok(l.ids.includes(id('کت سرمه‌ای')) && l.ids.includes(id('کفش چرم مشکی')));
    assert.ok(!l.ids.includes(id('جین راسته')));
  }
});

test('honest no-match when a required category is missing', () => {
  const r = styleRules(w.filter((g) => g.category !== 'shoes'), parseRequest('', w));
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, ['shoes']);
});

test('model output with invented or excluded ids is rejected', () => {
  const req = parseRequest('بدون جین', w);
  const good = [id('پیراهن سفید'), id('شلوار مشکی'), id('کفش چرم مشکی')];
  const txt = JSON.stringify({ looks: [{ ids: ['fake1', ...good] }, { ids: [id('پیراهن سفید'), id('جین راسته'), id('کتانی سفید')] }, { ids: good, title: 'ok' }] });
  const looks = parseModelLooks(txt, w, req);
  assert.equal(looks.length, 1);
  assert.deepEqual(looks[0].ids, good);
});

test('model drops a locked piece: it is put back in place of the same category, never an invented one', () => {
  const req = parseRequest('برای جلسه کاری', w, { locked: [id('کت سرمه‌ای'), id('کفش چرم مشکی')] });
  const txt = JSON.stringify({ looks: [
    { ids: [id('پیراهن سفید'), id('شلوار پارچه‌ای طوسی'), id('کتانی سفید')], title: 'x' },
    { ids: [id('کت سرمه‌ای'), id('شلوار پارچه‌ای طوسی'), id('کفش چرم مشکی')], title: 'no top' },
    { ids: ['zz-invented', id('شلوار پارچه‌ای طوسی'), id('کفش چرم مشکی')], title: 'fake' },
  ] });
  const looks = parseModelLooks(txt, w, req);
  assert.equal(looks.length, 1);
  assert.ok(looks[0].ids.includes(id('کت سرمه‌ای')) && looks[0].ids.includes(id('کفش چرم مشکی')) && !looks[0].ids.includes(id('کتانی سفید')));
});

test('a repaired model look never keeps a title naming the replaced piece', () => {
  const req = parseRequest('برای جلسه کاری', w, { locked: [id('کت سرمه‌ای')] });
  const txt = JSON.stringify({ looks: [{ ids: [id('بارانی بژ'), id('پیراهن سفید'), id('شلوار پارچه‌ای طوسی'), id('کفش چرم مشکی')], title: 'بارانی بژ و پیراهن سفید', reason: 'بارانی بژ گرم است' }] });
  const [l] = parseModelLooks(txt, w, req);
  assert.ok(l.ids.includes(id('کت سرمه‌ای')) && !l.ids.includes(id('بارانی بژ')));
  assert.ok(!l.title.includes('بارانی') && !(l.reason ?? '').includes('بارانی'));
});
