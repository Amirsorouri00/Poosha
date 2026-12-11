(function(root,factory){const m=factory();if(typeof module==='object')module.exports=m;else root.PooshaModel=m})(typeof window==='object'?window:globalThis,function(){
const categories={top:'بالاتنه',bottom:'پایین‌تنه',shoes:'کفش',bag:'کیف',layer:'رویه',other:'سایر'};
const occasions={daily:'روزمره',work:'محل کار',party:'مهمانی',gym:'ورزش',cafe:'کافه',travel:'سفر'};
const rows=[['بافت یقه‌گرد','top','کرم','daily,work,cafe,travel'],['شلوار پارچه‌ای','bottom','تاوپ','daily,work,party,cafe'],['لوفر چرمی','shoes','مشکی','daily,work,cafe,party'],['کیف دوشی چرم','bag','قهوه‌ای','daily,work,cafe,travel'],['پیراهن سفید','top','سفید','daily,work,party,cafe'],['جین راسته','bottom','آبی تیره','daily,cafe,travel'],['کتانی سفید','shoes','سفید','daily,cafe,gym,travel'],['کیف کراس‌بادی','bag','مشکی','daily,party,cafe,travel'],['کت مشکی','layer','مشکی','work,party,cafe'],['بارانی بژ','layer','بژ','daily,work,travel'],['دامن میدی','bottom','زغالی','work,party,cafe'],['شومیز زیتونی','top','زیتونی','work,party,cafe'],['بافت زرشکی','top','زرشکی','daily,cafe,travel'],['کفش پاشنه‌دار','shoes','مشکی','party,work'],['شلوار لینن','bottom','بژ','daily,cafe,travel'],['پیراهن راه‌راه','top','آبی روشن','daily,work,cafe']];
const all=rows.map((r,i)=>({id:'g'+String(i+1).padStart(2,'0'),name:r[0],category:r[1],color:r[2],occasions:r[3].split(','),image:'assets/g'+String(i+1).padStart(2,'0')+'.webp',sample:true,brand:'',season:'همه فصل‌ها'}));
const closet=all.slice(0,13);const catalog=all.slice(13).map((g,i)=>({...g,id:'c'+(i+1),price:[1890000,2450000,1690000][i],brand:'آتلیه نمونه',fictional:true}));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fromDate=s=>new Date(s+'T12:00:00');
const fmt=(s,opts={day:'numeric',month:'long'})=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',opts).format(typeof s==='string'?fromDate(s):s);
const lookup=(state,id)=>state.wardrobe.find(g=>g.id===id);
const validIds=(ids,wardrobe)=>[...new Set(ids)].filter(id=>wardrobe.some(g=>g.id===id));
const sufficient=(ids,wardrobe)=>['top','bottom','shoes'].every(c=>ids.some(id=>wardrobe.find(g=>g.id===id)?.category===c));
function suggest(wardrobe,occasion='daily',prefs={},variant=0,anchor){const pick=c=>{let choices=wardrobe.filter(g=>g.category===c);if(!choices.length)return;const pinned=choices.find(g=>g.id===anchor);if(pinned)return pinned.id;const disliked=prefs.disliked||[];choices=choices.map((g,i)=>({g,i,score:(g.occasions?.includes(occasion)?5:0)+(prefs.styles?.includes('مینیمال')&&['کرم','سفید','مشکی','بژ','تاوپ'].includes(g.color)?2:0)+(prefs.styles?.includes('رنگی')&&['زرشکی','زیتونی','آبی روشن'].includes(g.color)?3:0)-(disliked.includes(g.id)?20:0)})).sort((a,b)=>b.score-a.score||a.i-b.i);const eligible=choices.filter(x=>x.score>=choices[0].score-4);return eligible[(Math.abs(variant)%eligible.length)].g.id};const ids=['top','bottom','shoes','bag','layer'].map(pick).filter(Boolean);if(anchor&&!ids.includes(anchor)&&wardrobe.some(g=>g.id===anchor))ids.push(anchor);return {id:uid(),ids,occasion,title:{daily:'سادگیِ هر روز',work:'یک روز حرفه‌ای',party:'قرار شبانه',gym:'راحت و پرتحرک',cafe:'بعدازظهر کافه',travel:'در مسیر'}[occasion]||'استایل شخصی',anchor:anchor||null}}
function seed(empty=false){let wardrobe=empty?[]:closet.map(g=>({...g}));let prefs={name:'نیلوفر',styles:['مینیمال','کلاسیک'],disliked:[],budget:'',activities:''};return {version:1,wardrobe,prefs,look:suggest(wardrobe,'daily',prefs),saved:[],collections:[],plan:[],trips:[],wishlist:[],inspo:[],sample:!empty}}
const matching=()=>typeof module==='object'?require('./matching.js'):globalThis.PooshaMatching;
function completeLook(look,wardrobe){if(!sufficient(look.ids,wardrobe)||look.ids.some(id=>!wardrobe.some(g=>g.id===id)))return false;if(!look.matchSpec)return true;const r=matching().check(wardrobe,look.matchSpec,look.ids);return !!r.complete&&!r.errors.length}
function swap(look,oldId,newId,wardrobe){if(look.matchSpec&&(!completeLook(look,wardrobe)||!matching().replacements(wardrobe,look.matchSpec,look.ids,oldId).some(g=>g.id===newId)))return look;const old=wardrobe.find(g=>g.id===oldId),replacement=wardrobe.find(g=>g.id===newId);if(!old||!replacement||old.category!==replacement.category||!look.ids.includes(oldId)||look.anchor===oldId)return look;return {...look,id:uid(),ids:look.ids.map(id=>id===oldId?newId:id),...(look.source==='connected'?{source:look.matchSpec?'local-matching':'local-edit'}:{})}}
const same=(a,b)=>a.ids.join(',')===b.ids.join(',')&&JSON.stringify(a.matchSpec||null)===JSON.stringify(b.matchSpec||null);
function saveLook(state,look){if(!completeLook(look,state.wardrobe))return state;if(state.saved.some(x=>same(x,look)))return state;return {...state,saved:[{...look,id:uid()},...state.saved]}}
function schedule(state,look,date,worn=false){if(!completeLook(look,state.wardrobe)||!/^\d{4}-\d{2}-\d{2}$/.test(date))return state;let existing=state.plan.find(x=>x.date===date&&same(x,look));if(existing)return {...state,plan:state.plan.map(x=>x.id===existing.id?{...x,worn:x.worn||worn}:x)};return {...state,plan:[...state.plan,{...look,id:uid(),date,worn}]}}
function reschedule(state,id,date,today=dateKey()){
 const entry=state.plan.find(p=>p.id===id);
 if(!entry||!/^\d{4}-\d{2}-\d{2}$/.test(date)||dateKey(fromDate(date))!==date)
  throw Error('تاریخ معتبر انتخاب کن.');
 if(entry.worn&&date>today)throw Error('ابتدا ثبت پوشیدن را لغو کن.');
 if(state.plan.some(p=>p.id!==id&&p.date===date&&same(p,entry)))
  throw Error('این استایل در روز انتخاب‌شده برنامه دارد.');
 return {...state,plan:state.plan.map(p=>p.id===id?{...p,date}:p)};
}
function recentWear(state,today=dateKey()){
 const start=fromDate(today);start.setDate(start.getDate()-6);
 const first=dateKey(start);
 return state.plan.filter(p=>p.worn&&p.date>=first&&p.date<=today)
  .map(p=>({...p,garments:p.ids.map(id=>lookup(state,id)).filter(Boolean)}))
  .sort((a,b)=>b.date.localeCompare(a.date));
}
function removeGarment(state,id){const wardrobe=state.wardrobe.filter(g=>g.id!==id);const clean=x=>({...x,ids:x.ids.filter(y=>y!==id),anchor:x.anchor===id?null:x.anchor});return {...state,wardrobe,look:clean(state.look),saved:state.saved.map(clean),plan:state.plan.map(clean),trips:state.trips.map(t=>({...t,looks:t.looks.map(clean),packed:t.packed.filter(x=>x!==id)}))}}
function infer(text){if(/ورزش|باشگاه|gym|تمرین/.test(text))return'gym';if(/مهمانی|مهمونی|عروسی|شب|party|تولد/.test(text))return'party';if(/کار|جلسه|اداری|office|work|مصاحبه/.test(text))return'work';if(/کافه|دوست|cafe/.test(text))return'cafe';if(/سفر|مسافرت|travel/.test(text))return'travel';return'daily'}
function monthDays(anchor){let d=fromDate(anchor),f=new Intl.DateTimeFormat('en-US-u-ca-persian',{day:'numeric',month:'numeric',year:'numeric'});const parts=x=>Object.fromEntries(f.formatToParts(x).map(p=>[p.type,p.value]));const p=parts(d);while(parts(d).day!=='1')d.setDate(d.getDate()-1);const start=dateKey(d),offset=(d.getDay()+1)%7,days=Array(offset).fill(null);while(parts(d).month===p.month){days.push({key:dateKey(d),day:Number(parts(d).day)});d.setDate(d.getDate()+1)}return {start,next:dateKey(d),days,label:fmt(start,{month:'long',year:'numeric'})}}
const packing=t=>[...new Set(t.looks.flatMap(l=>l.ids))];
function trip(state,destination,start,end,activity){let count=Math.round((fromDate(end)-fromDate(start))/86400000)+1;if(!destination.trim()||!Number.isFinite(count)||count<1||count>366)return null;return {id:uid(),destination,start,end,activity,looks:Array.from({length:count},(_,i)=>{let d=fromDate(start);d.setDate(d.getDate()+i);return {...suggest(state.wardrobe,activity,state.prefs,i),date:dateKey(d)}}),packed:[]}}
function multiTrip(state,stops){if(!Array.isArray(stops)||!stops.length)return null;const looks=[];for(const stop of stops){const acts=stop.activities?.length?stop.activities:[stop.activity||'travel'];for(const act of acts){const t=trip(state,stop.destination,stop.start,stop.end,act);if(!t||!t.looks.every(l=>sufficient(l.ids,state.wardrobe)))return null;looks.push(...t.looks.map(l=>({...l,destination:stop.destination})))}}return {id:uid(),destination:stops.map(s=>s.destination).join('، '),start:stops.map(s=>s.start).sort()[0],end:stops.map(s=>s.end).sort().at(-1),stops,looks,packed:[]}}
function wearStats(state,month){const m=monthDays(month),dates=new Set(m.days.filter(Boolean).map(d=>d.key));return state.wardrobe.map(g=>({...g,count:state.plan.filter(p=>p.worn&&dates.has(p.date)&&p.ids.includes(g.id)).length})).sort((a,b)=>b.count-a.count)}
function searchText(value){
 return String(value??'').normalize('NFKC').toLowerCase()
  .replace(/[يى]/g,'ی').replace(/ك/g,'ک')
  .replace(/[\u0640\u064b-\u065f\u0670]/g,'')
  .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0))
  .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660))
  .replace(/[\s\u200c\u200d]+/g,' ').trim();
}
function garmentMatches(g,query){
 const text=searchText([g.name,g.color,g.brand,categories[g.category]].join(' '));
 return searchText(query).split(' ').every(word=>text.includes(word));
}
function catalogMatches(catalog,garment,mode='all',query=''){return catalog.filter(g=>(!garment||mode==='all'||(mode==='similar'?g.category===garment.category:g.category!==garment.category))&&garmentMatches(g,query)).sort((a,b)=>Number(b.color===garment?.color)-Number(a.color===garment?.color))}
return {garmentMatches,categories,occasions,closet,catalog,uid,dateKey,fromDate,fmt,lookup,validIds,sufficient,completeLook,suggest,seed,swap,same,saveLook,schedule,reschedule,recentWear,removeGarment,infer,monthDays,packing,trip,multiTrip,wearStats,catalogMatches};});
