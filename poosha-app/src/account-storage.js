(function(){
 let revision=null;
 const binding=document.querySelector('meta[name="account-binding"]').content;
 async function request(path,payload){
  const headers={'X-Poosha-Session':binding};
  const options={headers,cache:'no-store',credentials:'same-origin'};
  if(payload!==undefined){
   headers['Content-Type']='application/json';
   options.method='POST';
   options.body=JSON.stringify(payload);
  }
  const response=await fetch('/account/'+path,options);
  if(response.status===401){location.replace('/account/');throw Error('Session expired')}
  if(response.status===409){const e=Error('Concurrent wardrobe change');e.code='CONFLICT';throw e}
  if(!response.ok)throw Error('Account storage unavailable');
  return response.json();
 }
 window.PooshaStorage={
  privateSharing:true,
  exportAccount:()=>request("export"),
  backupSnapshot:()=>request("state"),
  deleteAccount:(password,confirmation)=>request("delete",{password,confirmation}),
  tryonStatus:()=>request("api/tryon"),
  tryon:(garmentId,person,consent)=>request("api/tryon",{garmentId,person,consent,revision}),
  newWardrobe:()=>PooshaModel.seed(true),
  aiContext:()=>({binding,revision}),
  load:async()=>{const state=await request('state');revision=state?._revision??null;return state},
  save:async(state,expected)=>{PooshaRecovery.validate(state);await request('state',{state,expected});revision=state._revision}
 };
 document.getElementById('account-exit').onclick=async()=>{
  try{await request('logout',{});location.replace('/account/')}
  catch{alert('خروج انجام نشد؛ دوباره تلاش کنید.')}
 };
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
})();
