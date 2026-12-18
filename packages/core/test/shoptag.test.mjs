import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tagFromAgent, tagProduct } from '../src/shop.ts';

const out = (category, p, color = 'none', cp = 0.9) => ({ category: { value: category, p }, color: { value: color, p: cp } });

test('B5 tags a title the rules cannot read', () => {
  assert.equal(tagProduct('پافر کوتاه زنانه مشکی'), undefined);
  const t = tagFromAgent('پافر کوتاه زنانه مشکی', undefined, out('layer', 0.82, 'black'));
  assert.deepEqual(t, { category: 'layer', color: 'black', occasions: ['daily'], styles: ['مینیمال'], taggedBy: 'b5' });
});

test('the shop colour wins over B5, and no colour means no listing', () => {
  assert.equal(tagFromAgent('تونیک گلدار', 'قرمز', out('top', 0.7, 'blue'))?.color, 'red');
  assert.equal(tagFromAgent('تونیک گلدار', 'قرمز', out('top', 0.7, 'blue'))?.styles[0], 'رنگی');
  assert.equal(tagFromAgent('تونیک', undefined, out('top', 0.9, 'none')), undefined);
});

test('unsure or not a shop category: left out', () => {
  assert.equal(tagFromAgent('x', 'black', out('top', 0.55)), undefined);
  assert.equal(tagFromAgent('عطر', 'black', out('not_clothing', 0.99)), undefined);
  assert.equal(tagFromAgent('گردنبند', 'black', out('jewelry', 0.99)), undefined);
});
