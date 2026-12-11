const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const model=require('../src/model');
const review=require('../src/vision-review');
const recovery=require('../src/recovery');

test('editable photo rows require current approval before closet commit and first look save',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../poosha-preview.html'),'utf8');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 class Component{
  constructor(props){this.props=props}
  setState(update,done){
   Object.assign(this.state,typeof update==='function'?update(this.state):update);
   done?.();
  }
 }
 let App;
 const ctx={React:{Component,createElement:(type,props,...children)=>({type,props,children})},
  ReactDOM:{render:el=>{App=el.type}},document:{getElementById:()=>null},window:{},
  PooshaModel:model,PooshaVisionReview:review,PooshaRecovery:recovery,PooshaCatalog:{},PooshaStorage:{}};
 for(const marker of ['class Intake extends','class App extends']){
  vm.runInNewContext(scripts.find(s=>s.includes(marker)),ctx);
 }
 const app=new App({});
 app.state.data=model.seed(true);app.state.ready=true;
 app.writeCandidate=async state=>{const stored=JSON.parse(JSON.stringify(state));recovery.validate(stored);app.state.data=stored};
 app.toast=()=>{};app.board=()=>null;
 app.goto=tab=>{app.state.tab=tab};
 app.change=(edit,done)=>{app.state.data=edit(app.state.data);done()};
 const intake=new ctx.window.PooshaIntake({guided:true,onSave:items=>app.commitIntake(items)});
 intake.state.items=['top','bottom','shoes'].map((category,i)=>({
  id:'piece'+i,name:'لباس '+i,category:'',image:'assets/g01.webp',source:'manual',sample:false,
  selected:true,brand:'',color:'',season:'',occasions:['daily'],pattern:'',photoId:'photo'+i
 }));
 function nodes(el){return !el||typeof el!=='object'?[]:[el,...(el.children||[]).flat(Infinity).flatMap(nodes)]}
 function button(label){return nodes(intake.render()).find(el=>el.type==='button'&&el.children.includes(label))}
 const submit=()=>button('ذخیره لباس‌ها در کمد');
 for(const [i,category] of ['top','bottom','shoes'].entries()){
  assert.equal(nodes(intake.render()).filter(el=>el.type==='article').length,1);
  assert(submit().props.disabled);
  intake.edit('piece'+i,'category',category);
  button('تأیید این لباس').props.onClick();
 }
 assert.equal(submit().props.disabled,false);
 intake.edit('piece2','color','مشکی');
 assert(submit().props.disabled);
 button('تأیید این لباس').props.onClick();
 await submit().props.onClick();
 assert.equal(app.state.tab,'closet');assert.equal(app.state.data.wardrobe.length,3);
 nodes(app.firstOutfitGuide()).find(el=>el.children.includes('ذخیره در لوک‌بوک')).props.onClick();
 const state=app.state.data;
 assert.equal(app.state.tab,'book');assert.equal(state.saved.length,1);
 assert(model.completeLook(state.saved[0],state.wardrobe));recovery.validate(state);
});
