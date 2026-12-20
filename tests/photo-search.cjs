const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const source=fs.readFileSync(require('node:path').join(__dirname,'../rev8.js'),'utf8');
const start=source.indexOf('// Local visual comparison v2:');
const end=source.indexOf('function openPhotoFinder',start);
const context=vm.createContext({Image,document:{createElement:()=>createCanvas(32,32)},Float32Array,Map,Math,Promise,Error,Infinity});
vm.runInContext(source.slice(start,end)+';globalThis.api={imageFeatures,featureDistance};',context);
const {imageFeatures,featureDistance}=context.api;
function fixture(scale=1,background='#ded8cf',wrong=false){
 const c=createCanvas(160,160),x=c.getContext('2d');x.fillStyle=background;x.fillRect(0,0,160,160);
 x.translate(80,80);x.scale(scale,scale);x.translate(-80,-80);
 // Same palette in two clearly different spatial arrangements.
 x.fillStyle='#b32825';x.fillRect(45,wrong?100:25,70,35);
 x.fillStyle='#efcf36';x.fillRect(50,60,60,40);
 x.fillStyle='#753daa';x.fillRect(45,wrong?25:100,70,35);
 x.fillStyle='black';x.fillRect(60,72,6,9);x.fillRect(94,72,6,9);
 x.fillStyle='#ef851b';x.fillRect(72,84,16,8);
 return c.toDataURL();
}
(async()=>{
 const saved=await imageFeatures(fixture()),query=await imageFeatures(fixture(.82,'#f3efeb')),wrong=await imageFeatures(fixture(1,'#f3efeb',true));
 assert.equal(saved.length,3);
 assert.equal(featureDistance(saved,saved),0,'identical photo is an exact visual match');
 assert.ok(featureDistance(query,saved)<featureDistance(query,wrong),'scaled subject outranks rearranged same-color decoy');
 assert.equal(featureDistance(saved,query),featureDistance(query,saved),'comparison is symmetric');
 assert.ok(Number.isFinite(featureDistance(query,wrong)));
 const black=createCanvas(32,32);black.getContext('2d').fillRect(0,0,32,32);const blank=await imageFeatures(black.toDataURL());
 assert.equal(featureDistance(blank,blank),0,'blank photos do not produce NaN');
 await assert.rejects(imageFeatures('data:image/png;base64,broken'));
 // A second attempt must reject again, rather than retain a failed cache entry.
 await assert.rejects(imageFeatures('data:image/png;base64,broken'));
 console.log('Photo search: identity, scale/background, same-palette decoy, symmetry, blank and unreadable-photo checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
