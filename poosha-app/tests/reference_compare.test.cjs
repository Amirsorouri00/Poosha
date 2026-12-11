const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const M=require('../src/model'),A=require('../src/matching'),R=require('../src/recovery');
const html=fs.readFileSync(path.join(__dirname,'../../poosha-preview.html'),'utf8');
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('class App extends React.Component'));
const nodes=x=>x&&typeof x==='object'?[x,...(x.children||[]).flat(Infinity).flatMap(nodes)]:[];
for(const scenario of ['original','swap','missing'])test('saved reference entry: '+scenario,async()=>{
 let App,stored;
 const copy=x=>JSON.parse(JSON.stringify(x));
 class Component{setState(update,done){Object.assign(this.state,typeof update==='function'?update(this.state):update);done?.()}}
 vm.runInNewContext(script,{React:{createElement:(type,props,...children)=>({type,props,children}),Component},
 ReactDOM:{render:el=>{App=el.type}},location:{protocol:'file:'},document:{getElementById:()=>null,activeElement:null},clearTimeout,setTimeout,
 PooshaModel:M,PooshaMatching:A,PooshaCatalog:require('../src/catalog'),PooshaStorage:{save:async next=>{stored=copy(next)}},PooshaRecovery:{validate:next=>R.validate(copy(next))}});
 const app=new App({});app.toast=()=>{};
 const data=M.seed(true);
 const make=(id,category)=>({id,name:id,category,color:'مشکی',occasions:['work'],sample:false,source:'product-text',image:'',brand:'',season:''});
 data.wardrobe=[make('t1','top'),make('t2','top'),make('pants','bottom'),make('shoes','shoes'),make('skip','top')];
 if(scenario==='missing')data.wardrobe=data.wardrobe.filter(g=>g.category!=='shoes');
 const spec=A.persistSpec({...A.draft('برای جلسه کاری',data.wardrobe),locked:[],excluded:[],strictColor:true,colors:{top:'مشکی'}},data.wardrobe);
 data.inspo=[{id:'ref',title:'جلسه کاری',image:'data:image/png;base64,iVBORw0KGgo=',spec}];
 if(scenario!=='missing'){data.look=M.suggest(data.wardrobe,'work',data.prefs);data.saved=[{...data.look,id:'prior'}]}
 data._revision=1;
 const before=copy(data);
 Object.assign(app.state,{ready:true,data,tab:'inspo',inspoMode:'refs'});
 nodes(app.inspo()).find(n=>n.children.includes('مقایسه با کمد من')).props.onClick();
 const rendered=app.modalBody().flatMap(nodes);
 assert(rendered.some(n=>n.type==='img'&&n.props.src===data.inspo[0].image));
 const choices=rendered.filter(n=>n.type==='button'&&n.children[0]?.startsWith?.('ذخیره '));
 if(scenario==='missing'){assert.equal(choices.length,0);assert(rendered.some(n=>n.children.some(t=>typeof t==='string'&&t.includes('ترکیب کامل پیدا نشد'))));assert.deepEqual(Array.from(rendered).filter(n=>n.props?.['data-match-id']).map(n=>n.props['data-match-id']).sort(),A.match(data.wardrobe,spec).alternatives[0].ids.slice().sort());
  rendered.find(n=>n.children.includes('بررسی کاتالوگ برای کفش')).props.onClick();
  assert.equal(app.state.modal.referenceId,'ref');assert.equal(app.state.modal.category,'shoes');
  assert(app.modalBody().flatMap(nodes).some(n=>n.children.some(t=>typeof t==='string'&&t.includes('محصول سازگار و دارای موجودی معتبر در فایل محلی پیدا نشد'))));
  assert.deepEqual(data,before);return}
 assert.equal(choices.length,2);
 const base=A.match(data.wardrobe,spec).alternatives[0].ids;
 choices[scenario==='swap'?1:0].props.onClick();
 await new Promise(resolve=>setImmediate(resolve));
 assert(stored);assert.equal(app.state.tab,'book');assert.equal(stored.saved.length,2);
 assert.deepEqual(stored.inspo,before.inspo);assert.deepEqual(stored.saved[1],before.saved[0]);assert.deepEqual(stored.look,before.look);
 const chosen=stored.saved[0];assert.deepEqual(chosen.matchSpec,spec);assert(M.completeLook(chosen,stored.wardrobe));
 assert.equal(chosen.ids.filter((id,i)=>id!==base[i]).length,scenario==='swap'?1:0);
});
