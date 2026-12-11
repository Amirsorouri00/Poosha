import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
let html=read('index.html').replace('<link rel="stylesheet" href="src/style.css">',`<style>${read('src/style.css')}</style>`);
for(const p of ['vendor/react.js','vendor/react-dom.js','src/model.js','src/storage.js','src/catalog.js','src/recovery.js','src/gateway.js','src/vision-review.js','src/intake.js','src/text-intake.js','src/text-intake-ui.js','src/release.js','src/look-share.js','src/matching.js','src/matching-ui.js','src/inspiration.js','src/catalog-ui.js','src/app.js']){let js=read(p);if(p==='src/model.js'){js=js.replace(/image:'assets\/g'\+String\(i\+1\)\.padStart\(2,'0'\)\+'\.webp'/,`image:[${Array.from({length:16},(_,i)=>JSON.stringify('data:image/webp;base64,'+fs.readFileSync('assets/g'+String(i+1).padStart(2,'0')+'.webp').toString('base64'))).join(',')}][i]`)}html=html.replace(`<script src="${p}"></script>`,()=>`<script>${js.replace(/<\/script/gi,'<\\/script')}</script>`)}
fs.writeFileSync('../poosha-preview.html',html);

// Serve this tiny public configuration on the same private origin as the app.
const flag=/receiptIntake:(true|false),/.exec(read('src/release.js'));
if(!flag)throw Error('Missing release flag');
const policy=JSON.stringify({version:1,receiptIntake:flag[1]==='true'})+'\n';
fs.writeFileSync('release-policy.json',policy);
fs.writeFileSync('../release-policy.json',policy);
