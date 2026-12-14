const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
for(const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
const code=html.slice(html.indexOf('function isWildWest('),html.indexOf('async function renderWildWestReport('));
const context=vm.createContext({retailGross:row=>row.grossSales??row.qty*row.unitPrice});
vm.runInContext(code,context);
const rows=[
 {date:'2026-10-26',location:'Wild West',grossSales:144,qty:null},
 {date:'2026-11-25',location:'Wild West B',grossSales:561,qty:5},
 {date:'2026-11-26',location:'Wild West A',grossSales:20,qty:2},
 {date:'2026-12-05',location:'Wild West C',grossSales:30,qty:3},
 {date:'2026-11-25',location:'The Locals',grossSales:999,qty:1},
 {date:'2026-12-14',location:'Wild West',grossSales:100,qty:1},
 {date:'2025-12-31',location:'Wild West',grossSales:999,qty:1}
];
const before=JSON.stringify(rows),data=context.wildWestReportData(rows,'2026-11','2026-12-13');
assert.equal(context.wildWestTotals(data.selected).gross,70500);
assert.equal(context.wildWestTotals(data.ytd).gross,75500);
assert.equal(context.wildWestTotals(data.selected).unknownUnits,true);
assert.equal(data.period.start,'2026-10-26');assert.equal(data.period.end,'2026-11-25');
assert.equal(context.wildWestPeriod('2027-01').start,'2026-12-26');
assert.equal(context.wildWestPeriod('2027-01').end,'2027-01-25');
assert.equal(context.wildWestReportData(rows,'2026-12','2026-12-13').selected.length,3);
assert.equal(context.isWildWest('Wild West D'),false);
assert.equal(context.isWildWest('Wild West C'),true);
assert.equal(context.wildWestTotals([{grossSales:0.1,qty:1},{grossSales:0.2,qty:1}]).gross,30);
const cross=[{date:'2026-11-27',periodStart:'2026-11-24',location:'Wild West',grossSales:10}];
assert.equal(context.wildWestReportData(cross,'2026-11','2026-12-13').selected.length,0);
assert.equal(context.wildWestReportData(cross,'2026-12','2026-12-13').selected.length,0);
assert.equal(context.wildWestReportData([], '2026-11','2026-12-13').months.length,12);
assert.equal(JSON.stringify(rows),before);
console.log('PASS: all scripts parse; $705 settlement; A/B/C/unassigned inclusion; calendar YTD cutoff; unrelated locations excluded; 25th/26th and January boundaries; unknown quantities; cent rounding; cross-period summaries; no input mutations.');
