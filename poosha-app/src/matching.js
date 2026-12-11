(function(root,factory){const api=factory(typeof module==='object'?require('./model.js'):root.PooshaModel);if(typeof module==='object')module.exports=api;else root.PooshaMatching=api})(typeof window==='object'?window:globalThis,function(M){'use strict';
const patternValues=['solid','striped','checked','floral','printed','other'];
const core=['top','bottom','shoes'],cats=Object.keys(M.categories),colors=['کرم','سفید','مشکی','بژ','تاوپ','قهوه‌ای','آبی تیره','سرمه‌ای','آبی روشن','زیتونی','زرشکی','زغالی','قرمز','سبز','خاکستری'];
const norm=s=>String(s||'').normalize('NFKC').replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const equal=(a,b)=>norm(a)===norm(b);
const neutral=c=>['کرم','سفید','مشکی','بژ','تاوپ','قهوه‌ای','زغالی','خاکستری'].some(x=>equal(x,c));
// Suggestions are deliberately conservative. Negative or ambiguous clauses are
// not fed into the positive attribute/occasion parser. Only unambiguous, known
// single-garment negatives propose exclusions; the user sees and confirms them.
const terms={top:['شومیز','پیراهن','بافت','تیشرت','تی شرت','بالاتنه'],bottom:['شلوار جین','شلوار','جین','دامن','پایین تنه'],shoes:['کفش','کتانی','لوفر'],bag:['کیف'],layer:['کت','بارانی','مانتو','رویه']};
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const boundary=t=>new RegExp('(?:^|\\s)'+esc(t)+'(?=\\s|$)');
const aliases=[...colors.map(c=>[norm(c),c]),['سورمه ای','سرمه‌ای'],['سرمه ای','سرمه‌ای'],['سرمه ایی','سرمه‌ای']].sort((a,b)=>b[0].length-a[0].length);
const categoryTerms=Object.entries(terms).flatMap(([cat,ts])=>ts.map(t=>[norm(t),cat])).sort((a,b)=>b[0].length-a[0].length);
function findTerm(t){for(const [word,cat] of categoryTerms){const m=boundary(word).exec(t);if(m){const rest=t.slice(m.index+m[0].length).trim();const color=aliases.find(([a])=>rest===a||rest.startsWith(a+' '));return {word,cat,color:color?.[1],rest,matchedColor:color?.[0]||''}}}return null}
const negativeMarker=/(?:^|\s)(?:نه|بدون|نمی\s*خوام|نمی\s*خواهم|نمی\s*خواد|نمی\s*خواستم|نمی\s*خوامش|نمی\s*پوشم|نمی\s*پوشمشان|نخواهم|نخواستم|دوست ندارم|نپسندم|نمی\s*پسندم|ندارم|نداشته باشه|نداشته باشد|نباشه|نباشد|نباید|نشه|نشود|نیست|نپوشم|نپوش|نذار|نگذار|حذف|غیر از|به جز|بجز|ممنوع|no|without|not)(?=\s|$)/;
const ambiguity=/(?:^|\s)(?:یا|شاید|اگر|ترجیحا|ترجیحاً|مثلا|مثلاً|نه تنها|نه فقط|or|maybe)(?=\s|$)/;
function draft(text,wardrobe=[]){const attrs={},required=[...core],excluded=new Set(),reviewNotes=[],positive=[];
 const clauses=(String(text||'').match(/[^؛;،,.\n!?؟]+[?؟]?/g)||[]).filter(x=>norm(x));
 const bareNegation=x=>/^(?:نه|بدون|نمی\s*خوام|نمی\s*خواهم|دوست ندارم|نباشه|نباشد|نپوشم|نپوش|غیر از|به جز|بجز|ممنوع|no|without|not)$/.test(norm(x));
 const uncertainNeighbors=new Set();clauses.forEach((x,i)=>{if(bareNegation(x)){for(const j of [i-1,i,i+1])if(j>=0&&j<clauses.length)uncertainNeighbors.add(j)}});
 for(const [i,raw] of clauses.entries()){const question=/[?؟]$/.test(raw.trim());const t=norm(raw.replace(/[?؟]$/,''));if(!t)continue;
  if(uncertainNeighbors.has(i)){reviewNotes.push({kind:'ambiguous',text:raw.trim(),message:'نفی جداشده با نشانه‌گذاری ممکن است به این عبارت مربوط باشد؛ پیش از تأیید، قفل، حذف و رنگ را دستی بررسی کن.'});continue;}
  if(question||negativeMarker.test(t)||ambiguity.test(t)){
   // Only a single, syntactically clear target is auto-suggested. Complex scope
   // (especially a conjunction or an alternative) needs manual confirmation.
   const target=t.match(/^(?:بدون|نه|غیر از|به جز|بجز)\s+(.+)$/)?.[1]||t.match(/^(.+?)\s+(?:نه|نمی\s*خوام|نمی\s*خواهم|دوست ندارم|نمی\s*پوشم|نباشه|نباشد|نپوشم|نپوش|ممنوع)$/)?.[1];
   const m=target&&findTerm(target);const clear=m&&!question&& !ambiguity.test(t)&& !/(?:^|\s)و(?=\s|$)/.test(target)&& (target===m.word||target===m.word+' '+m.matchedColor&&!!m.matchedColor);
   if(clear){const nameWord=m.word==='شلوار جین'?'جین':m.word;const generic=['بالاتنه','پایین تنه','کفش','کیف','رویه','شلوار'].includes(nameWord);
    const hits=wardrobe.filter(g=>g.category===m.cat&&(generic&&nameWord!=='شلوار'||boundary(nameWord).test(norm(g.name)))&&(!m.color||equal(g.color,m.color)));
    hits.forEach(g=>excluded.add(g.id));reviewNotes.push({kind:'negative',text:raw.trim(),message:hits.length?'این عبارت به‌عنوان حذف پیشنهاد شد؛ '+hits.map(g=>g.name).join('، ')+' را در فهرست حذف بررسی کن.':'برای عبارت منفی لباس منطبق پیدا نشد؛ موارد حذف را دستی بررسی کن.'});
   }else reviewNotes.push({kind:'ambiguous',text:raw.trim(),message:'دامنه نفی یا انتخاب مشخص نیست. هیچ الزام مثبتی از این عبارت اعمال نشد؛ موارد موردنظر را دستی در رنگ، موقعیت، قفل و حذف مشخص و تأیید کن.'});
   continue;
  }
  positive.push(t);for(const part of t.split(/\s+و\s+/)){const m=findTerm(part);if(!m)continue;if(!required.includes(m.cat))required.push(m.cat);if(m.color)attrs[m.cat]=m.color;}
 }
 return {occasion:M.infer(positive.join(' ')),required,colors:attrs,locked:[],excluded:[...excluded],strictColor:false,allowUnknown:false,reviewNotes};
}
function prepare(wardrobe,spec){const errors=[],byId=new Map(wardrobe.map(g=>[g.id,g])),required=[...new Set([...core,...(spec.required||[])])];const locked=[...new Set(spec.locked||[])],excluded=new Set(spec.excluded||[]),locks=new Map();if(!Object.hasOwn(M.occasions,spec.occasion))errors.push('موقعیت معتبر نیست.');if(required.some(c=>!cats.includes(c)))errors.push('دسته‌بندی معتبر نیست.');for(const id of locked){const g=byId.get(id);if(!g){const label=(spec.lockLabels||[]).find(x=>x.id===id);errors.push('لباس قفل‌شده دیگر در کمد نیست: '+(label?.name||id));continue}if(excluded.has(id))errors.push('یک لباس هم قفل و هم حذف شده است: '+g.name);if(locks.has(g.category))errors.push('دو لباس در یک دسته قفل شده‌اند: '+M.categories[g.category]);locks.set(g.category,id);if(!required.includes(g.category))required.push(g.category)}
 const desired=c=>norm(spec.colors?.[c]);const fits=g=>!excluded.has(g.id)&&(g.occasions?.includes(spec.occasion)||(spec.allowUnknown&&!(g.occasions||[]).length))&&(!spec.strictColor||!desired(g.category)||equal(g.color,desired(g.category)));
 for(const id of locked){const g=byId.get(id);if(g&&!fits(g))errors.push('لباس قفل‌شده با محدودیت موقعیت، رنگ یا حذف سازگار نیست: '+g.name)}
 const pattern=c=>spec.patternPreferences?.[c]||'';
 const score=g=>(pattern(g.category)&&g.visionReview?.pattern===pattern(g.category)?6:0)+(desired(g.category)&&equal(g.color,desired(g.category))?10:0)+(g.occasions?.includes(spec.occasion)?4:0)+(neutral(g.color)?1:0);
 const choices=Object.fromEntries(required.map(c=>[c,wardrobe.filter(g=>g.category===c&&fits(g)&&(!locks.has(c)||locks.get(c)===g.id)).sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))]));
 return {errors,required,choices,locks,byId,score,desired,pattern,excluded};}
