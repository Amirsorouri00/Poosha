export const modelURL='https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf';
const checksum='9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031';
const slots=['top','bottom','shoes'];
export function prepare(model, data, request){
 const occasion=model.infer(request);
 const allowed=data.wardrobe.filter(g=>!data.prefs.disliked?.includes(g.id)&&(!g.occasions?.length||g.occasions.includes(occasion)));
 const options=[];
 for(let i=0;i<6;i++){
  const look=model.suggest(allowed,occasion,data.prefs,i);
  if(!model.sufficient(look.ids,allowed)||options.some(x=>JSON.stringify(x.ids)===JSON.stringify(look.ids)))continue;
  options.push(look);
 }
 if(!options.length)throw Error('برای این موقعیت، بالاتنه، پایین‌تنه و کفش سازگار لازم است.');
 const descriptions=options.map((o,i)=>[i+1,o.ids.map(id=>{const g=allowed.find(x=>x.id===id);return [g.name.slice(0,48),g.color.slice(0,24),g.category]})]);
 const clean=s=>s.replaceAll('<|','').replaceAll('|>','');
 const prompt='<|im_start|>system\nChoose the outfit that best fits the Persian request. Output only its number.<|im_end|>\n<|im_start|>user\n'+clean(request.slice(0,320))+'\n'+clean(JSON.stringify(descriptions))+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
 return {options,prompt,grammar:'root ::= '+options.map((_,i)=>JSON.stringify(String(i+1))).join(' | ')};
}
export function resolve(text,plan,data){
 if(!/^[1-6]$/.test(text.trim()))throw Error('انتخاب مدل معتبر نبود.');
 const look=plan.options[Number(text.trim())-1];
 const pieces=look?.ids.map(id=>data.wardrobe.find(g=>g.id===id));
 if(!pieces||pieces.some(g=>!g||data.prefs.disliked?.includes(g.id)||(g.occasions?.length&&!g.occasions.includes(look.occasion)))||!slots.every(c=>pieces.some(g=>g.category===c)))throw Error('ترکیب با کمد فعلی سازگار نیست.');
 return {...look,title:'انتخاب مدل روی دستگاه',source:'on-device-qwen3'};
}
export async function run(file,plan,status){
 if(!file){
  status('در حال دانلود وزن عمومی مدل (۶۳۹ مگابایت)…');
  const cache=await globalThis.caches?.open('poosha-public-qwen3-q8-v1').catch(()=>null);
  let response=await cache?.match(modelURL);
  if(!response){
   response=await fetch(modelURL,{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('دانلود مدل ناموفق بود؛ فایل رسمی را دستی انتخاب کن.');
  }
  file=await response.blob();
  if(file.size===639446688&&cache&&!await cache.match(modelURL))await cache.put(modelURL,new Response(file)).catch(()=>{});
 }
 if(!file||file.size!==639446688)throw Error('فایل وزن رسمی Q8_0 را انتخاب کن.');
 status('در حال بررسی فایل مدل…');
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==checksum)throw Error('فایل مدل با نسخه رسمی مطابقت ندارد.');
 const {Wllama}=await import('/device/runtime.js');
 const engine=new Wllama({default:'/device/wllama.wasm'},{logger:{debug(){},log(){},warn(){},error(){}}});
 engine.setCompat(null);
 try{
  status('در حال اجرای مدل روی این دستگاه…');
  await engine.loadModel([file],{n_ctx:2048,n_parallel:1,n_threads:1,n_gpu_layers:0,rpc_workers:0});
  const response=await engine.createCompletion({prompt:plan.prompt,grammar:plan.grammar,temperature:0,max_tokens:4,stream:false});
  return response.choices[0].text;
 }finally{if(engine.isModelLoaded())await engine.exit()}
}
