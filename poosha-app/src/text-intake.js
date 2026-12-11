(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.PooshaTextIntake=api})(typeof window==='object'?window:globalThis,function(){
'use strict';
const normalize=s=>String(s??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[\u200c\u200d\u200e\u200f]/g,' ').replace(/[۰-۹٠-٩]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.includes(x)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(x):'٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/\s+/g,' ').trim().toLowerCase();
const categories={top:'بالاتنه',bottom:'پایین‌تنه',shoes:'کفش',bag:'کیف',layer:'رویه',other:'سایر'};
const rules=[['top',/(?:پیراهن|شومیز|تی\s*شرت|بلوز|تاپ|بافت|پلیور|shirt|blouse|sweater|\btop\b|t-shirt)/i],['bottom',/(?:شلوار|دامن|(?:^|\s)لگ(?:\s|$)|جین|trousers|pants|jeans|skirt|leggings)/i],['shoes',/(?:کفش|کتانی|کتونی|بوت|صندل|لوفر|shoes?|sneakers?|boots?|sandals?|loafers?)/i],['bag',/(?:کیف|کوله|handbag|\bbag\b|backpack)/i],['layer',/(?:کت\s|^کت$|مانتو|پالتو|بارانی|کاپشن|jacket|coat|blazer|trench)/i]];
// Preserve original price spelling. Recognize only explicit currencies and coherent numeric tokens.
const amount=String.raw`[0-9۰-۹٠-٩]+(?:(?:[,٬،.٫][0-9۰-۹٠-٩]+)|(?:[ \u00a0\u202f][0-9۰-۹٠-٩]{3}))*`;
const unit=String.raw`(?:تومان|ریال|USD|EUR|GBP|IRR|IRT|\$|€|£)`;
const suffix=new RegExp(String.raw`(?:\s+|\s*[|؛]\s*)(${amount}\s*${unit})\s*$`,'i');
const amountOnly=new RegExp(String.raw`^(?:${amount}\s*${unit}|${unit}\s*${amount})$`,'i');
const prefix=new RegExp(String.raw`(?:\s+|\s*[|؛]\s*)(${unit}\s*${amount})\s*$`,'i');
const summary=/^(?:grand total|sub\s*total|total(?: amount)?|amount due|balance due|net total|tax|discount|جمع(?:\s+کل)?|مبلغ(?:\s+کل)?|مبلغ قابل پرداخت|قابل پرداخت|مانده|مالیات|تخفیف)(?=$|\s*[:：=]|\s+(?:[0-9$€£]|usd\b|eur\b|gbp\b|irr\b|irt\b|ریال|تومان))/i;
const metadata=/^(?:invoice|receipt|order|شماره فاکتور|شماره رسید|شماره سفارش)\s*(?:#|№|no\.?\s*[:#]?|شماره\s*[:#]?)\s*\d/i;
const safeUrl=s=>{try{const u=new URL(s);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;u.hash='';return u.href}catch{return null}};
function parse(raw,mode='receipt'){
 if(typeof raw!=='string'||!['receipt','product'].includes(mode)||!raw.trim())return {rows:[],skipped:[],error:'متن اقلام را وارد کن.'};
 const rows=[],skipped=[];let current=null;
 const start=(name,line)=>{current={key:rows.length+1,name:name.trim(),category:'',color:'',brand:'',size:'',priceText:'',productUrl:'',image:'',original:line,categorySuggested:false};rows.push(current)};
 for(const original of raw.split(/\r?\n/)){const line=original.trim();if(!line)continue;const n=normalize(line);
  if(mode==='receipt'&&(summary.test(n)||metadata.test(n))){skipped.push(original);current=null;continue}
  if(mode==='receipt'&&/^(?:آدرس|address)\s*[:：]/.test(n)){skipped.push(original);current=null;continue}
  if(/^(?:جمع(?: کل)?|مبلغ کل|قابل پرداخت|مالیات|تخفیف|شماره رسید|شماره فاکتور|تاریخ|شماره کارت|کارت|تلفن|موبایل|نشانی|کد پستی|فروشگاه|نام مشتری|تعداد|روش پرداخت|پرداخت|total|subtotal|tax|discount|receipt|invoice|date|phone|mobile|customer|card|payment|quantity|store)(?:\s*[:：]|\s+\d|$)/i.test(n)||/^(?:رسید خرید|فاکتور فروش|purchase receipt)$/.test(n)||/^[-=_*]+$/.test(n)){skipped.push(original);current=null;continue}
  const field=/^([^:：]+)[:：]\s*(.*)$/.exec(line);const aliases={'نام':'name','نام محصول':'name','محصول':'name','name':'name','product':'name','رنگ':'color','color':'color','برند':'brand','brand':'brand','سایز':'size','اندازه':'size','size':'size','قیمت':'priceText','price':'priceText','لینک':'productUrl','آدرس':'productUrl','url':'productUrl','link':'productUrl','دسته':'category','دسته بندی':'category','category':'category'};const k=field&&Object.hasOwn(aliases,normalize(field[1]))?aliases[normalize(field[1])]:null;
  if(mode==='product'&&k){if(k==='name'){if(!field[2].trim()){skipped.push(original);current=null;continue}start(field[2],line)}else if(current){const v=field[2].trim();if((k==='category'&&current.categoryExplicit)||(k!=='category'&&current[k])){skipped.push(original);continue}if(k==='category'){current.category=Object.keys(categories).find(c=>normalize(c)===normalize(v)||normalize(categories[c])===normalize(v))||'';current.categorySuggested=false;current.categoryExplicit=true}else current[k]=v;current.original+='\n'+line}else skipped.push(original);continue}
  if(mode==='product'&&field&&!/^https?:\/\//i.test(line)){skipped.push(original);continue}
  if(/^https?:\/\//i.test(line)){if(mode==='product'&&current&&!current.productUrl){current.productUrl=line;current.original+='\n'+line}else skipped.push(original);continue}
  if(amountOnly.test(line)||/^(?:\d|[۰-۹٠-٩]|[\s,٬.])+\s*(?:تومان|ریال|usd|eur|gbp)?$/i.test(line)||/^\s*[^\p{L}]+$/u.test(line)){skipped.push(original);current=null;continue}
  // Only split price when an explicit currency follows a number. Preserve raw source.
  const price=suffix.exec(line)||prefix.exec(line);const name=(price?line.slice(0,price.index):line).trim();if(!name||! /\p{L}/u.test(name)){skipped.push(original);current=null;continue}start(name,line);if(price)current.priceText=price[1].trim();
 }
 for(const r of rows){if(!r.category&&!r.categoryExplicit){const found=rules.filter(([,re])=>re.test(normalize(r.name)));if(found.length===1){r.category=found[0][0];r.categorySuggested=true}}}
 return {rows,skipped,error:rows.length?'':'هیچ قلم قابل مروری پیدا نشد.'};
}
// Advisory arithmetic only: never infer a missing row, amount, or currency.
function receiptReview(raw){
 const parsed=parse(raw),priced=parsed.rows.filter(r=>r.category&&r.priceText);
 const warnings=[];
 if(!priced.length)warnings.push('هیچ قلم پوشاک با نام و مبلغ دارای واحد مشخص پیدا نشد. متن را اصلاح کن یا از ورود دستی استفاده کن.');
 if(parsed.rows.some(r=>!r.category||!r.priceText))warnings.push('برخی سطرها دسته یا مبلغ مشخص ندارند؛ با تصویر اصلی مقایسه کن.');
 const totals=parsed.skipped.filter(line=>/^(?:grand total|total(?: amount)?|جمع(?: کل)?|مبلغ کل)(?:\s|[:：])/i.test(normalize(line)));
 // Integer-only check, same exact currency. Decimal, ambiguous grouping, discounts and tax are not reconciled.
 const money=value=>{let s=normalize(value).replace(/[٬،]/g,',');let m=/^([0-9]+|[0-9]{1,3}(?:[, ][0-9]{3})+)\s*(تومان|ریال|usd|eur|gbp|irr|irt|[$€£])$/.exec(s);if(!m){const x=/^(تومان|ریال|usd|eur|gbp|irr|irt|[$€£])\s*([0-9]+|[0-9]{1,3}(?:[, ][0-9]{3})+)$/.exec(s);if(x)m=[x[0],x[2],x[1]]}if(!m)return null;const n=Number(m[1].replace(/[, ]/g,''));return Number.isSafeInteger(n)?{n,currency:m[2]}:null};
 const total=totals.length===1?money(normalize(totals[0]).replace(/^(?:grand total|total(?: amount)?|جمع(?: کل)?|مبلغ کل)\s*[:：]?\s*/i,'')):null;
 const amounts=parsed.rows.map(r=>money(r.priceText));
 const comparable=!!total&&amounts.length>0&&amounts.every(a=>a&&a.currency===total.currency)&&Number.isSafeInteger(amounts.reduce((s,a)=>s+(a?.n||0),0));
 let status='unverified';if(!total)warnings.push('جمع کل خوانا و یکتا پیدا نشد؛ ممکن است سطر یا مبلغی جا افتاده باشد.');
 else if(!comparable)warnings.push('جمع مبلغ اقلام با واحد یکسان قابل بررسی نیست؛ مبلغ‌ها را دستی کنترل کن.');
 else if(amounts.reduce((s,a)=>s+a.n,0)!==total.n){status='mismatch';warnings.push('جمع مبلغ اقلام با جمع کل یکسان نیست؛ احتمال سطر جاافتاده، مبلغ اشتباه، مالیات یا تخفیف وجود دارد.');}
 else {status='balanced';warnings.push('جمع ساده اقلام برابر است؛ این بررسی کامل بودن رسید یا درست بودن مبالغ را ثابت نمی‌کند.');}
 return {plausible:priced.length>0,status,warnings};
}
function duplicateIndex(others){const names=new Map(),urls=new Map();for(const x of others){for(const [map,key] of [[names,normalize(x.name)],[urls,safeUrl(x.productUrl||'')]]){if(!key)continue;if(!map.has(key))map.set(key,[]);map.get(key).push(x)}}return {names,urls}}
function indexedMatches(row,index){const name=normalize(row.name),u=safeUrl(row.productUrl||'');return [...new Set([...(index.names.get(name)||[]),...(index.urls.get(u)||[])])].filter(x=>x!==row)}
function duplicates(row,others){return indexedMatches(row,duplicateIndex(others))}
function suggestCategory(name){const found=rules.filter(([,re])=>re.test(normalize(name)));return found.length===1?found[0][0]:''}
function valid(r){return typeof r.name==='string'&&!!r.name.trim()&&Object.hasOwn(categories,r.category)&&(!r.productUrl||!!safeUrl(r.productUrl))}
return {receiptReview,normalize,parse,duplicates,valid,safeUrl,categories,suggestCategory,duplicateIndex,indexedMatches};
});
