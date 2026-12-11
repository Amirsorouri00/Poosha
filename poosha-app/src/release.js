// The recovery build keeps the same wardrobe schema and storage. The static flag
// controls the UI; HTTP(S) receipt commits also read a same-origin policy each time.
// No wardrobe data, receipt text or images are included in this request.
(function(){'use strict';
 const disabled='ورود رسید موقتاً غیرفعال است. پیش‌نویس و کمدت محفوظ است.';
 const unavailable='وضعیت ورود رسید قابل بررسی نیست. پیش‌نویس و کمدت محفوظ است؛ دوباره تلاش کن.';
 function policyError(code,message){const e=Error(message);e.code=code;return e}
 window.PooshaRelease=Object.freeze({receiptIntake:true,
  async requireReceipt(loc=window.location,fetcher=(...args)=>window.fetch(...args)){
   if(!this.receiptIntake)throw policyError('RECEIPT_DISABLED',disabled);
   // Standalone local preview has no host policy. Its bundled flag is authoritative.
   if(!/^https?:$/.test(loc.protocol))return;
   const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
   let policy;try{
    const url=new URL('release-policy.json',loc.href);
    const response=await fetcher(url.href,{method:'GET',mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok)throw Error('Policy unavailable');
    policy=await response.json();
    if(!policy||policy.version!==1||typeof policy.receiptIntake!=='boolean')throw Error('Policy invalid');
   }catch(e){throw policyError('RECEIPT_POLICY',unavailable)}finally{clearTimeout(timer)}
   if(!policy.receiptIntake)throw policyError('RECEIPT_DISABLED',disabled);
  }
 });
})();