function describe(ids,p,spec){const garments=ids.map(id=>p.byId.get(id)).filter(Boolean);const missing=p.required.filter(c=>!garments.some(g=>g.category===c));const reasons=garments.map(g=>({id:g.id,text:[p.locks.get(g.category)===g.id?'قفل‌شده توسط تو':null,g.occasions?.includes(spec.occasion)?'مناسب '+M.occasions[spec.occasion]:'موقعیت این لباس هنوز مشخص نیست',p.desired(g.category)?equal(g.color,p.desired(g.category))?'رنگ مطابق مرجع':'رنگ متفاوت از مرجع'+(g.color?' ('+g.color+')':' (نامشخص)'):null,p.pattern(g.category)?g.visionReview?.pattern===p.pattern(g.category)?'طرح مطابق مرجع':'طرح متفاوت یا نامشخص (ترجیح، نه الزام)':null].filter(Boolean).join(' · ')}));return {ids,missing,reasons,complete:!missing.length,score:garments.reduce((s,g)=>s+p.score(g),0)};}
function match(wardrobe,spec){const p=prepare(wardrobe,spec);if(p.errors.length)return {errors:p.errors,alternatives:[],missing:[]};let beam=[{ids:[],score:0}];for(const c of p.required){const opts=p.choices[c];if(!opts.length)continue;const next=[];for(const b of beam)for(const g of opts){const prev=b.ids.map(id=>p.byId.get(id));const harmony=prev.filter(x=>neutral(x.color)||neutral(g.color)||equal(x.color,g.color)).length;next.push({ids:[...b.ids,g.id],score:b.score+p.score(g)+harmony*.25})}next.sort((a,b)=>b.score-a.score||a.ids.join(',').localeCompare(b.ids.join(',')));beam=next.slice(0,12)}const alternatives=beam.slice(0,3).map(b=>describe(b.ids,p,spec));return {errors:[],alternatives,missing:alternatives[0]?.missing||p.required};}
function check(wardrobe,spec,ids){const p=prepare(wardrobe,spec);if(p.errors.length)return {errors:p.errors};if(new Set(ids).size!==ids.length||ids.some(id=>!p.byId.has(id)||!p.choices[p.byId.get(id).category]?.some(g=>g.id===id))||new Set(ids.map(id=>p.byId.get(id).category)).size!==ids.length||[...p.locks.values()].some(id=>!ids.includes(id)))return {errors:['ترکیب با محدودیت‌های تأییدشده سازگار نیست. دوباره تطبیق بده.']};return {...describe(ids,p,spec),errors:[]};}
function replacements(wardrobe,spec,ids,id){const p=prepare(wardrobe,spec),g=p.byId.get(id);if(!g||p.errors.length||check(wardrobe,spec,ids).errors.length||p.locks.has(g.category)||!ids.includes(id))return [];return (p.choices[g.category]||[]).filter(x=>x.id!==id&&!ids.includes(x.id));}
function compareSample(catalog,spec,missing){return catalog.filter(g=>g.fictional===true&&missing.includes(g.category)).map(g=>({garment:g,colorMatch:!spec.colors?.[g.category]||equal(g.color,spec.colors[g.category]),occasionMatch:g.occasions?.includes(spec.occasion)===true}));}
function persistSpec(spec,wardrobe){return {version:1,occasion:spec.occasion,required:[...new Set([...core,...spec.required,...spec.locked.map(id=>wardrobe.find(g=>g.id===id)?.category).filter(Boolean)])],colors:Object.fromEntries(Object.entries(spec.colors).filter(([c,v])=>cats.includes(c)&&typeof v==='string')),...(Object.entries(spec.patternPreferences||{}).some(([c,v])=>cats.includes(c)&&patternValues.includes(v))?{patternPreferences:Object.fromEntries(Object.entries(spec.patternPreferences).filter(([c,v])=>cats.includes(c)&&patternValues.includes(v)))}:{}),locked:[...spec.locked],excluded:[...spec.excluded],strictColor:!!spec.strictColor,allowUnknown:!!spec.allowUnknown,lockLabels:spec.locked.map(id=>{const g=wardrobe.find(g=>g.id===id);const old=(spec.lockLabels||[]).find(x=>x.id===id);return {id,name:g?.name||old?.name||id,category:g?.category||old?.category||'other'}})}}
return {core,colors,norm,draft,prepare,match,check,replacements,compareSample,persistSpec};});
