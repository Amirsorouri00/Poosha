for(const input of document.querySelectorAll('[data-link]')){
 input.value=new URL('/account/shared/'+input.dataset.link,location.origin).href;
 input.onclick=()=>input.select();
}
async function submitShare(payload,control){
 control.disabled=true;
 try{
  const response=await fetch(location.href,{method:'POST',headers:{'Content-Type':'application/json','X-Poosha-Session':binding},body:JSON.stringify(payload)});
  if(!response.ok)throw Error();
  location.reload();
 }catch{
  document.querySelector('[role=alert]').textContent='تغییر انجام نشد. حساب گیرنده را بررسی کنید و صفحه را تازه کنید.';
  control.disabled=false;
 }
}
const form=document.querySelector('form');
if(form)form.onsubmit=event=>{
 event.preventDefault();
 submitShare({recipient:form.elements.recipient.value.trim(),revision},form.querySelector('button'));
};
for(const button of document.querySelectorAll('[data-revoke]')){
 button.onclick=()=>submitShare({revoke:button.dataset.revoke},button);
}
