const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
for(const [,script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(script);
const source=html.slice(html.indexOf('function refreshTagLocationOrder()'),html.indexOf('async function addLocation()'));
const ctx=vm.createContext({console});
vm.runInContext(`const locations=['Home / Available','Wild West A','Rustic Rooster'];const META='meta';let db={},storageMode='indexeddb',writes=[],fail=false;const elements={locationList:{querySelector:()=>null}};const $=id=>elements[id];function msg(){};async function atomicWrite(rows){if(fail)throw Error('quota');writes.push(rows)};`+source+`;renderLocationList=()=>{};refreshLocationMenus=()=>{};renderProducts=()=>{};renderReport=()=>{};`,ctx);
(async()=>{
await vm.runInContext('moveLocation(2,-1)',ctx);
assert.equal(vm.runInContext('locations.join(",")',ctx),'Home / Available,Rustic Rooster,Wild West A');
assert.equal(vm.runInContext('writes[0][0][1].value.join(",")',ctx),'Home / Available,Rustic Rooster,Wild West A');
assert.equal(vm.runInContext('normalizeLocationOrder(writes[0][0][1].value,["Home / Available","Wild West A"]).join(",")',ctx),'Home / Available,Rustic Rooster,Wild West A');
vm.runInContext('fail=true',ctx);await vm.runInContext('moveLocation(1,-1)',ctx);
assert.equal(vm.runInContext('locations[0]',ctx),'Home / Available');
assert.equal(vm.runInContext('locationOrderBusy',ctx),false);
await vm.runInContext('moveLocation(0,-1)',ctx);assert.equal(vm.runInContext('writes.length',ctx),1);
assert.equal(vm.runInContext('["Unknown","Wild West A","Rustic Rooster"].sort(compareLocations).join(",")',ctx),'Rustic Rooster,Wild West A,Unknown');
console.log('PASS: script syntax, reorder persistence, restore order, failed-save rollback, boundaries, report ordering');
})().catch(e=>{console.error(e);process.exitCode=1});
