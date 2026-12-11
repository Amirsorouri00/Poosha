// Product-link parser on synthetic shop pages (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProductPage, categoryFromText, colorFromText } from '../src/product.ts';

const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

test('JSON-LD product: name, brand, relative image, colour, category; no price kept', () => {
  const html = `<html><head><title>Ignored | Shop</title>${ld({ '@context': 'https://schema.org', '@type': 'Product', name: 'Wool Blazer', brand: { '@type': 'Brand', name: 'Northline' }, image: ['/img/blazer.jpg'], color: 'Navy', offers: { price: '4900000', priceCurrency: 'IRR' } })}</head></html>`;
  const p = parseProductPage(html, 'https://www.example-shop.test/p/123');
  assert.equal(p.ok, true);
  assert.equal(p.name, 'Wool Blazer');
  assert.equal(p.brand, 'Northline');
  assert.equal(p.image, 'https://www.example-shop.test/img/blazer.jpg');
  assert.equal(p.color, 'navy');
  assert.equal(p.category, 'layer');
  assert.equal(p.host, 'example-shop.test');
  assert.equal('price' in p, false);
});

test('@graph, ProductGroup variant, and Open Graph fallback', () => {
  const g = parseProductPage(`${ld({ '@graph': [{ '@type': 'WebPage' }, { '@type': 'ProductGroup', name: 'Straight Jeans', hasVariant: [{ '@type': 'Product', color: 'Indigo', image: 'https://cdn.test/j.png' }] }] })}`, 'https://s.test/x');
  assert.deepEqual([g.ok, g.name, g.image, g.color, g.category], [true, 'Straight Jeans', 'https://cdn.test/j.png', 'denim', 'bottom']);
  const og = parseProductPage(`<meta property="og:title" content="کفش اسنیکر سفید &amp; طوسی | فروشگاه"><meta property="og:image" content='https://cdn.test/s.webp'>`, 'https://s.test/y');
  assert.deepEqual([og.ok, og.name, og.category, og.color], [true, 'کفش اسنیکر سفید & طوسی', 'shoes', 'white']);
});

test('no image is an honest failure; malformed JSON-LD is skipped', () => {
  const p = parseProductPage(`<script type="application/ld+json">{bad json</script><title>Linen Shirt</title>`, 'https://s.test/z');
  assert.equal(p.ok, false);
  assert.match(p.reason, /عکس/);
  assert.equal(p.name, 'Linen Shirt');
  assert.equal(p.category, 'top');
  assert.equal(parseProductPage('<meta property="og:image" content="javascript:alert(1)">', 'https://s.test').ok, false);
});

test('Persian whole-word categories and colour words', () => {
  assert.equal(categoryFromText('کتونی مردانه'), 'shoes'); // not «کت»
  assert.equal(categoryFromText('کت تک پشمی'), 'layer');
  assert.equal(categoryFromText('پیراهن بلند مجلسی'), 'dress');
  assert.equal(categoryFromText('شلوار جین راسته'), 'bottom');
  assert.equal(categoryFromText('Chunky knit scarf'), 'accessory'); // English head noun is last
  assert.equal(categoryFromText('Oxford Shirt'), 'top');
  assert.equal(categoryFromText('Leather Oxford Shoes'), 'shoes');
  assert.equal(categoryFromText('Gift card'), undefined);
  assert.equal(colorFromText('سرمه‌ای'), 'navy');
  assert.equal(colorFromText('نوک مدادی'), 'grey');
  assert.equal(colorFromText('Off White'), 'white');
  assert.equal(colorFromText('Dark Blue'), 'navy');
  assert.equal(colorFromText('one size'), undefined);
});
