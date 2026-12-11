// Receipt / order-text parser on synthetic receipts (no real orders).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, latinDigits } from '../src/receipt.ts';

test('Persian shop receipt: garments kept, totals and prices dropped, colours read', () => {
  const r = parseReceipt(`فروشگاه نمونه
شماره سفارش: ۱۲۳۴۵
شلوار جین راسته آبی  ۲ عدد  ۱٬۸۹۰٬۰۰۰ تومان
کت تک پشمی سرمه‌ای سایز ۴۸   ۴٬۵۰۰٬۰۰۰ تومان
کفش چرم مشکی  ۲٬۲۰۰٬۰۰۰
هزینه ارسال  ۸۰٬۰۰۰
جمع کل  ۸٬۶۷۰٬۰۰۰ تومان`);
  assert.deepEqual(r.map((x) => [x.name, x.category, x.color, x.qty]), [
    ['شلوار جین راسته آبی', 'bottom', 'blue', 2],
    ['کت تک پشمی سرمه‌ای', 'layer', 'navy', 1],
    ['کفش چرم مشکی', 'shoes', 'black', 1],
  ]);
  assert.ok(r.every((x) => !/\d{3}/.test(x.name)), 'no prices in names');
});

test('English order email: colour on the following line, SKU and size stripped, duplicates merged', () => {
  const r = parseReceipt(`Your order #A-1029 has shipped
1. Oxford Shirt  SKU: OX-22-WHT  Size: M  $49.00
   Color: White
2. Slim Chinos x2   $120.00
   Colour: Beige
Oxford Shirt  Size: L  $49.00
Color: White
Subtotal $218.00
Shipping $0.00`);
  assert.deepEqual(r.map((x) => [x.name, x.category, x.color, x.qty]), [
    ['Oxford Shirt', 'top', 'white', 1],
    ['Slim Chinos', 'bottom', 'beige', 2],
  ]);
});

test('OCR text: direction marks removed', () => {
  const r = parseReceipt('کفش چرم مشکی \u200f ۲,۲۰۰,۰۰۰ تومان\n\u200eajo\u200f ارسال ۸۰,۰۰۰');
  assert.deepEqual(r.map((x) => x.name), ['کفش چرم مشکی']);
});

test('nothing to import', () => {
  assert.deepEqual(parseReceipt('Gift card 500,000\nTotal 500,000'), []);
  assert.deepEqual(parseReceipt(''), []);
  assert.equal(latinDigits('۱۲٣'), '123');
});
