(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.PooshaVisionReview=api})(globalThis,function(){'use strict';
const patterns={'':'نامشخص','solid':'ساده','striped':'راه‌راه','checked':'چهارخانه','floral':'گل‌دار','printed':'طرح‌دار','other':'سایر'};
const categories=['top','bottom','shoes','bag','layer','other'];
const validMeta=m=>m&&Object.keys(m).every(k=>['version','pattern'].includes(k))&&m.version===1&&Object.hasOwn(patterns,m.pattern);
const ready=g=>g.selected!==false&&categories.includes(g.category)&&g.name.trim()&&g.image&&(!g.proposed||g.confirmed===true);
function selected(items){return items.filter(ready)}
function canSave(items){const wanted=items.filter(g=>g.selected!==false);return wanted.length>0&&wanted.every(ready)}
function persist(g){const {photoId,box,selected,proposed,confirmed,confidence,pattern,...rest}=g;return {...rest,name:g.name.trim(),visionReview:{version:1,pattern:pattern||''}}}
function referencePreferences(items){const colors={},patternPreferences={};for(const category of new Set(items.map(g=>g.category))){const group=items.filter(g=>g.category===category);const uniqueValue=key=>{const values=[...new Set(group.map(g=>String(g[key]||'').trim()))];return values.length===1?values[0]:''};colors[category]=uniqueValue('color');patternPreferences[category]=uniqueValue('pattern')}return {colors,patternPreferences}}
function validBox(b){return !!b&&['x','y','w','h'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>=0&&b[k]<=1)&&b.w>0&&b.h>0&&b.x+b.w<=1.000000001&&b.y+b.h<=1.000000001}
function validDetections(items){return Array.isArray(items)&&items.length<=100&&items.every(d=>d&&typeof d.name==='string'&&d.name.length>0&&d.name.length<=200&&['',...categories].includes(d.category)&&typeof d.color==='string'&&d.color.length<=100&&Object.hasOwn(patterns,d.pattern)&&(d.confidence===null||typeof d.confidence==='number'&&Number.isFinite(d.confidence)&&d.confidence>=0&&d.confidence<=1)&&validBox(d.box))}
return {patterns,categories,validMeta,ready,selected,canSave,persist,referencePreferences,validDetections,validBox};
});
