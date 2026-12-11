const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const M=require('../src/model');
const {validate}=require('../src/recovery');

test('first outfit guide follows actual closet categories and saves owned pieces',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../poosha-preview.html'),'utf8');
 const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('class App extends React.Component'));
 let App;
 const createElement=(type,props,...children)=>({type,props,children});
 vm.runInNewContext(script,{
  React:{createElement,Component:class{}},ReactDOM:{render:el=>{App=el.type}},
  document:{getElementById:()=>null},PooshaModel:M,PooshaStorage:{},PooshaRecovery:{},PooshaCatalog:{}
 });
 const app=new App({});
 let opened,tab;
 app.modal=t=>{opened=t};
 app.goto=t=>{tab=t};
 app.setState=updates=>Object.assign(app.state,updates);
 app.toast=()=>{};
 app.board=()=>null;
 app.change=(update,done)=>{app.state.data=update(app.state.data);done()};
 app.state.data=M.seed(true);
 const guide=()=>app.firstOutfitGuide();
 const text=()=>JSON.stringify(guide());
 for(const [i,c] of ['bag','top','bottom','shoes'].entries()){
  assert.match(text(),/افزودن لباس/);
  guide().children.find(child=>child?.type==='button').props.onClick();
  assert.equal(opened,'intake');
  guide().children.find(child=>child?.children?.includes('روش‌های دیگر افزودن لباس')).props.onClick();
  assert.equal(opened,'add');
  app.state.data.wardrobe.push({id:'owned'+i,name:'لباس '+i,category:c,color:'',occasions:[],image:'',sample:false,source:'product-text',brand:'',season:''});
 }
 const save=guide().children.find(child=>child?.children?.includes('ذخیره در لوک‌بوک'));
 save.props.onClick();
 assert.equal(tab,'book');
 const state=app.state.data;
 assert.equal(state.saved.length,1);
 assert(M.completeLook(state.saved[0],state.wardrobe));
 assert(state.saved[0].ids.every(id=>id.startsWith('owned')));
 validate(state);
 assert.equal(guide(),null);
});
