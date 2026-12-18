// Collects clothing, shoes and bags from Modiseh category pages listed in its sitemap, only where robots.txt allows
// (category pages and ?p= paging; product pages are disallowed and never fetched). One request every 3 s, an honest user agent, capped brands and pages.
// Products are tagged from their titles and written to apps/api/catalog/modiseh.json (git-ignored: shop data, not code).
// Usage: node scripts/crawl-modiseh.mjs [maxCategories=60] [pagesPerCategory=2]
import fs from 'node:fs';
import path from 'node:path';
import { robotsAllowed, tagFromAgent, tagProduct } from '@poosha/core/shop';

const BASE = 'https://www.modiseh.com', UA = 'PooshaBot/0.1 (personal wardrobe research prototype; respects robots.txt)';
const [maxBrands = 60, pages = 2] = process.argv.slice(2).map(Number);
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'apps', 'api', 'catalog', 'modiseh.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0, requests = 0;
async function get(url) {
  const wait = last + 3000 - Date.now(); if (wait > 0) await sleep(wait);
  last = Date.now(); requests++;
  let r;
  try { r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'fa' } }); }
  catch { await sleep(10000); last = Date.now(); requests++; r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'fa' } }); } // one retry after a network error
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

const robots = await get(BASE + '/robots.txt');
const allowed = (u) => robotsAllowed(robots, new URL(u).pathname + new URL(u).search);
const sitemap = await get(BASE + '/sitemap_category.xml');
// Adult clothing, shoes and bags; not underwear, home or kids' wear.
const brands = [...sitemap.matchAll(/<loc>(https:\/\/www\.modiseh\.com\/((?:men|women)\/(?:clothes|shoes-and-bag|women-shoes|mens-bag)\/[^<]*))<\/loc>/g)]
  .map((m) => ({ url: m[1], slug: m[2] })).filter((b) => !/underwear|homewear|socks|nightwear|swimming|slippers|laptop|purse|knapsack|wax/i.test(b.slug));
console.log(`${brands.length} clothing categories in the sitemap; visiting up to ${maxBrands}, ${pages} page(s) each`);
/** Brands from the page's brand filter («Corum#$#کروم»): matched against the title by Persian or Latin name. */
const BRANDS = new Map(); // slug → { name, words }
const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function learnBrands(text) {
  const i = text.indexOf('"field":"brand"'); if (i < 0) return;
  const j = text.indexOf('"options":[', i), k = text.indexOf(']', j);
  try { for (const o of JSON.parse(text.slice(j + 10, k + 1))) { const [en, fa] = String(o.label).split('#$#'); const slug = slugOf(en); if (slug) BRANDS.set(slug, { name: fa ? `${fa} (${en})` : en, words: [en.toLowerCase(), fa].filter((w) => w && w.length > 1) }); } } catch { /* no filter */ }
}
const norm = (s) => s.toLowerCase().replace(/\u200c/g, ' ');
function brandOf(title) {
  const t = ' ' + norm(title) + ' ';
  let best;
  for (const [slug, b] of BRANDS) for (const w of b.words) { const k = norm(w); if (t.includes(' ' + k + ' ') && (!best || k.length > best.len)) best = { slug, name: b.name, len: k.length }; }
  return best ? { brand: best.name, brandSlug: best.slug } : { brand: 'بدون برند', brandSlug: 'none' };
}

/** Product lists embedded in the page's React Server Components stream ("initial":[...]). */
function productsIn(html) {
  const text = [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map((m) => { try { return JSON.parse('"' + m[1] + '"'); } catch { return ''; } }).join('');
  const out = [];
  let i = 0;
  while ((i = text.indexOf('"initial":[', i)) >= 0) {
    let j = i + 10, depth = 0;
    for (; j < text.length; j++) { if (text[j] === '[') depth++; else if (text[j] === ']' && --depth === 0) break; }
    try { out.push(...JSON.parse(text.slice(i + 10, j + 1))); } catch { /* not a product list */ }
    i = j;
  }
  learnBrands(text);
  const pagesM = /"totalPages":(\d+)/.exec(text);
  const name = /"@type":"ListItem","position":2,"name":"([^"]+)"/.exec(html)?.[1];
  return { items: out.filter((x) => x && x.slug && x.title), totalPages: pagesM ? Number(pagesM[1]) : 1, name };
}

// Titles the word rules cannot tag are skipped. With POOSHA_B5=1 they go to the B5 agent on this laptop instead; off by
// default because B5 0.1 misreads Persian garment words it has not seen (8/20 right on hand-written titles), and a wrong
// category would list a product under the wrong kind.
let b5 = process.env.POOSHA_B5 === '1', byB5 = 0;
async function askB5(title, hint) {
  if (!b5) return undefined;
  try {
    const r = await fetch('http://127.0.0.1:8110/agents/b5-shop-tagger', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: { title } }) });
    if (!r.ok) throw new Error(String(r.status));
    const t = tagFromAgent(title, hint, (await r.json()).output);
    if (t) byB5++;
    return t;
  } catch { b5 = false; console.log('B5 agent not reachable; untagged titles are skipped'); return undefined; }
}

const today = new Date().toISOString().slice(0, 10); // ISO: the API hides listings older than 7 days
const products = new Map();
let skipped = 0, visited = 0;
for (const b of brands) {
  if (visited >= maxBrands) break;
  let total = 1;
  for (let p = 1; p <= Math.min(pages, total); p++) {
    const url = p === 1 ? b.url : `${b.url}?p=${p}`;
    if (!allowed(url)) { console.log('robots.txt disallows', url); break; }
    let page;
    try { page = productsIn(await get(url)); } catch (e) { console.log('skip', url, e.cause?.code ?? e.message); break; }
    total = page.totalPages;
    if (p === 1) visited++;
    for (const x of page.items) {
      const hint = typeof x.colorHash === 'string' ? x.colorHash : undefined;
      const tags = tagProduct(x.title, hint) ?? (await askB5(x.title, hint));
      if (!tags) { skipped++; continue; }
      products.set(x.slug, {
        id: x.slug, shop: 'modiseh', shopLabel: 'مدیسه', url: x.href, title: x.title, image: x.image?.src?.replace(/ /g, '%20'),
        ...brandOf(x.title), priceOriginal: x.price?.original, priceFinal: x.price?.final, discount: x.price?.discountPercent || undefined,
        available: x.available !== false, collectedAt: today, ...tags,
      });
    }
    console.log(`${b.slug} p${p}: ${page.items.length} items, ${products.size} clothing so far`);
  }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ shop: 'modiseh', label: 'مدیسه', source: 'category pages allowed by robots.txt', collectedAt: today, requests, products: [...products.values()] }, null, 1));
console.log(`done: ${products.size} clothing products (${byB5} read by B5) from ${visited} categories, ${skipped} non-clothing skipped, ${requests} requests → ${OUT}`);
