const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),code=html.split('<script>')[1].split('</script>')[0];
const elements={};const get=id=>elements[id] ||= {value:id==='month'?'all':id==='salesRate'?'15':id==='profitRate'?'25':'',hidden:false,innerHTML:'',textContent:'',addEventListener(type,fn){this[type]=fn},insertAdjacentHTML(){}};
let dbCalls=0,transactions=[],version=5,stored={retailSales:[{id:'1',date:'2027-01-15',location:'Wild West B',qty:2,unitPrice:15,unitCost:5,commission:3,sku:'TEST',productName:'Sample item'}],wholesaleSales:[],meta:[{key:'business:report:test',kind:'report',location:'Wild West',start:'2026-12-26',end:'2027-01-25',status:'Complete',gross:3000,commission:300,rent:1000,rentMonth:'2027-01'}]};
let exists=false;function req(result){let r={result};queueMicrotask(()=>r.onsuccess?.());return r}
const indexedDB={databases:async()=>exists?[{name:'C3DInventoryRev7IsolatedTest20261125',version}]:[],open(name,...args){dbCalls++;assert.equal(args.length,0);return req({objectStoreNames:{contains:n=>n in stored},transaction(names,mode){transactions.push(mode);assert.equal(mode,'readonly');return {objectStore:n=>({getAll:()=>req(structuredClone(stored[n]))})}},close(){}})}};
const ctx=vm.createContext({document:{getElementById:get},window:{print(){}},indexedDB,Intl,Date,console});
vm.runInContext(code,ctx);
const run=s=>vm.runInContext(s,ctx),text=id=>get(id).innerHTML;
(async()=>{
 await assert.rejects(run('readData()'),/No Command Center database/);assert.equal(dbCalls,0);
 get('demo').onclick();assert.match(text('kpis'),/\$330\.00/);assert.match(text('locationTable'),/\$60\.00/);
 get('month').value='01';run('render()');assert.match(text('kpis'),/\$240\.00/);assert.match(text('west'),/\$120\.00/);assert.match(text('statements'),/\$120\.00/);
 get('salesBase').value='1000';get('profitBase').value='400';run('renderGoals()');assert.match(text('goals'),/\$1,150\.00/);assert.match(text('goals'),/\$500\.00/);
 get('loc').value='Rustic Rooster';run('render()');assert.match(text('kpis'),/\$120\.00/);assert.match(text('costs'),/\$12\.00/);
 get('loc').value='all';get('year').value='2026';get('month').value='all';run('render()');assert.match(text('kpis'),/\$280\.00/);
 exists=true;const before=JSON.stringify(stored),backup=await run('readData()');assert.deepEqual(transactions,['readonly']);assert.equal(JSON.stringify(stored),before);ctx.backup=backup;run("show(backup,'Test fixture','Fixture only')");assert.match(text('kpis'),/\$30\.00/);assert.match(text('kpis'),/\$7\.00/);
 assert.throws(()=>run("normalize({})"),/not a supported/);
 const old=text('kpis');run("fail(Error('Invalid backup'))");assert.equal(text('kpis'),old);
 get('clear').onclick();assert.equal(get('dashboard').hidden,true);
 console.log('PASS: missing DB does not create DB; recorded totals, month/year/location filters, goal targets, statement reconciliation, known-cost balance, cutoff dates, mocked readonly DB transaction, invalid backup retention and clear view.');
})().catch(e=>{console.error(e);process.exit(1)});
