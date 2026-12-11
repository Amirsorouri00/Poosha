// Receipt / order import: finds clothing lines in the text of a shop receipt, an order-confirmation email
// or SMS, or OCR of a receipt photo. A line becomes an item only when it names a garment; its colour comes
// from the line or a following «رنگ: …» / "Color: …" line. Prices, totals, SKUs, sizes and quantities are
// stripped and never stored. Every item is a suggestion the user ticks before it enters the closet.

import type { Category } from './index.ts';
import { categoryFromText, colorFromText } from './product.ts';

export interface ReceiptItem { name: string; category: Category; color?: string; qty: number; line: string }

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹', AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const latinDigits = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => String(FA_DIGITS.includes(d) ? FA_DIGITS.indexOf(d) : AR_DIGITS.indexOf(d)));

const SKIP = /(جمع|مجموع|تخفیف|ارسال|مالیات|پرداخت|مبلغ|کد\s*پیگیری|شماره\s*سفارش|subtotal|total|shipping|delivery|discount|tax|vat|refund|gift\s*card|کارت\s*هدیه)/i;
const ATTR_COLOR = /^\s*(colou?r|رنگ)\s*[:：\-–]\s*(.+)$/i;
const ATTR_OTHER = /^\s*(size|سایز|اندازه|qty|quantity|تعداد|sku|کد\s*کالا|price|قیمت)\s*[:：\-–]/i;

function clean(line: string): { name: string; qty: number } {
  let s = latinDigits(line);
  let qty = 1;
  const q = /(?:^|\s)(?:x|×|\*)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:x|×|عدد|تا)(?:\s|$)|(?:تعداد|qty)\s*[:：]?\s*(\d{1,2})/i.exec(s);
  if (q) { qty = Math.max(1, Math.min(20, +(q[1] ?? q[2] ?? q[3]))); s = s.replace(q[0], ' '); }
  s = s
    .replace(/(?:[$€£]|usd|eur|irr|ریال|تومان|toman)\s*[\d.,٬]+|[\d.,٬]{3,}\s*(?:[$€£]|usd|eur|irr|ریال|تومان|toman)?/gi, ' ') // prices and long numbers
    .replace(/\b(?:sku|ref|art)[\s.:#-]*[\w-]+/gi, ' ')
    .replace(/(?:^|\s)(?:size|سایز|اندازه)\s*[:：]?\s*\w+/gi, ' ').replace(/(?:^|\s)(?:xxs|xs|s|m|l|xl|xxl|xxxl|\d{2})(?=\s|$|[,|/])/gi, ' ')
    .replace(/(?:colou?r|رنگ)\s*[:：]\s*/gi, ' ')
    .replace(/[|•·*#_]+/g, ' ').replace(/\s*[,،:-]\s*$/g, '').replace(/^\s*[\d.)\-–]+\s+/, '')
    .replace(/\s+/g, ' ').trim();
  return { name: s.slice(0, 60), qty };
}

/** Garment lines found in receipt or order text, in order, de-duplicated by name and colour. */
export function parseReceipt(text: string): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  const lines = text.replace(/\r/g, '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').split(/\n|(?<=\S)\s{3,}(?=\S)/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const ca = ATTR_COLOR.exec(line);
    if (ca && items.length) { const c = colorFromText(ca[2]); if (c) items[items.length - 1].color = c; continue; }
    if (ATTR_OTHER.test(line) || SKIP.test(line)) continue;
    const category = categoryFromText(line);
    if (!category) continue;
    const { name, qty } = clean(line);
    if (name.length < 2) continue;
    items.push({ name, category, color: colorFromText(line), qty, line });
  }
  const seen = new Set<string>();
  return items.filter((it) => { const k = it.name.toLowerCase() + '|' + (it.color ?? ''); if (seen.has(k)) return false; seen.add(k); return true; });
}
