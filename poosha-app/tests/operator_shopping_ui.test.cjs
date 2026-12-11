const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const M=require('../src/model'),C=require('../src/catalog'),A=require('../src/matching');
test('built missing-piece screen opens listing or chooses a compatible owned garment',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../poosha-preview.html'),'utf8');
 const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('class App extends React.Component'));
 let App;
 vm.runInNewContext(script,{React:{createElement:(type,props,...children)=>({type,props,children}),Component:class{}},
 ReactDOM:{render:el=>{App=el.type}},document:{getElementById:()=>null},PooshaModel:M,PooshaStorage:{},PooshaRecovery:{},PooshaCatalog:C,PooshaMatching:A});
 const app=new App({});app.state.data=M.seed(true);let opened;
 app.modal=(type,p)=>{opened={type,...p};app.state.modal=opened};
 const walk=e=>!e||typeof e!=='object'?[]:[e,...(e.children||[]).flat(Infinity).flatMap(walk)];
 const entry=walk(app.firstOutfitGuide()).find(n=>n.children.includes('پیشنهاد خرید '+M.categories.top));entry.props.onClick();
 const {listing,...fixture}=require('../samples/operator-feed.json').products[0];
 const raw={...fixture,observedAt:new Date(Date.now()-60000).toISOString(),expiresAt:new Date(Date.now()+60000).toISOString()};
 const p=C.parse(JSON.stringify([raw]),'json')[0].product;
 app.state.merchantFeed={merchants:[p.merchantId],products:[p]};
 const view=()=>app.modalBody().flatMap(walk);
 const link=view().find(n=>n.type==='a'&&n.children.includes('باز کردن آگهی نمونه'));
 assert.equal(link.props.href,'/api/merchant-listing/'+p.id);
 const text=JSON.stringify(view());for(const value of [p.name,p.source,p.expiresAt,C.priceLabel(p)])assert(text.includes(value));
 const owned={...M.seed().wardrobe.find(g=>g.category==='top'),occasions:['daily']};
 app.state.data.wardrobe.push(owned);
 view().find(n=>n.children.includes('استفاده از '+owned.name)).props.onClick();
 assert.equal(opened.type,'matching');assert(opened.spec.locked.includes(owned.id));
});
