const fs=require('fs'),vm=require('vm'),assert=require('assert');const source=fs.readFileSync(require('path').join(__dirname,'booth-visits.js'),'utf8');
const defs=source.slice(source.indexOf('const defaultSlots='),source.indexOf('const css='));
const pending=source.slice(source.indexOf('function pendingItems('),source.indexOf('function pendingHtml('));
const audit=source.slice(source.indexOf('const isOverview='),source.indexOf('function renderAuditSummary'));
const ctx={resolveProduct:id=>({id,sku:id,name:id,retail:12}),balances:[{productId:'A',location:'Chicken Coop',qty:1},{productId:'B',location:'Chicken Coop',qty:3}],active:{location:'Chicken Coop',slots:[]}};
vm.createContext(ctx);vm.runInContext(defs+pending+audit+';this.defaultSlots=defaultSlots;this.auditSummary=auditSummary;',ctx);
let slots=ctx.defaultSlots('Chicken Coop');assert.equal(slots.length,31);assert.equal(new Set(slots.map(s=>s.id)).size,31);
assert.deepEqual([1,2,3,4,5].map(i=>slots.filter(s=>s.id.startsWith('CC-C0'+i+'-S')).length),[6,4,4,6,3]);assert.equal(slots.filter(s=>/^CC-[MW]/.test(s.id)).length,5);
ctx.active.slots=slots.map(s=>({...s,counts:[],countsConfirmed:!s.id.includes('ANGLE')}));
ctx.active.slots.find(s=>s.id==='CC-C01-S01').counts=[{productId:'A',qty:2,unitRetail:5}];ctx.active.slots.find(s=>s.id==='CC-C02-S01').counts=[{productId:'A',qty:1,unitRetail:5}];
let sum=ctx.auditSummary();assert.equal(sum.slots,28);assert.equal(sum.units,3);assert.equal(sum.value,15);assert.equal(sum.rows.find(x=>x.sku==='A').recorded,1);assert.equal(sum.rows.find(x=>x.sku==='B').qty,0);
ctx.active.slots.find(s=>s.id==='CC-C03-S01').countsConfirmed=false;sum=ctx.auditSummary();assert.equal(sum.complete,false);assert.equal(sum.rows.length,1);assert.equal(ctx.defaultSlots('Wild West A').length,4);
console.log('PASS: 31 photo slots, 28 count areas, unique IDs, case sizes, duplicate SKU aggregation, partial count protection, existing other-booth template.');

const plan=source.slice(source.indexOf('function reconciliationPlan('),source.indexOf('function reviewReconciliation('));vm.runInContext(plan+';this.reconciliationPlan=reconciliationPlan;',ctx);
const stock=[{id:'A|Chicken Coop',productId:'A',location:'Chicken Coop',qty:1},{id:'B|Chicken Coop',productId:'B',location:'Chicken Coop',qty:3},{id:'A|Home / Available',productId:'A',location:'Home / Available',qty:99}];
ctx.balances=stock;ctx.active.slots.find(s=>s.id==='CC-C03-S01').countsConfirmed=true;
sum=ctx.auditSummary();const record={status:'complete',location:'Chicken Coop',openingInventory:{...sum,areaCount:sum.slots}};
const products=[{id:'A'},{id:'B'}];const changes=ctx.reconciliationPlan(record,stock,products);
assert.equal(changes.length,2);assert.equal(changes.find(x=>x.productId==='A').qty,3);assert.equal(changes.find(x=>x.productId==='B').qty,0);assert.equal(stock[2].qty,99);assert.equal(stock[0].qty,1);
assert.throws(()=>ctx.reconciliationPlan(record,[{...stock[0],qty:2},...stock.slice(1)],products),/Stock changed/);
assert.throws(()=>ctx.reconciliationPlan({...record,reconciliation:{}},stock,products),/unreconciled/);
assert.throws(()=>ctx.reconciliationPlan(record,stock,[{id:'A'},{id:'B',mergedInto:'A'}]),/deleted or merged/);
assert.throws(()=>ctx.reconciliationPlan({...record,openingInventory:{...record.openingInventory,rows:[...sum.rows,sum.rows[0]]}},stock,products),/duplicate/);
assert.throws(()=>ctx.reconciliationPlan({...record,openingInventory:{...record.openingInventory,rows:sum.rows.filter(r=>r.productId!=='B')}},stock,products),/not reviewed/);
console.log('PASS: same-location corrections, zero count, other-location isolation, unchanged ledger during planning, stale stock rejection, repeat apply rejection, deleted/merged SKU rejection, duplicate row and missing balance rejection.');

const slot=ctx.active.slots.find(s=>s.id==='CC-C01-S01');slot.pendingItems=[{id:'one'}];assert.equal(ctx.auditSummary().complete,false);assert.equal(ctx.auditSummary().confirmed,27);delete slot.pendingItems;assert.equal(ctx.auditSummary().complete,true);
const quality=source.slice(source.indexOf('function photoQualityPixels('),source.indexOf('async function photoQuality('));vm.runInContext(quality+';this.quality=photoQualityPixels;',ctx);const pixels=(f)=>Uint8Array.from({length:16*16*4},(_,i)=>i%4===3?255:f(Math.floor(i/4)));let q=ctx.quality(pixels(()=>20),16,16);assert(q.dark===1&&q.sharpness===0);q=ctx.quality(pixels(i=>i%2?220:30),16,16);assert(q.sharpness>20&&q.mean>65);console.log('PASS: unresolved shelf blocks completed count; quality heuristic distinguishes dark flat and detailed synthetic images.');
