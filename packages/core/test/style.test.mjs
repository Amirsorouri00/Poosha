import { test } from 'node:test';
import assert from 'node:assert/strict';
import { styleSuggestions } from '../src/agents.ts';

// 2-number vectors: first number pushes "sport", second "formal".
const head = { labels: ['casual', 'sport', 'formal', 'ethnic'], space: 'a4@1', W: [[0, 0], [5, 0], [0, 5], [0, 0]], b: [0, 0, 0, -9] };

test('sporty closet reads as sport, neutral colours as minimal', () => {
  const s = styleSuggestions([{ vec: [1, 0], space: 'a4@1' }, { vec: [1, 0], space: 'a4@1' }], [true, true, false], head);
  assert.equal(s[0].style, 'اسپرت');
  assert.ok(s.some((x) => x.style === 'مینیمال' && Math.abs(x.share - 0.67) < 0.01));
  assert.ok(!s.some((x) => x.style === 'رسمی'));
});

test('vectors from another A4 are ignored; colours still count', () => {
  const s = styleSuggestions([{ vec: [0, 1], space: 'old' }], [false, false], head);
  assert.deepEqual(s, [{ style: 'رنگی', share: 1 }]);
});
