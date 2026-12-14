import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '../src/index.ts';
import { recommend, robotsAllowed, sampleProducts, tagProduct, bookmark, isBookmarked } from '../src/shop.ts';

test('titles become type, colour, occasions and styles; non-clothing is skipped', () => {
  const k = tagProduct('کت تک مردانه سرمه‌ای');
  assert.equal(k.category, 'layer'); assert.equal(k.color, 'navy');
  assert.ok(k.styles.includes('رسمی') && k.styles.includes('مینیمال')); assert.ok(k.occasions.includes('work'));
  const h = tagProduct('هودی اورسایز زرد');
  assert.ok(h.styles.includes('خیابانی') && h.styles.includes('اسپرت') && h.styles.includes('رنگی'));
  assert.equal(tagProduct('کرم مرطوب کننده صورت'), undefined);
});

test('robots.txt: disallow, allow overrides, wildcards and query strings', () => {
  const r = 'user-agent: *\ndisallow: /products/*\ndisallow: /*?*\nallow: /*?p=*\ndisallow: /*?p=*&*\n';
  assert.equal(robotsAllowed(r, '/brand/terranova/'), true);
  assert.equal(robotsAllowed(r, '/products/x'), false);
  assert.equal(robotsAllowed(r, '/brand/x/?p=2'), true);
  assert.equal(robotsAllowed(r, '/brand/x/?p=2&s=1'), false);
  assert.equal(robotsAllowed(r, '/brand/x/?sort=1'), false);
  assert.equal(robotsAllowed('user-agent: other\ndisallow: /\n', '/a'), true);
});

test('recommendations need complete looks with owned pieces, skip near-copies and favour the chosen style', () => {
  const w = sampleCloset().map((g) => ({ ...g, sample: false }));
  const picks = recommend(sampleProducts(), w, ['رنگی'], 8);
  assert.ok(picks.length > 0);
  for (const p of picks) {
    assert.ok(p.fit.looks.length > 0);
    assert.ok(p.fit.looks.every((l) => l.ids.every((id) => id.startsWith('wish:') || w.some((g) => g.id === id))));
    assert.ok(!w.some((g) => g.category === p.product.category && g.color === p.product.color));
  }
  const s0 = { wardrobe: w, saved: [], plan: [], profile: {}, wishlist: [] };
  const s1 = bookmark(s0, picks[0].product);
  assert.ok(isBookmarked(s1, picks[0].product)); assert.equal(bookmark(s1, picks[0].product).wishlist.length, 1);
});
