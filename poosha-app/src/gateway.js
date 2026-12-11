// Server-only keys. No provider or mock inference code in the consumer bundle.
(function(){'use strict';
async function request(path,options={},signal,ms=15000){
 if(signal?.aborted)throw Error('درخواست لغو شد.');
 const c=new AbortController(),abort=()=>c.abort();if(signal)signal.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,ms);
 const account=window.PooshaStorage?.aiContext?.();
 if(account){path='/account'+path;options={...options,headers:{...options.headers,'X-Poosha-Session':account.binding}}}
 try{const r=await fetch(path,{...options,credentials:'same-origin',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:c.signal});const body=await r.json();if(c.signal.aborted)throw Error('درخواست لغو شد یا مهلت آن پایان یافت.');if(!r.ok)throw Error('درخواست مدل ناموفق بود.');return body}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
window.PooshaGateway={
 async status(signal){if(!/^https?:$/.test(location.protocol))return {enabled:false,vision:false};try{return await request('/api/status',{},signal,3000)}catch{return {enabled:false,vision:false}}},
 async style({prompt,wardrobe,prefs,consent,matchSpec,signal}){if(consent!==true)throw Error('رضایت ارسال اطلاعات لازم است.');if(!matchSpec||matchSpec.version!==1)throw Error('محدودیت‌های تأییدشده لازم است.');if(!(await this.status(signal)).enabled)throw Error('مدل متصل غیرفعال است.');const account=window.PooshaStorage?.aiContext?.();const payload=account?{consent:true,prompt,matchSpec,revision:account.revision}:{consent:true,prompt,matchSpec,wardrobe:wardrobe.map(({id,name,category,color,occasions,visionReview})=>({id,name,category,color,occasions,...(matchSpec.patternPreferences&&visionReview?.pattern?{pattern:visionReview.pattern}:{})})),prefs:{styles:prefs.styles,disliked:prefs.disliked}};const result=await request('/api/style',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},signal);if(!Array.isArray(result.ids)||result.source!=='live')throw Error('مدل پاسخ معتبر نداد.');return result},
 async vision(image,consent,signal){if(consent!==true)throw Error('رضایت لازم است');if(!(await this.status(signal)).vision)throw Error('تشخیص متصل غیرفعال است.');const d=await request('/api/vision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,consent:true})},signal);if(d.taxonomyVersion!==1||!Array.isArray(d.detections)||d.source!=='live')throw Error('تشخیص ناموفق');return d}
};})();
