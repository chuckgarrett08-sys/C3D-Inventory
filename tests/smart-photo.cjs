const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../rev8.js'),'utf8');
const start=source.indexOf('// Recognition runs in its own worker;'),end=source.indexOf("$('photoFinder').addEventListener('close'",start);
const nodes={finderMethod:{value:'smart'},finderScope:{value:'all'},finderResults:{innerHTML:'',replaceChildren(){this.innerHTML=''}},finderStatus:{textContent:''},photoFinder:{open:true}};
const vector=(a,b)=>[a,b,...Array(510).fill(0)],vectors={query:vector(1,0),wrong:vector(0,1),match:vector(1,0),near:vector(.8,.6)};
const shop=[{id:'a',sku:'MAG-001',name:'A <test>',photos:['wrong','match']},{id:'b',sku:'RES-001',name:'B',photos:['wrong']}],vinted=[{id:'v',vin:'VIN-001',owner:'Chuck',name:'V',photos:['near']}];
let workers=0,basicCalls=0,delay=0;
class FakeWorker{
 constructor(){workers++;this.stopped=false;}
 postMessage(data){setTimeout(()=>{if(this.stopped)return;const result=data.action==='init'?{ready:true,persistent:true}:{vector:vectors[data.src],cached:false,persistent:true};this.onmessage({data:{id:data.id,type:'result',...result}})},delay)}
 terminate(){this.stopped=true;}
}
const escaped=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctx=vm.createContext({Worker:FakeWorker,URL,location:{href:'https://example.test/app/'},Map,Promise,Error,Number,Math,setTimeout,products:shop,getAll:async()=>vinted,$:id=>nodes[id],recordPhotos:p=>p.photos,escapeHTML:escaped,runBasicPhotoSearch:async()=>{basicCalls++}});
vm.runInContext('let finderRun=0,finderCandidates=[];'+source.slice(start,end)+';globalThis.api={runPhotoSearch,preparePhotoRecognition,stopPhotoRecognition,candidates:()=>finderCandidates,cancel:()=>{finderRun++;stopPhotoRecognition()}};',ctx);
(async()=>{
 assert.equal(workers,0,'opening app must not start a model download');
 const original=JSON.stringify(shop);await ctx.api.runPhotoSearch('query');
 assert.match(nodes.finderResults.innerHTML,/<b>1\. MAG-001 — A &lt;test&gt;<\/b>/,'best secondary photo identifies the correct product');
 assert.match(nodes.finderResults.innerHTML,/VIN-001/,'both collections included');
 assert.match(nodes.finderResults.innerHTML,/src="match"/,'display the matched photo');
 assert.equal(ctx.api.candidates()[0].p.id,'a','selection indices still map to original records');
 assert.equal(JSON.stringify(shop),original,'search never mutates inventory');
 nodes.finderScope.value='vinted';await ctx.api.runPhotoSearch('query');assert.ok(!nodes.finderResults.innerHTML.includes('MAG-001'));assert.match(nodes.finderResults.innerHTML,/VIN-001/);
 nodes.finderMethod.value='basic';await ctx.api.runPhotoSearch('query');assert.equal(basicCalls,1,'basic comparison remains explicitly available');
 nodes.finderMethod.value='smart';delay=20;const search=ctx.api.runPhotoSearch('query');nodes.photoFinder.open=false;ctx.api.cancel();nodes.finderStatus.textContent='closed';await search;assert.equal(nodes.finderStatus.textContent,'closed','cancelled work cannot overwrite the next screen');
 assert.equal(nodes.finderResults.innerHTML,'','cancelled search does not show partial results');
 console.log('Smart search: startup, multi-photo ranking, scopes, escaped names, selection mapping, no mutations, basic fallback and cancellation passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
