/* C3D Booth Visits & reporting pilot. Additive local records; never changes stock or sales. */
(() => {
'use strict';
const VP='business:visit:', TP='business:visit-template:', WP='business:visit-week:';
const E=escapeHTML, el=id=>document.getElementById(id), today=()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=t=>parts.find(p=>p.type===t).value;return v('year')+'-'+v('month')+'-'+v('day')}, timeNow=()=>new Date().toLocaleTimeString('en-GB',{timeZone:'America/Chicago',hour:'2-digit',minute:'2-digit'});
const safePhoto=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s);
const copy=x=>JSON.parse(JSON.stringify(x)), templateKey=l=>TP+encodeURIComponent(l);
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const dayShift=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const monday=s=>dayShift(s,-(new Date(s+'T12:00:00Z').getUTCDay()+6)%7);
const locList=()=>[...new Set(locations.filter(l=>l!=='Home / Available'&&l!=='Event / Other'))];
const LOCATION_RULE_KEY='business:visit-location-settings';
let locationRules=null;
const locationNames=()=>[...new Set(locations.filter(l=>l!=='Home / Available'))];
const isEventLocation=l=>/^(event\s*\/\s*other|events?(?:\s*[-:]\s*.+)?|2nd saturday|second saturday|men[’']?s night|farmers[’']? market)$/i.test(l.trim());
const regularPattern=/^(chicken coop|pickin[’']? chicken|wild west(?:\s+(?:booth\s*)?[abc])?|(?:the )?locals(?:\s+wall)?|rustic rooster)$/i;
const formerPattern=/old soul|whimsical|sassafras/i;
const isPickinChicken=l=>/^pickin[’']? chicken$/i.test(l.trim());
function locationRole(l,from=today(),to=from){
 if(l==='Home / Available'||isPickinChicken(l))return 'archive';
 if(isEventLocation(l))return 'event';
 const explicit=locationRules?.roles?.find(x=>x.location===l)?.role;
 if(['regular','other','archive','event'].includes(explicit))return explicit;
 if(formerPattern.test(l))return 'archive';
 if(/^rustic rooster$/i.test(l)&&to<'2027-01-01')return 'other';
 if(regularPattern.test(l))return 'regular';
 return 'other';
}
function locationGroups(from=today(),to=from){
 const groups={regular:[],other:[],archive:[],event:[]};
 for(const l of locationNames())groups[locationRole(l,from,to)].push(l);
 return groups;
}
function selectedVisit(){return el('bvLocation').value||el('bvOtherLocation').value;}
function updateVisitChoice(preferred=selectedVisit(),useDefault=true){
 const date=validDate(el('bvDate').value)?el('bvDate').value:today(),g=locationGroups(date);
 options('bvLocation',g.regular,'Choose regular booth');options('bvOtherLocation',g.other,'Choose occasional or future booth');
 el('bvLocation').value=g.regular.includes(preferred)?preferred:'';
 el('bvOtherLocation').value=g.other.includes(preferred)?preferred:'';
 if(g.other.includes(preferred))el('bvOtherVisit').open=true;
 if(useDefault&&!selectedVisit()&&g.regular.includes('Chicken Coop'))el('bvLocation').value='Chicken Coop';
 el('bvOtherVisit').hidden=!g.other.length;
 el('bvOtherVisitSummary').textContent=el('bvOtherLocation').value?'Other location: '+el('bvOtherLocation').value:'Other / occasional locations';
}
function fillHistoryLocations(preferred){
 const sel=el('bvHistLoc'),prev=preferred??sel.value,g=locationGroups();
 const all=[...new Set([...locationNames(),...visits.map(v=>v.location)])].filter(l=>l!=='Home / Available'&&(locationRole(l)!=='event'||visits.some(v=>v.location===l)));
 const other=all.filter(l=>!g.regular.includes(l)&&locationRole(l)!=='archive'&&locationRole(l)!=='event');
 const historic=all.filter(l=>!g.regular.includes(l)&&!other.includes(l));
 sel.innerHTML='<option value="">Choose location</option>'+[['Regular booths',g.regular],['Other / occasional locations',other],['Historical locations',historic]].filter(([,ls])=>ls.length).map(([label,ls])=>'<optgroup label="'+E(label)+'">'+ls.map(l=>'<option value="'+E(l)+'">'+E(l)+'</option>').join('')+'</optgroup>').join('');
 sel.value=all.includes(prev)?prev:(selectedVisit()||g.regular[0]||'');
}
function renderLocationSettings(){
 const groups=locationGroups(),all=[...groups.regular,...groups.other,...groups.archive,...groups.event.filter(l=>!isEventLocation(l))].filter(l=>!isPickinChicken(l));
 el('bvLocationSettingsList').innerHTML=all.map(l=>{
 const def=locationRules?.roles?.find(x=>x.location===l)?.role||'auto';
 return '<label class="bvRow"><span>'+E(l)+' <small class="bvTiny">('+E(locationRole(l)==='regular'?'Regular / weekly':locationRole(l)==='archive'?'Historical only':locationRole(l)==='event'?'Event only':'Other / occasional')+')</small></span><select data-bv-role="'+E(l)+'" style="width:auto;max-width:100%">'+[['auto','Automatic'],['regular','Regular / weekly'],['other','Other / occasional'],['event','Event only'],['archive','Historical only']].map(([v,t])=>'<option value="'+v+'" '+(v===def?'selected':'')+'>'+E(t)+'</option>').join('')+'</select></label>';
 }).join('')||'<p>No store locations configured.</p>';
}
async function saveLocationSettings(){
 const roles=[...el('bvLocationSettingsList').querySelectorAll('[data-bv-role]')].filter(n=>n.value!=='auto').map(n=>({location:n.dataset.bvRole,role:n.value}));
 try{locationRules=await saveRecord({key:LOCATION_RULE_KEY,kind:'visit-location-settings',roles},locationRules);updateVisitChoice();fillHistoryLocations();renderHistory();renderWeekly();renderLocationSettings();disChecks(disSelected());note('Booth location visibility saved. Historical records are unchanged.');el('bvLocationSettings').open=false;}catch(e){note('Location settings not saved: '+e.message,true)}
}

const reasonOptions=['Not visited','Vendor-only work night','Store closed','Too busy / shoppers present','Display changed','No photo available','Report not received','Not applicable','Other'];
const defaultSlots=l=>{
 const common=[{id:'overall',name:'Overall booth photo'}];
 const add=(id,name)=>({id,name});
 if(l==='Chicken Coop')return [
 ...['Left','Center','Right'].map((n,i)=>add('CC-ANGLE-'+(i+1),'Overall booth — '+n)),
 ...[['01','White bookcase — back left',6],['02','Black plastic — front left',4],['03','Short wooden case — back center',4],['04','Brown bookcase — back right',6],['05','White case — front right',3]].flatMap(([id,n,count])=>Array.from({length:count},(_,i)=>add('CC-C'+id+'-S'+String(i+1).padStart(2,'0'),'Case '+id+' · '+n+' · Shelf '+String(i+1).padStart(2,'0')+(i===0?' (top)':'')))),
 add('CC-M01','Magnet tin 1 — chicken wire above front white case'),add('CC-M02','Magnet tin 2 — chicken wire above front white case'),add('CC-M03','Magnet tin 3 — center case top'),add('CC-W01','Back pegboard'),add('CC-W02','Right chicken wire wall')];
 if(l==='The Locals')return [...common,...['Side 1','Side 2','Side 3'].map((n,i)=>add('TL-MAG-'+(i+1),'Front-left magnet stand — '+n)),...Array.from({length:6},(_,i)=>add('TL-WHITE-S'+(i+1),'White case — Shelf '+(i+1)+(i===0?' (top)':''))),add('TL-PEG','Back pegboard'),...Array.from({length:5},(_,i)=>add('TL-CUBE-S'+(i+1),'Short cube case — '+(i===0?'Top':'Cube '+i))),...Array.from({length:4},(_,i)=>add('TL-BACK-S'+(i+1),'Back-right stand — Shelf '+(i+1))),...Array.from({length:3},(_,i)=>add('TL-FRONT-S'+(i+1),'Front-right stand — Shelf '+(i+1))),add('TL-WALL-IN','Chicken wire — Booth side'),add('TL-WALL-OUT','Chicken wire — Aisle side')];
 if(l==='The Locals Wall')return [...common,add('TLW-LEFT','Wall left'),add('TLW-RIGHT','Wall right')];
 if(l==='Rustic Rooster')return [...common,add('RR-SPORTS','Sports Center — verify fixtures after setup'),add('RR-OTHER','Other merchandise — verify fixtures after setup')];
 if(l==='Wild West A')return [...common,add('white-tower-top','White display tower — Top tumbler shelf'),add('white-tower','White display tower — Other shelves'),add('wall','Wall displays')];
 if(l==='Wild West C')return [...common,add('tumblers','Tumbler display'),add('coasters','Sports coaster display'),add('signs','Sports signs / other display')];
 return common;
};
const css=document.createElement('style');
css.textContent=`
#bvPage,#bvAnalytics{color:#203243}
#bvPage button,#bvAnalytics button{min-height:44px}
.bvHero{background:#17324c;color:white;border-radius:12px;padding:17px;margin-bottom:12px}
.bvHero h2{font-size:1.45rem;margin:0 0 5px}.bvHero p{margin:0;color:#d8e6f2}
.bvCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px;margin:10px 0}
.bvCard{border-radius:12px;padding:14px;text-align:left;color:white!important;display:block;font-size:1.05rem;line-height:1.35}
.bvCard small{display:block;font-size:.88rem;font-weight:500;margin-top:3px}.bvBlue{background:#2262a0!important}.bvGreen{background:#21734d!important}.bvPurple{background:#72509e!important}.bvOrange{background:#a55c14!important}
.bvCurrentArea{padding:14px;background:#e9f1fa;border:2px solid #81a7cd;border-radius:12px;margin:10px 0}.bvCurrentArea h3{font-size:1.18rem;margin:7px 0}.bvCurrentArea p{margin:6px 0}.bvProgress{height:12px;background:#e0e7ec;border-radius:12px;overflow:hidden}.bvProgress div{height:100%;background:#27885b;transition:width .15s}
.bvStatus{display:inline-block;padding:4px 8px;border-radius:20px;font-size:.85rem;font-weight:700;white-space:normal}
.bvGood{background:#def3e5;color:#17613a}.bvWait{background:#fff0cc;color:#79500c}.bvNone{background:#e9edf0;color:#4c5c69}.bvBad{background:#ffe3e3;color:#932929}
.bvSlot{border:1px solid #dce5ea;border-radius:12px;padding:14px;margin:10px 0}
.bvSlot h3{margin:0 0 8px;font-size:1.06rem}.bvSlot .actions>button{flex:1}
.bvPhotoPair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;margin:8px 0}
.bvPhotoPair figure{margin:0;background:#f1f5f8;border-radius:8px;padding:7px;min-width:0}
.bvPhotoPair img{display:block;width:100%;max-height:280px;object-fit:contain;cursor:zoom-in;background:#e0e5e9;border-radius:6px}
.bvPhotoPair figcaption{font-size:.85rem;margin-top:4px;color:#42596c}
.bvPhotoPair figure.bvSavedPreview{border:2px solid #27885b;background:#e9f8ee}
.bvPhotoPair figure.bvSavedPreview img{max-height:340px}
.bvPhotoContinue{margin-top:12px;padding:10px;background:#e9f8ee;border-radius:8px;color:#17613a}
.bvPhotoContinue button{width:100%;margin-top:8px;min-height:48px}
.bvPhotoPair figure.bvMissingPreview{border:1px dashed #ad9b69}
.bvReviewToolbar{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#fff;border:1px solid #dce5ea;border-radius:10px;padding:8px;margin:10px 0}
.bvReviewToolbar button{min-height:46px;white-space:normal}
.bvReviewPause{background:#2262a0!important;color:white!important}
.bvReviewNav{display:flex;gap:8px;margin:12px 0}
.bvReviewNav button{flex:1;min-height:48px}
.bvReviewHeading{margin-top:10px;padding:10px;background:#e9f1fa;border-radius:8px;border:1px solid #81a7cd}
#bvCompare .bvPhotoPair img{max-height:42vh}
.bvReviewToolbar.bvStickyReview{position:sticky;top:58px;z-index:9;box-shadow:0 2px 7px #0001}
#bvPhotoCheck{width:min(640px,94vw);max-height:88vh;overflow:auto}
#bvPhotoCheck img{display:block;width:100%;max-height:36vh;object-fit:contain;border-radius:8px;background:#e5eaf0}
#bvPhotoCheck .bvBad,#bvPhotoCheck .bvWait{display:block;padding:10px;border-radius:8px;margin:6px 0}
#bvPhotoCheck .actions{position:sticky;bottom:0;background:white;padding:8px 0;border-top:1px solid #dce5ea}
#bvPhotoCheck .actions button{flex:1;min-height:48px}
.bvPhotoFlag{font-size:.86rem;color:#8a4c13;background:#fff0cc;border-radius:6px;padding:5px;margin-top:5px}
#bvScanFixture{background:#2262a0;color:white;min-height:44px}
.bvFormGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:0 12px}
.bvDisclosure{border:1px solid #dce5ea;border-radius:10px;padding:8px 12px;margin-top:8px;background:#f7fafc}.bvDisclosure summary{cursor:pointer;font-weight:650;min-height:38px;padding:8px 0}.bvDisclosure[open] summary{border-bottom:1px solid #dce5ea;margin-bottom:6px}.bvDisChoice{display:flex;gap:9px;align-items:center;min-height:36px}.bvDisChoice input{width:auto;min-width:19px;min-height:19px}.bvSectionTitle{font-size:1.1rem;margin:12px 0 6px}.bvRow{display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid #dce5ea;padding:9px 0;flex-wrap:wrap}
.bvBarRow{display:grid;grid-template-columns:minmax(85px,1.4fr) minmax(60px,2fr) minmax(74px,auto);align-items:center;gap:8px;margin:8px 0;font-size:.9rem}
.bvBarTrack{background:#e8edf1;border-radius:6px;overflow:hidden;min-height:19px}.bvBarTrack span{display:block;height:19px;border-radius:6px;min-width:0}
.bvBarVal{text-align:right;font-variant-numeric:tabular-nums}
.bvScroll{overflow:auto;max-width:100%}.bvTiny{font-size:.83rem;color:#4c6273}
.bvNote{padding:10px;background:#f0f5fa;border-radius:8px;color:#40596c}
#bvCropCanvas{max-width:100%;touch-action:none;background:#eee;display:block;margin:8px auto}
#bvLightbox img{width:100%;max-height:72vh;object-fit:contain}
.bvItemLine{display:grid;grid-template-columns:1fr 85px auto;gap:7px;align-items:end}
@media(max-width:480px){.bvBarRow{grid-template-columns:minmax(75px,1fr) 1.2fr minmax(65px,auto);gap:5px}.bvItemLine{grid-template-columns:1fr 72px}.bvItemLine button{grid-column:1/-1}}
`;
document.head.append(css);
const nav=document.createElement('button');nav.id='tBoothVisits';nav.textContent='📷 Booth Visits';nav.onclick=()=>tab('boothVisits');el('tReports').before(nav);
const page=document.createElement('div');page.id='bvPage';page.hidden=true;
page.innerHTML=`<section><div class="bvHero"><h2>Booth Visits & Photo Journal</h2><p>One guided checklist for each visit. Photos and observations stay local and are included in full backups. Photo review update: pause, resume or exit review. Check saved photo previews and quality warnings before moving on.</p></div><div class="bvCards"><button type="button" class="bvCard bvGreen" id="bvStartJump">Start Booth Visit<small>Choose your location and follow the photo checklist</small></button><button type="button" class="bvCard bvBlue" id="bvHistoryJump">Photo History<small>Compare visits and review saved display photos</small></button><button type="button" class="bvCard bvOrange" id="bvWeekJump">Weekly Check-In<small>Review missing visits, photos and reasons</small></button><button type="button" class="bvCard bvPurple" id="bvJournalJump">Weather &amp; Disruptions<small>Record weather, event interruptions and local conditions</small></button></div><p id="bvNotice" role="status" class="status">Open after storage is ready.</p><div id="bvStart"><div class="bvFormGrid"><div><label for="bvLocation">Regular location / booth</label><select id="bvLocation"></select><details id="bvOtherVisit" class="bvDisclosure"><summary id="bvOtherVisitSummary">Other / occasional locations</summary><label for="bvOtherLocation">Other booth</label><select id="bvOtherLocation"></select></details></div><div><label for="bvDate">Visit date</label><input id="bvDate" type="date"></div></div><div class="actions" style="margin-top:12px"><button type="button" class="primary" id="bvStartButton">Start / resume visit</button><button type="button" id="bvNewButton">Start another visit</button></div><details class="bvDisclosure" id="bvLocationSettings"><summary>Manage booth location visibility</summary><p class="note">Regular booths appear in the weekly checklist. Occasional locations are hidden under the arrow. Event-only locations appear in the disruption journal, not booth visits. Historical-only locations remain in photos and reports but not new visit lists.</p><div id="bvLocationSettingsList"></div><button type="button" class="primary" id="bvLocationSettingsSave">Save location settings</button></details></div></section>
<section id="bvActive" hidden><div id="bvActiveHeader"></div><div id="bvGuided"></div><div id="bvDetails"><div class="bvFormGrid">
<div><label for="bvType">Visit type</label><select id="bvType"><option value="">Choose visit type</option><option value="open">During shopping hours</option><option value="worknight">After-hours vendor work night</option><option value="closed">Store closed</option><option value="other">Other</option></select></div>
<div><label for="bvTraffic">Observed shopper traffic</label><select id="bvTraffic"><option value="">Not yet recorded</option><option value="quiet">Quiet</option><option value="moderate">Moderate</option><option value="busy">Busy</option><option value="unknown">Not observable / unknown</option></select></div>
<div><label for="bvArrival">Arrival time (optional)</label><input id="bvArrival" type="time"></div><div><label for="bvDeparture">Departure time (optional)</label><input id="bvDeparture" type="time"></div></div>
<label for="bvActions">Activities / restocked merchandise</label><textarea id="bvActions" placeholder="Stocked, rearranged or added merchandise"></textarea>
<label for="bvSeasonal">New seasonal merchandise on display</label><textarea id="bvSeasonal" placeholder="Product(s) / holiday — leave blank if none"></textarea>
<label for="bvStockouts">Stockouts, requests or missing merchandise</label><textarea id="bvStockouts" placeholder="Optional observations; not a sales or stock adjustment"></textarea>
<label for="bvReport">Sales report or tags status</label><select id="bvReport"><option value="">Not recorded</option><option>Received and entered</option><option>Received, not entered</option><option>Not yet due</option><option>Not received</option><option>Not applicable</option></select>
<label for="bvNotes">Notes / reason for missing information</label><textarea id="bvNotes" placeholder="Optional; e.g. work night, unable to observe, no new products"></textarea>
<div class="actions"><button type="button" class="primary" id="bvSaveDetails">Save visit details</button><button type="button" id="bvManage">Add or rename shelves</button></div>
</div><div id="bvTemplate" hidden></div><div id="bvPhotoStage"><h3 class="bvSectionTitle">Photo checklist</h3><p class="note">Take arrival photos before touching merchandise. Take departure photos from the same angle after working. Each phase needs a photo or a reason. Photos do not record sales or deduct stock.</p><div id="bvProgress"></div><div id="bvPhase" class="actions"></div><div id="bvSlots"></div></div><div id="bvAuditSummary"></div><div class="actions"><button type="button" class="primary" id="bvNextStep">Next step</button><button type="button" id="bvPreviousStep">Previous step</button><button type="button" class="primary" id="bvFinish">Finish visit</button><button type="button" id="bvClose">Save & close visit</button></div><p id="bvActiveStatus" role="status" class="status"></p></section>
<section id="bvHistory"><h2>Photo history & comparison</h2><label for="bvHistLoc">Location / booth</label><select id="bvHistLoc"></select><div id="bvHistoryList"></div><div id="bvCompare" hidden></div></section>
<section id="bvWeekly"><h2>Weekly visit & photo check-in</h2><label for="bvWeekDate">Select any date in the week</label><input type="date" id="bvWeekDate"><div id="bvWeekList"></div></section>
<input id="bvCamera" type="file" accept="image/*" capture="environment" hidden><input id="bvGallery" type="file" accept="image/*" hidden>
<dialog id="bvLightbox"><img id="bvLightboxImg" alt="Booth photo"><p id="bvLightboxLabel"></p><button type="button" id="bvLightboxClose">Close photo</button></dialog>
<dialog id="bvCrop"><h2>Review shelf merchandise</h2><p id="bvCropArea" class="note"></p><p id="bvCropLegend" class="note">Green = confirmed selection · amber = needs identification · gray = excluded. Marks help review; quantities are still confirmed by you.</p><p class="note">Drag a rectangle around one product. Compare with existing inventory photos; review every match. No automatic stock or sales changes.</p><label>Photo to inspect</label><select id="bvCropPhoto"></select><canvas id="bvCropCanvas"></canvas><label>Matching method</label><select id="bvCropMethod"><option value="smart">Smarter image recognition (recommended)</option><option value="basic">Basic comparison (offline fallback)</option></select><p class="note">First smart search may require Wi-Fi to prepare the model. Newly added product photos are included in the next search.</p><div class="actions"><button type="button" class="primary" id="bvCropSearch">Compare selected item</button><button type="button" id="bvCropPending">Save as unidentified</button><button type="button" id="bvCropExclude">Exclude selection</button><button type="button" id="bvCropClear">Clear reviewed marks</button><button type="button" id="bvCropClose">Close</button></div><div id="bvCropResults"></div></dialog>`;
el('backup').before(page);
let visits=[], templates=[], weeks=[], active=null, original=null, busy=false, pick=null, histSelected=null, comparePrevious=null, cropSlot=null,cropImg=null,cropRect=null,cropStart=null,cropToken=0;
const note=(msg,w=false)=>{for(const id of ['bvNotice','bvActiveStatus']){const n=el(id);if(n){n.textContent=msg;n.className='status'+(w?' warn':'')}}if(w&&active)el('bvActiveStatus')?.scrollIntoView({block:'nearest'})};
const route=tab;
tab=function(n){if(n==='boothVisits'){route('capture');el('capture').hidden=true;el('tCapture').classList.remove('active');page.hidden=false;nav.classList.add('active');load().catch(e=>note(e.message,true));}else{if(histSelected){rememberReview();histSelected=null;reviewSlot='';comparePrevious=null;el('bvCompare').hidden=true;el('bvCompare').innerHTML=''}page.hidden=true;nav.classList.remove('active');route(n);if(n==='reports')analytics().catch(e=>el('bvAnalyticsResult').textContent=e.message)}};
function options(id, list, placeholder){const sel=el(id),prev=sel.value;fillSelect(sel,list,placeholder);if(list.includes(prev))sel.value=prev}
function visitRows(l){return visits.filter(v=>v.location===l).sort((a,b)=>(b.date+' '+(b.createdAt||'')).localeCompare(a.date+' '+(a.createdAt||'')))}
function older(v){return visitRows(v.location).filter(x=>x.key!==v.key&&(x.date<v.date||x.date===v.date&&(x.createdAt||'')<(v.createdAt||'')))}
function template(l){return templates.find(t=>t.location===l)?.slots||defaultSlots(l)}
function confirmedLayout(l){const t=templates.find(t=>t.location===l);return !!t?.layoutConfirmed}
const nextIncomplete=(v,step)=>v.slots.find(s=>step===1?!arrivalDone(s):!departureDone(s)||(v.auditMode&&!isOverview(s)&&(!s.countsConfirmed||pendingItems(s).length)));
const stepAreaDone=(v,s,step)=>step===1?arrivalDone(s):departureDone(s)&&(!v.auditMode||isOverview(s)||(s.countsConfirmed&&!pendingItems(s).length));

async function load(){
 if(!db&&storageMode==='indexeddb'){note('Inventory is still opening. Return to Booth Visits when ready.',true);return}
 const rows=await getAll(META);visits=rows.filter(r=>r.key?.startsWith(VP)&&Array.isArray(r.slots));templates=rows.filter(r=>r.key?.startsWith(TP)&&Array.isArray(r.slots));weeks=rows.filter(r=>r.key?.startsWith(WP));
 locationRules=rows.find(r=>r.key===LOCATION_RULE_KEY)||null;
 el('bvDate').value ||= today();el('bvWeekDate').value ||= today();updateVisitChoice();fillHistoryLocations();renderLocationSettings();
 if(active){const stored=visits.find(v=>v.key===active.key);if(stored&&stored.updatedAt!==original?.updatedAt)note('Visit changed on this device in another tab. Save will stop to avoid overwriting.',true);}
 else note(storageMode==='indexeddb'?'Ready. Choose a location and start your visit.':'Permanent storage is unavailable. Visit saving disabled.',storageMode!=='indexeddb');
 renderHistory();renderWeekly();renderPendingVisits();await journalLoad(rows);
}
function startRecord(l,d){
 const slots=template(l).map(s=>({id:s.id,name:s.name,after:null,before:null,arrivalSkip:'',skip:'',counts:[],countsConfirmed:false,note:''}));
 return {guidedVersion:2,step:0,auditMode:false,layoutConfirmed:confirmedLayout(l),key:VP+uuid(),kind:'visit',location:l,date:d,createdAt:new Date().toISOString(),status:'draft',photoWorkflow:2,photoPhase:'arrival',type:'',traffic:'',arrival:d===today()?timeNow():'',departure:'',actions:'',seasonal:'',stockouts:'',report:'',notes:'',slots};
}
const getSlot=id=>active?.slots.find(s=>s.id===id);
async function saveRecord(candidate,expected){
 if(storageMode!=='indexeddb'||!db)throw Error('Permanent storage required; no changes saved.');
 const record={...copy(candidate),updatedAt:new Date().toISOString()};
 // Single-key read/write transaction: avoids reading all stored photographs on each save.
 await new Promise((resolve,reject)=>{
  const tx=db.transaction([META],'readwrite'),store=tx.objectStore(META),q=store.get(record.key);
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx._reason||tx.error||Error('Visit save cancelled'));
  q.onsuccess=()=>{try{const current=q.result;if(expected?current?.updatedAt!==expected.updatedAt:!!current)throw Error('This record changed in another tab. Reopen it before saving.');store.put(record)}catch(e){tx._reason=e;tx.abort()}};
 });
 return record;
}
function readDetails(){
 if(!active)return;
 for(const [field,id] of Object.entries({type:'bvType',traffic:'bvTraffic',arrival:'bvArrival',departure:'bvDeparture',actions:'bvActions',seasonal:'bvSeasonal',stockouts:'bvStockouts',report:'bvReport',notes:'bvNotes'}))active[field]=el(id).value.trim();
 if(active.type!=='open')active.traffic=active.type?'unknown':active.traffic;
}
function fillDetails(){
 for(const [field,id] of Object.entries({type:'bvType',traffic:'bvTraffic',arrival:'bvArrival',departure:'bvDeparture',actions:'bvActions',seasonal:'bvSeasonal',stockouts:'bvStockouts',report:'bvReport',notes:'bvNotes'}))el(id).value=active[field]||'';
 trafficRule();
}
function trafficRule(){const open=el('bvType').value==='open';el('bvTraffic').disabled=!open;if(!open&&el('bvType').value)el('bvTraffic').value='unknown';}
async function saveActive(message='Visit saved.',render=true){
 if(!active||busy)return false;readDetails();busy=true;
 try{const saved=await saveRecord(active,original);active=copy(saved);original=copy(saved);const i=visits.findIndex(v=>v.key===saved.key);if(i<0)visits.push(saved);else visits[i]=saved;note(message);renderPendingVisits();if(render){fillDetails();renderActive();renderHistory();renderWeekly()}return true}
 catch(e){note('NOT SAVED: '+e.message,true);return false}finally{busy=false}
}
async function startVisit(fresh=false){
 if(busy)return;
 const l=selectedVisit(),d=el('bvDate').value;if(!l||!validDate(d)||!['regular','other'].includes(locationRole(l,d)))return note('Choose a current or occasional booth and valid visit date.',true);
 if(active&&!(await saveActive('Previous visit saved.',false)))return;
 focusSlot='';const found=!fresh&&visitRows(l).find(v=>v.date===d&&v.status==='draft');
 if(found){active=copy(found);original=copy(found)}
 else{active=startRecord(l,d);original=null;fillDetails();if(!(await saveActive('New visit started.',false))){active=null;return}}
 el('bvActive').hidden=false;el('bvTemplate').hidden=true;fillDetails();renderActive();el('bvActive').scrollIntoView({block:'start'});fillHistoryLocations(l);renderHistory();renderWeekly();visitWeather();
}
function openExisting(key,pendingSlot=null){if(!visits.some(v=>v.key===key)||busy)return;(async()=>{if(active&&!(await saveActive('Previous visit saved.',false)))return;const found=visits.find(v=>v.key===key);if(!found)return;focusSlot='';active=copy(found);original=copy(found);el('bvDate').value=found.date;updateVisitChoice(found.location,false);fillHistoryLocations(found.location);el('bvActive').hidden=false;el('bvTemplate').hidden=true;fillDetails();if(pendingSlot&&getSlot(pendingSlot)&&!active.openingInventory){active.photoPhase='departure';if(active.guidedVersion)active.step=2;focusSlot=pendingSlot}renderActive();if(pendingSlot&&getSlot(pendingSlot)){selectArea(pendingSlot);el('bv-slot-'+pendingSlot)?.scrollIntoView({block:'start'})}else el('bvActive').scrollIntoView({block:'start'});note(pendingSlot?'Opened the shelf needing identification. Review the saved items.':'Opened saved visit. Edits affect the journal only.');visitWeather()})()}
function photoFigure(photo,label,slot,kind,emphasize=false){
 if(photo?.capturedAt&&!isNaN(Date.parse(photo.capturedAt)))label+=' · '+(photo.source==='camera'?'Taken / saved ':'Added ')+new Date(photo.capturedAt).toLocaleString('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'});
 if(!safePhoto(photo?.src))return '<figure'+(emphasize?' class="bvMissingPreview"':'')+'><div class="bvNote">No photo yet</div><figcaption>'+E(label)+'</figcaption></figure>';
 return '<figure'+(emphasize?' class="bvSavedPreview"':'')+'><img src="'+E(photo.src)+'" data-bv-zoom="'+E(slot)+'" data-bv-kind="'+E(kind)+'" alt="'+E(label)+'" tabindex="0"><figcaption>'+E(label)+'</figcaption>'+(Array.isArray(photo.qualityWarnings)&&photo.qualityWarnings.length?'<div class="bvPhotoFlag">Kept after warning: '+E(photo.qualityWarnings.join(' · '))+'</div>':'')+'</figure>';
}
function previousPhoto(v,slot){for(const x of older(v)){const s=x.slots.find(y=>y.id===slot);if(safePhoto(s?.after?.src))return {visit:x,slot:s}}return null}
function previousCount(v,slot){for(const x of older(v)){const s=x.slots.find(y=>y.id===slot);if(s?.countsConfirmed)return {visit:x,slot:s}}return null}
const arrivalDone=s=>safePhoto(s.before?.src)||!!s.arrivalSkip;
const departureDone=s=>safePhoto(s.after?.src)||!!s.skip;
const completion=v=>{const arrival=v.slots.filter(arrivalDone).length,departure=v.slots.filter(departureDone).length,ap=v.slots.filter(s=>safePhoto(s.before?.src)).length,dp=v.slots.filter(s=>safePhoto(s.after?.src)).length;return {arrival,departure,ap,dp,done:departure+(v.photoWorkflow===2?arrival:0),photos:ap+dp,total:v.slots.length*(v.photoWorkflow===2?2:1)}};
function badge(t,kind){return '<span class="bvStatus bv'+kind+'">'+E(t)+'</span>'}
function renderActive(){
 if(!active)return;const count=completion(active),phase=active.photoPhase||'departure',arrival=phase==='arrival',next=active.slots.find(s=>!(arrival?arrivalDone(s):departureDone(s)));
 el('bvActiveHeader').innerHTML='<h2>'+E(active.location)+' · '+E(active.date)+'</h2>'+badge(active.status==='complete'?'Visit finished':'Visit in progress',active.status==='complete'?'Good':'Wait')+' <button type="button" id="bvJumpPhotos">📷 Go to '+(arrival?'arrival':'departure')+' photos</button> <button type="button" id="bvReviewSaved">View saved visit photos</button>';
 el('bvJumpPhotos').onclick=()=>el('bvProgress').scrollIntoView({block:'start'});
 el('bvReviewSaved').onclick=()=>{if(active&&!busy)openReview(active.key,false,focusSlot)};
 el('bvProgress').innerHTML='<div class="bvRow"><b>Arrival: '+count.ap+'/'+active.slots.length+' areas photographed · Departure: '+count.dp+'/'+active.slots.length+' areas photographed</b>'+badge(next?'Next: '+next.name:'Phase reviewed',next?'Wait':'Good')+'</div><div class="bvProgress"><div style="width:'+Math.round(count.done/Math.max(1,count.total)*100)+'%"></div></div>'+(active.photoWorkflow!==2?'<p class="bvTiny">Earlier pilot record: arrival photos were optional.</p>':'');
 el('bvPhase').innerHTML='<button type="button" id="bvPhaseArrival" class="'+(arrival?'primary':'')+'">📷 Arrival — before work</button><button type="button" id="bvPhaseDeparture" class="'+(!arrival?'primary':'')+'">📷 Departure — after work</button><p class="bvNote" style="width:100%">'+(arrival?'STEP 1: Photograph each named display before stocking. When finished, tap Departure after you finish working.':'STEP 2: After stocking, photograph the same displays from the same angle before leaving. Review and finish the visit.')+'</p>';
 el('bvPhaseArrival').onclick=()=>switchPhase('arrival');el('bvPhaseDeparture').onclick=()=>switchPhase('departure');
 el('bvSlots').innerHTML=active.slots.map(s=>{
 const prev=previousPhoto(active,s.id),prior=previousCount(active,s.id),photo=arrival?s.before:s.after,skip=arrival?s.arrivalSkip:s.skip;
 const extras=(arrival?s.beforeExtras:s.afterExtras)||[];const state=safePhoto(photo?.src)?badge('Photo saved','Good'):skip?badge('Skipped: '+skip,'None'):badge('Photo needed','Wait');
 const name=arrival?'Arrival':'Departure';
 const reference=arrival?(prev?photoFigure(prev.slot.after,'Previous departure · '+prev.visit.date,s.id,'previous'):''):photoFigure(s.before,'This visit · arrival reference',s.id,'before');
 const saved=safePhoto(photo?.src),step=arrival?1:2,nextArea=active.guidedVersion?nextIncomplete(active,step):null;
 const review=active.guidedVersion&&saved?'<div class="bvPhotoContinue"><b>✓ '+name+' photo saved for this area</b><p class="bvTiny">Check the picture above. Retake or add a photo if needed.</p>'+(stepAreaDone(active,s,step)?(nextArea?'<button type="button" class="primary" data-bv-action="next-photo-area" data-bv-id="'+E(s.id)+'">Next area → '+E(nextArea.name)+'</button>':'<p>All areas for this phase are reviewed. Use the phase button below when ready.</p>'):'<p>Confirm the visible inventory counts below before moving on.</p>')+'</div>':'';
 return '<article class="bvSlot" id="bv-slot-'+E(s.id)+'"><div class="bvRow"><h3>'+E(s.name)+'</h3>'+state+'</div><div class="bvPhotoPair">'+photoFigure(photo,'This visit · '+name.toLowerCase()+' · '+s.name,s.id,arrival?'before':'after',true)+reference+extras.map((x,i)=>photoFigure(x,'Additional '+name.toLowerCase()+' photo '+(i+1),s.id,(arrival?'beforeExtras':'afterExtras')+':'+i)).join('')+'</div><div class="actions"><button type="button" class="primary" data-bv-action="'+(arrival?'before-camera':'camera')+'" data-bv-id="'+E(s.id)+'">📷 '+(saved?'Retake ':'Take ')+name+' photo</button><button type="button" data-bv-action="'+(arrival?'before-gallery':'gallery')+'" data-bv-id="'+E(s.id)+'">'+(saved?'Replace from gallery':'Choose '+name+' photo')+'</button><button type="button" data-bv-action="'+(arrival?'before-extra':'after-extra')+'" data-bv-id="'+E(s.id)+'">Additional photo</button><button type="button" data-bv-action="'+(arrival?'arrival-skip':'skip')+'" data-bv-id="'+E(s.id)+'">'+(skip?'Change skip reason':'Skip '+name+' with reason')+'</button></div>'+review+(arrival||isOverview(s)?'':'<details '+(s.countsConfirmed||active.auditMode?'open':'')+'><summary style="margin-top:12px;font-weight:650">Smart shelf review — '+(s.countsConfirmed?'confirmed count baseline':'optional product counts')+'</summary><p class="note">Identify individual products, confirm the full visible shelf counts, and compare against the previous confirmed count. No automatic deductions.</p>'+countHtml(s,prior)+'<button type="button" data-bv-action="scan-item" data-bv-id="'+E(s.id)+'">Scan product tag</button><button type="button" data-bv-action="new-item" data-bv-id="'+E(s.id)+'">Register unidentified item</button></details>')+'</article>';
 }).join('');
 renderGuided();
}

const isOverview=s=>s.id==='overall'||s.id.startsWith('CC-ANGLE-')||s.id.startsWith('angle-')||s.id.startsWith('extra-');
const auditSlots=()=>active.slots.filter(s=>!isOverview(s));
let focusSlot='',scanMode=null,fixtureVerification=null;
const REVIEW_KEY='C3DGuidedVisitPilotSeparate20261223:review-positions-v1';
let reviewSlot='',reviewMemory={};
try{const raw=JSON.parse(localStorage.getItem(REVIEW_KEY)||'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))reviewMemory=raw}catch{}
function persistReview(){try{localStorage.setItem(REVIEW_KEY,JSON.stringify(reviewMemory));return true}catch{return false}}
function reviewPosition(v){const x=reviewMemory[v.key];return x&&typeof x==='object'&&typeof x.slot==='string'?x:null}
function rememberReview(){if(!histSelected||!reviewSlot)return true;reviewMemory[histSelected]={slot:reviewSlot,previous:comparePrevious||null};return persistReview()}
function openReview(key,resume=false,preferredSlot=''){
 if(busy)return;const v=visits.find(x=>x.key===key);if(!v)return;
 if(histSelected&&histSelected!==key)rememberReview();
 const remembered=resume?reviewPosition(v):null;histSelected=key;reviewSlot=remembered?.slot||preferredSlot||v.slots[0]?.id||'';comparePrevious=remembered?.previous||null;
 fillHistoryLocations(v.location);renderHistory();el('bvCompare').scrollIntoView({block:'start'});
}
function stopReview(pause,returnCurrent=false){
 const key=histSelected;if(!key)return;let durable=true;
 if(pause)durable=rememberReview();else{delete reviewMemory[key];persistReview()}
 histSelected=null;reviewSlot='';comparePrevious=null;el('bvCompare').hidden=true;el('bvCompare').innerHTML='';renderHistory();
 note(pause?(durable?'Review paused. Choose Resume review for this visit when ready.':'Review paused for this session only; browser storage is unavailable.'):'Review exited. Saved photographs and visit records are unchanged.');
 if(returnCurrent&&active?.key===key){const area=focusSlot&&el('bv-slot-'+focusSlot);(area&&!area.hidden?area:el('bvActive')).scrollIntoView({block:'start'})}
 else (pause?el('bvHistory'):el('bvStart')).scrollIntoView({block:'start'});
}

function stockSignature(rows,location){return rows.filter(b=>b.location===location&&Number(b.qty)!==0).map(b=>[b.id,b.productId,Number(b.qty)]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))}
function auditSummary(){
 const slots=auditSlots(), confirmed=slots.filter(s=>s.countsConfirmed&&!pendingItems(s).length), byId=new Map();
 for(const s of confirmed)for(const c of s.counts||[]){const p=resolveProduct(c.productId),id=p?.id||c.productId;const a=byId.get(id)||{productId:id,name:p?.name||c.name,sku:p?.sku||c.sku,qty:0,value:0};a.qty+=Number(c.qty);a.value+=Number(c.qty)*(c.unitRetail??Number(p?.retail||0));byId.set(id,a)}
 const existing=new Map();for(const b of balances.filter(b=>b.location===active.location)){const p=resolveProduct(b.productId),id=p?.id||b.productId;existing.set(id,(existing.get(id)||0)+Number(b.qty||0))}
 const complete=slots.length>0&&confirmed.length===slots.length;
 const rows=[...byId].map(([id,a])=>({...a,recorded:existing.get(id)||0}));if(complete)for(const [id,qty] of existing)if(qty>0&&!byId.has(id)){const p=resolveProduct(id);rows.push({productId:id,name:p?.name||'Unknown product',sku:p?.sku||id,qty:0,recorded:qty,value:0})}
 return {stockBaseline:stockSignature(balances,active.location),slots:slots.length,confirmed:confirmed.length,units:rows.reduce((n,x)=>n+x.qty,0),value:rows.reduce((n,x)=>n+x.value,0),complete,rows};
}
function renderAuditSummary(){
 const frozen=active.openingInventory;const a=frozen?{...frozen,confirmed:frozen.areaCount,slots:frozen.areaCount,complete:true}:auditSummary();el('bvAuditSummary').innerHTML='<div class="bvNote"><h3>Physical inventory review</h3><b>'+a.confirmed+' / '+a.slots+' inspection areas confirmed</b><p>'+a.units+' counted saleable units · '+money(a.value)+' confirmed retail value</p><p>'+ (a.complete?'All display counts confirmed. Review differences against current stock.':'Partial count only. Uninspected stock is not assumed missing.') +'</p><div class="bvScroll"><table><tr><th>Product</th><th>Counted</th><th>Recorded</th><th>Difference</th></tr>'+a.rows.map(x=>'<tr><td>'+E(x.sku)+' · '+E(x.name)+'</td><td>'+x.qty+'</td><td>'+x.recorded+'</td><td>'+ (a.complete?(x.qty-x.recorded):'Pending')+'</td></tr>').join('')+'</table></div><p>Finishing saves the count only. No sales or transfers are recorded.</p></div>'+ (frozen?(active.reconciliation?'<p class="bvNote">Stock correction applied '+E(active.reconciliation.appliedAt)+' · '+active.reconciliation.changed+' product balances changed.</p>':frozen.stockBaseline&&frozen.date===today()?'<button type="button" class="primary" id="bvApplyAudit">Review & apply stock corrections</button>':'<p class="bvNote">This historical snapshot cannot be applied to today’s inventory. Start a current full count.</p>'):'');if(el('bvApplyAudit'))el('bvApplyAudit').onclick=reviewReconciliation;
}
function renderGuided(){
 const is=!!active.guidedVersion,step=Number(active.step||0);
 el('bvGuided').hidden=!is;el('bvNextStep').hidden=!is||step===3||active.status==='complete';el('bvNextStep').disabled=false;el('bvNextStep').textContent=step===0?'Start arrival photos →':step===1?'Start departure photos →':'Review & finish →';el('bvPreviousStep').hidden=!is||step===0||!!active.openingInventory;el('bvFinish').hidden=!!active.openingInventory||is&&step!==3;
 el('bvDetails').hidden=is&&step!==0&&step!==3;el('bvPhotoStage').hidden=is&&step!==1&&step!==2;el('bvAuditSummary').hidden=!is||step!==3;
 if(!is){el('bvPhase').hidden=false;return;}
 const names=['Arrival & layout','Arrival photos','Departure photos & counts','Review and finish'];
 el('bvGuided').innerHTML='<div class="bvNote"><b>Step '+(step+1)+' of 4 · '+names[step]+'</b><p>'+['Check the location, visit details and its shelf layout.','Photograph each area before touching merchandise. Save and advance one shelf at a time.','After your work is finished, photograph the same areas in the same order. A full inventory visit also requires confirmed counts.','Review counts, required sales report status and missing photos.'][step]+'</p></div>'+(step===0?'<div class="bvNote"><b>'+ (active.layoutConfirmed?'Saved layout is ready':'First visit setup — confirm this location’s display layout')+'</b><p>'+active.slots.length+' named photo areas. '+(active.layoutConfirmed?'Use this same order on every visit.':'Add or rename each case, number its shelves from the top, and confirm the layout for repeat visits.')+'</p><button type="button" id="bvSetupLayout">'+(active.layoutConfirmed?'Review / change layout':'Set up cases and shelves')+'</button></div><label>Visit mode</label><select id="bvAuditMode"><option value="quick">Regular booth visit</option><option value="audit">Opening inventory / full physical count</option></select>':'')+((step===1||step===2)?'<div id="bvCurrentArea" class="bvCurrentArea"></div><div class="actions"><button type="button" id="bvPrevArea">← Previous area</button><button type="button" id="bvNextArea">Next unfinished area →</button><button type="button" id="bvScanFixture">📷 Scan case / shelf QR</button></div><details class="bvDisclosure"><summary>Review or jump to an area</summary><div class="actions"><button type="button" id="bvSkipRemaining">Skip remaining photos with reason</button></div><label>Choose one area</label><select id="bvArea"><option value="">Choose next unfinished area</option>'+active.slots.map((s,i)=>'<option value="'+E(s.id)+'">'+(i+1)+'. '+E(s.name)+' · '+(stepAreaDone(active,s,step)?'Done':'Pending')+'</option>').join('')+'</select><p class="bvTiny">Case and shelf IDs stay attached to the display; product tag scans are not sales.</p></details>':'');
 if(step===0){el('bvAuditMode').value=active.auditMode?'audit':'quick';el('bvAuditMode').onchange=()=>{active.auditMode=el('bvAuditMode').value==='audit';saveActive('Visit mode saved.')};el('bvSetupLayout').onclick=()=>{el('bvTemplate').hidden=false;renderTemplate();el('bvTemplate').scrollIntoView({block:'start'})};if(!active.layoutConfirmed){el('bvTemplate').hidden=false;renderTemplate()} }
 if(step===1||step===2){el('bvTemplate').hidden=true;el('bvPhase').hidden=true;el('bvScanFixture').onclick=()=>openScan('fixture',focusSlot);el('bvArea').onchange=()=>selectArea(el('bvArea').value);el('bvPrevArea').onclick=()=>{const i=active.slots.findIndex(s=>s.id===focusSlot),idx=i<0?active.slots.length-1:Math.max(0,i-1);selectArea(active.slots[idx]?.id,true)};el('bvNextArea').onclick=()=>{selectArea(nextIncomplete(active,step)?.id||'',true)};el('bvSkipRemaining').onclick=async()=>{const why=prompt('Reason for skipping remaining '+(step===1?'arrival':'departure')+' photos:');if(!why?.trim())return;for(const s of active.slots){if(step===1?!arrivalDone(s):!departureDone(s))s[step===1?'arrivalSkip':'skip']=why.trim()}if(await saveActive('Remaining photo reasons saved.'))advanceArea()};selectArea(focusSlot||nextIncomplete(active,step)?.id||'',false)}

 else{el('bvPhase').hidden=false;if(step===3)renderAuditSummary()}
}
function selectArea(id,scroll=true){
 if(!active)return;const step=Number(active.step||0);
 // QR for a whole case opens its first unfinished shelf, never an entire case.
 const exact=active.slots.find(s=>s.id===id),group=id?active.slots.filter(s=>s.id.startsWith(id+'-S')):[];
 const chosen=exact||group.find(s=>!stepAreaDone(active,s,step))||group[0]||(!id?nextIncomplete(active,step):null);
 focusSlot=chosen?.id||'';if(fixtureVerification&&(fixtureVerification.key!==active.key||fixtureVerification.slot!==focusSlot||fixtureVerification.step!==step))fixtureVerification=null;const sel=el('bvArea');if(sel)sel.value=focusSlot;
 for(const s of active.slots){const node=el('bv-slot-'+s.id);if(node)node.hidden=s.id!==focusSlot}
 const current=el('bvCurrentArea');if(current){
 const index=active.slots.findIndex(s=>s.id===focusSlot),next=nextIncomplete(active,step),done=active.slots.filter(s=>stepAreaDone(active,s,step)).length;
 current.innerHTML=chosen?'<span class="bvStatus '+(step===1?'bvWait':'bvGood')+'">'+(step===1?'ARRIVAL — before work':'DEPARTURE — after work')+'</span><h3>Area '+(index+1)+' of '+active.slots.length+' · '+E(chosen.name)+'</h3><p>'+done+' / '+active.slots.length+' completed · ID: '+E(chosen.id)+'</p>'+(fixtureVerification?'<p class="bvGood bvStatus">'+E(fixtureVerification.text)+'</p>':'')+'<p>'+(stepAreaDone(active,chosen,step)?(safePhoto(chosen[step===1?'before':'after']?.src)?'✓ Photo saved. Review the picture below and tap Next area when ready.':'Skip reason recorded. Select the next unfinished area to continue.'):step===2&&departureDone(chosen)&&active.auditMode?'Photo saved. Review and confirm counts for this shelf to continue.':'Take the photo below. The saved picture stays visible until you choose Next area.')+'</p>': '<h3>✅ '+(step===1?'Arrival photos complete — work your booth now':'Departure checklist complete')+'</h3><p>'+(step===1?'Restock and arrange merchandise. When you finish working, tap Start departure photos.':'Review the visit and finish before leaving.')+'</p>';
 el('bvNextArea').disabled=!next;el('bvPrevArea').disabled=index===0;
 el('bvNextStep').disabled=!!next;
 el('bvNextStep').textContent=step===1?'Start departure photos →':'Review & finish →';
 }
 if(scroll)(current||el('bvProgress')).scrollIntoView({block:'start',behavior:'smooth'});
}
function advanceArea(){if(!active?.guidedVersion)return;const step=Number(active.step||0);if(step===1||step===2){focusSlot='';selectArea(nextIncomplete(active,step)?.id||'',true)}}
async function goStep(delta){
 if(!active||busy)return;if(active.openingInventory)return note('This opening count is archived. Start a new visit for updated counts.',true);readDetails();const step=Number(active.step||0),next=Math.max(0,Math.min(3,step+delta));
 if(delta>0&&step===0&&!active.layoutConfirmed){el('bvTemplate').hidden=false;renderTemplate();el('bvTemplate').scrollIntoView({block:'start'});return note('Confirm this location’s case and shelf layout before starting photos.',true)}
 if(delta>0&&step===0&&(!active.type||(active.type==='open'&&!active.traffic)))return note('Select the visit type and shopper traffic before continuing.',true);
 if(delta>0&&step===1&&active.slots.some(s=>!arrivalDone(s)))return note('Finish arrival photos or record a skip reason before continuing.',true);
 if(delta>0&&step===2&&active.slots.some(s=>!departureDone(s)))return note('Finish departure photos or record a skip reason before continuing.',true);
 if(delta>0&&step===2&&pendingVisitCount(active))return note('Resolve or exclude pending identifications, or save and resume later.',true);
 if(delta>0&&step===2&&active.auditMode&&(!auditSlots().length||auditSlots().some(s=>!s.countsConfirmed||pendingItems(s).length)))return note('Confirm every inventory area before completing a full count.',true);
 active.step=next;active.photoPhase=next<=1?'arrival':'departure';focusSlot='';el('bvTemplate').hidden=true;if(await saveActive('Step saved.'))el('bvActive').scrollIntoView({block:'start'});
}
el('bvNextStep').onclick=()=>goStep(1);el('bvPreviousStep').onclick=()=>goStep(-1);
const scanner=document.createElement('dialog');scanner.id='bvScanner';scanner.innerHTML='<h2>Scan identification</h2><p id="bvScanNote"></p><label>Scan or type code</label><input id="bvScanValue" autocomplete="off" autocapitalize="characters" placeholder="CC-C04-S01 or product SKU"><div class="actions"><button type="button" class="primary" id="bvScanGo">Use code</button><button type="button" id="bvScanCam">Camera scan</button><button type="button" id="bvScanClose">Cancel</button></div><input hidden type="file" accept="image/*" capture="environment" id="bvScanPhoto"><p id="bvScanStatus" role="status"></p>';page.append(scanner);
function openScan(mode,id){if(!active||busy)return;scanMode={mode,id,key:active.key,source:'typed'};el('bvScanNote').textContent=mode==='fixture'?'Use Camera scan inside Command Center, or type the printed fixture ID. A shelf code selects the exact shelf; a case code selects its next unfinished shelf. '+(getSlot(id)?'Current area: '+getSlot(id).name:''):'Scan the merchandise price tag (Code 128 / UPC), or enter its product code.';el('bvScanValue').value='';el('bvScanStatus').textContent='BarcodeDetector' in window?'':'Camera decoding may be unavailable in this browser; type the printed code instead.';scanner.showModal();el('bvScanValue').focus()}
async function useScan(){const code=el('bvScanValue').value.trim().toUpperCase(),m=scanMode;if(!m||active?.key!==m.key||!code)return;
 if(m.mode==='fixture'){
  const exact=active.slots.find(s=>s.id.toUpperCase()===code),group=active.slots.filter(s=>s.id.toUpperCase().startsWith(code+'-S'));
  if(!exact&&!group.length)return el('bvScanStatus').textContent='Not a registered area in this visit. Check the printed code and location.';
  const step=Number(active.step||0),target=exact||group.find(s=>!stepAreaDone(active,s,step))||group[0];
  if(m.id&&m.id!==target.id&&!confirm('This code selects '+target.name+' rather than the current '+(getSlot(m.id)?.name||'area')+'. Go to that area?'))return;
  fixtureVerification={key:active.key,slot:target.id,step,text:exact?(m.source==='camera'?'Shelf QR matched — ':'Shelf code selected — ')+target.name:'Case code selected — check the shelf number.'};
  scanner.close();selectArea(target.id);return;
 }
 const p=matchProduct(code);if(!p)return el('bvScanStatus').textContent='No matching product code. Search inventory or close this window and use Register unidentified item.';
 const n=prompt('Confirm '+p.name+' ('+p.sku+') · '+money(Number(p.retail||0))+' each. Total visible quantity on this shelf:',String(getSlot(m.id)?.counts.find(x=>x.productId===p.id)?.qty??1));if(n===null)return;if(!/^\d+$/.test(n)||Number(n)>1000)return el('bvScanStatus').textContent='Enter a whole quantity from 0 to 1000.';scanner.close();await addCount(m.id,p,Number(n));
}
el('bvScanValue').oninput=()=>{if(scanMode)scanMode.source='typed'};el('bvScanGo').onclick=useScan;el('bvScanValue').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();useScan()}};el('bvScanClose').onclick=()=>scanner.close();
el('bvScanCam').onclick=()=>{if(!('BarcodeDetector' in window)){el('bvScanStatus').textContent='Camera decoding is unavailable in this browser. Type the printed ID or use your scanner.';return}el('bvScanPhoto').value='';el('bvScanPhoto').click()};
el('bvScanPhoto').onchange=async()=>{const f=el('bvScanPhoto').files?.[0];if(!f)return;try{const supported=await BarcodeDetector.getSupportedFormats();const formats=['qr_code','code_128','upc_a','upc_e','ean_13','ean_8'].filter(x=>supported.includes(x));if(!formats.length)throw Error('Unsupported barcode formats');const im=await createImageBitmap(f);try{const results=await new BarcodeDetector({formats}).detect(im);if(results.length!==1)throw Error('Photograph exactly one clear code');el('bvScanValue').value=results[0].rawValue;if(scanMode)scanMode.source='camera';el('bvScanStatus').textContent='Code detected. Tap Use code to confirm.'}finally{im.close()}}catch(e){el('bvScanStatus').textContent=e.message+'; type the printed code or retry.'}};

const newItem=document.createElement('dialog');newItem.id='bvNewItem';newItem.innerHTML='<h2>Register unidentified merchandise</h2><p id="bvNewItemArea"></p><p class="bvNote">Check for an existing product first. This creates a new product record and counts it in this audit, but does not add to the stock ledger until you apply the complete audit.</p><label>Product photo (required)</label><input id="bvNewItemPhoto" type="file" accept="image/*" capture="environment"><label>Description</label><input id="bvNewItemName" maxlength="140"><label>Category</label><select id="bvNewItemCategory"></select><div class="bvFormGrid"><div><label>Retail price ($)</label><input id="bvNewItemPrice" type="number" min="0" step="0.01"></div><div><label>Quantity on this shelf</label><input id="bvNewItemQty" type="number" min="1" max="1000" value="1"></div></div><label>Source</label><select id="bvNewItemSource"><option>Made by C3D</option><option>Purchased for resale</option><option>Other / unknown</option></select><p id="bvNewItemStatus" role="status"></p><div class="actions"><button type="button" class="primary" id="bvNewItemSave">Save product and count</button><button type="button" id="bvNewItemCancel">Cancel</button></div>';page.append(newItem);
let newItemTarget=null;
function openNewItem(id,pendingId=null){if(!active||busy||active.openingInventory)return;if(!active.auditMode)return note('Use a full physical inventory audit to register undocumented merchandise here.',true);const slot=getSlot(id);if(!slot||isOverview(slot))return;newItemTarget={key:active.key,id,pendingId};el('bvNewItemArea').textContent=active.location+' · '+slot.name;el('bvNewItemName').value=pendingItems(slot).find(q=>q.id===pendingId)?.note||'';el('bvNewItemPrice').value='';el('bvNewItemQty').value='1';el('bvNewItemPhoto').value='';el('bvNewItemCategory').innerHTML=prefixes.map(([code,name])=>'<option value="'+E(code)+'">'+E(code+' — '+name)+'</option>').join('');el('bvNewItemStatus').textContent='';newItem.showModal()}
el('bvNewItemCancel').onclick=()=>{if(!busy)newItem.close()};newItem.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
el('bvNewItemSave').onclick=async()=>{
 if(busy||!active||active.key!==newItemTarget?.key||active.openingInventory)return;
 const name=el('bvNewItemName').value.trim(),category=el('bvNewItemCategory').value,priceText=el('bvNewItemPrice').value,retail=Number(priceText),qty=Number(el('bvNewItemQty').value),f=el('bvNewItemPhoto').files?.[0],status=el('bvNewItemStatus'),source=el('bvNewItemSource').value;
 if(!name||!category||priceText===''||!Number.isFinite(retail)||retail<0||!Number.isSafeInteger(qty)||qty<1||qty>1000||!f)return status.textContent='Enter photo, description, category, price and a whole quantity (1–1000).';
 if(products.some(p=>p.name.trim().toLowerCase()===name.toLowerCase()))return status.textContent='A product with this name exists. Select it in the shelf review instead; no duplicate was created.';
 if(!confirm('Create a new product record for '+name+' and count '+qty+' on this shelf? This does not change recorded location stock.'))return;
 busy=true;el('bvNewItemSave').disabled=true;
 try{const photo=await compressPhoto(f);if(!safePhoto(photo))throw Error('Unsupported photograph');if(active?.key!==newItemTarget.key)throw Error('Visit changed');readDetails();const sku=nextSKU(category), product={id:uuid(),sku,name,category,type:category,retail,cost:null,source,supplier:source==='Made by C3D'?'C3D':'',notes:'Registered during physical inventory audit',photo,photos:[photo],thumbnailIndex:0,showInCatalog:false,updatedAt:new Date().toISOString()};
 const draft=copy(active),slot=draft.slots.find(s=>s.id===newItemTarget.id);if(!slot)throw Error('Shelf changed');slot.counts.push({productId:product.id,sku,name,qty,unitRetail:retail});if(newItemTarget.pendingId){const q=pendingItems(slot).find(q=>q.id===newItemTarget.pendingId);addReviewedRegion(slot,q?.region,product);slot.pendingItems=pendingItems(slot).filter(q=>q.id!==newItemTarget.pendingId);}slot.countsConfirmed=false;draft.updatedAt=new Date().toISOString();
 await rev8Transaction([PRODUCTS,META],state=>{const existing=state[META].find(r=>r.key===draft.key);if(!existing||existing.updatedAt!==original?.updatedAt)throw Error('Visit changed. Reopen to avoid overwriting.');if(state[PRODUCTS].some(p=>productCodes(p).includes(sku)||(!p.mergedInto&&String(p.name).trim().toLowerCase()===name.toLowerCase())))throw Error('Product name or code now exists. Reopen and select existing item.');return {writes:[[PRODUCTS,product],[META,draft]]}});
 active=copy(draft);original=copy(draft);const i=visits.findIndex(v=>v.key===draft.key);if(i>=0)visits[i]=draft;else visits.push(draft);
 newItem.close();renderPendingVisits();await refresh();refreshProductsList();fillDetails();renderActive();renderHistory();renderWeekly();note(sku+' registered for this shelf. Confirm the full count when finished.');
 }catch(e){status.textContent=e.message;if(!newItem.open)note('Product saved but refresh failed: '+e.message,true)}finally{busy=false;el('bvNewItemSave').disabled=false}
};
// Pure, transaction-safe plan: exact baseline check, stable product IDs, no sales.
function reconciliationPlan(record,stock,productRows){
 const a=record.openingInventory;if(!a||record.status!=='complete'||record.reconciliation||!Array.isArray(a.stockBaseline)||!Array.isArray(a.rows)||!a.areaCount)throw Error('Completed, unreconciled opening audit required.');
 if(JSON.stringify(stockSignature(stock,record.location))!==JSON.stringify(a.stockBaseline))throw Error('Stock changed since the count. Start a fresh audit or manually reconcile. No corrections saved.');
 const rows=a.rows, ids=new Set(),writes=[];
 for(const row of rows){const id=row.productId;if(!id||ids.has(id)||!Number.isSafeInteger(row.qty)||row.qty<0)throw Error('Invalid or duplicate audit product. No corrections saved.');ids.add(id);const p=productRows.find(x=>x.id===id&&!x.mergedInto);if(!p)throw Error('Product was deleted or merged. Reconcile manually.');const existing=stock.filter(b=>b.productId===id&&b.location===record.location);if(existing.some(b=>b.id!==id+'|'+record.location)||existing.length>1)throw Error('Nonstandard balance requires manual reconciliation.');const before=Number(existing[0]?.qty||0);if(before!==row.recorded)throw Error('Recorded quantity differs from snapshot.');if(before!==row.qty)writes.push({id:id+'|'+record.location,productId:id,location:record.location,qty:row.qty})}
 for(const b of stock.filter(b=>b.location===record.location&&b.qty!==0))if(!ids.has(b.productId))throw Error('An existing balance was not reviewed. No corrections saved.');
 return writes;
}
function reviewReconciliation(){
 if(busy||!active?.openingInventory||active.reconciliation)return;
 const a=active.openingInventory;if(a.date!==today())return note('Historical snapshots cannot overwrite current inventory. Start a current audit.',true);
 const changed=a.rows.filter(r=>r.qty!==r.recorded),inc=changed.filter(r=>r.qty>r.recorded).reduce((n,r)=>n+r.qty-r.recorded,0),dec=changed.filter(r=>r.qty<r.recorded).reduce((n,r)=>n+r.recorded-r.qty,0);
 if(!confirm('Apply the complete physical inventory for '+active.location+'? '+changed.length+' product balances change; '+inc+' units added, '+dec+' removed from recorded stock. This is a count correction, not a sale or a transfer. Confirm only after reviewing all differences and any unrecorded sales or stock moves.'))return;
 applyReconciliation();
}
async function applyReconciliation(){
 if(busy||!active?.openingInventory||active.reconciliation||active.date!==today())return;
 busy=true;let committed=false;try{const key=active.key;const result=await rev8Transaction([PRODUCTS,STOCK,META],state=>{
 const record=state[META].find(r=>r.key===key);if(!record||record.updatedAt!==original?.updatedAt||record.date!==today())throw Error('Visit changed. Reopen before applying.');const plan=reconciliationPlan(record,state[STOCK],state[PRODUCTS]);
 const appliedAt=new Date().toISOString(),auditKey='business:opening-reconciliation:'+key;
 if(state[META].some(r=>r.key===auditKey))throw Error('This opening snapshot was already applied.');
 const correction={key:auditKey,kind:'opening-reconciliation',visitKey:key,date:record.date,location:record.location,appliedAt,changes:record.openingInventory.rows.filter(x=>x.qty!==x.recorded).map(x=>({productId:x.productId,sku:x.sku,name:x.name,before:x.recorded,after:x.qty})),openingUnits:record.openingInventory.units,openingValue:record.openingInventory.value};
 const saved={...record,updatedAt:appliedAt,reconciliation:{appliedAt,changed:plan.length,auditKey}};return {result:saved,writes:[...plan.map(x=>[STOCK,x]),[META,correction],[META,saved]]};
 });committed=true;active=copy(result);original=copy(result);const i=visits.findIndex(v=>v.key===key);if(i>=0)visits[i]=result;await refresh();fillDetails();renderActive();renderHistory();renderWeekly();note('Opening inventory corrections applied and audited. No sales recorded.');
 }catch(e){note((committed?'Stock correction saved; refresh failed: ':'NOT APPLIED: ')+e.message,true)}finally{busy=false}
}
async function switchPhase(phase){
 if(!active||busy)return;
 if(phase==='departure'&&active.photoWorkflow===2&&active.slots.some(s=>!arrivalDone(s)))return note('Complete the arrival photos or skip each missing arrival with a reason before moving on.',true);
 active.photoPhase=phase;
 if(await saveActive(phase==='arrival'?'Arrival checklist — before work.':'Departure checklist — after work.'))el('bvProgress').scrollIntoView({block:'start'});
}
function pendingItems(s){return Array.isArray(s.pendingItems)?s.pendingItems:[]}
function pendingVisitCount(v){return v.slots.reduce((n,s)=>n+pendingItems(s).length,0)}
function pendingHtml(s){const rows=pendingItems(s);return rows.length?'<div class="bvNote"><h4>Needs identification ('+rows.length+')</h4>'+rows.map(q=>'<div class="bvRow"><img src="'+E(q.src)+'" alt="Unidentified item" style="width:72px;height:72px;object-fit:contain"><div style="flex:1">'+E(q.note)+'<br><small>Not counted yet</small></div><div class="actions"><button data-bv-action="compare-pending" data-bv-id="'+E(s.id)+'" data-bv-index="'+E(q.id)+'">Compare photo</button><button data-bv-action="resolve-pending" data-bv-id="'+E(s.id)+'" data-bv-index="'+E(q.id)+'">Match existing</button><button data-bv-action="new-pending" data-bv-id="'+E(s.id)+'" data-bv-index="'+E(q.id)+'">Register new</button><button data-bv-action="exclude-pending" data-bv-id="'+E(s.id)+'" data-bv-index="'+E(q.id)+'">Exclude / duplicate</button></div></div>').join('')+'</div>':''}
function renderPendingVisits(){let target=el('bvPendingVisits');if(!target){target=document.createElement('div');target.id='bvPendingVisits';el('bvStart').append(target)}const list=visits.filter(v=>pendingVisitCount(v));target.innerHTML=list.length?'<h3>Merchandise to identify</h3><p class="note">Open the exact shelf and compare its saved crops at home. Unmatched items are not posted as stock.</p>'+list.map(v=>'<div class="bvNote"><b>'+E(v.location)+' · '+E(v.date)+' · '+pendingVisitCount(v)+' pending</b>'+v.slots.filter(s=>pendingItems(s).length).map(s=>'<div class="bvRow"><span>'+E(s.name)+' · '+pendingItems(s).length+' unidentified</span><button type="button" data-bv-open="'+E(v.key)+'" data-bv-pending-slot="'+E(s.id)+'">Review shelf</button></div>').join('')+'</div>').join(''):'';
}
function countHtml(s,prior){
 const counts=Array.isArray(s.counts)?s.counts:[];
 const rows=counts.map((c,i)=>'<div class="bvRow"><span><b>'+E(c.name)+'</b> '+E(c.sku||'')+' · '+c.qty+' × '+money(c.unitRetail??Number(resolveProduct(c.productId)?.retail||0))+'</span><div class="actions"><button type="button" data-bv-action="edit-count" data-bv-id="'+E(s.id)+'" data-bv-index="'+i+'">Change</button><button type="button" data-bv-action="remove-count" data-bv-id="'+E(s.id)+'" data-bv-index="'+i+'">Remove</button></div></div>').join('');
 const before=prior?.slot.counts||[];const canonical=c=>resolveProduct(c.productId)?.id||c.productId||c.sku;const current=new Map();for(const c of counts)current.set(canonical(c),(current.get(canonical(c))||0)+c.qty);
 const priorTotals=new Map();for(const c of before){const key=canonical(c),x=priorTotals.get(key)||{c,qty:0};x.qty+=c.qty;priorTotals.set(key,x)}
 const missing=prior&&s.countsConfirmed?[...priorTotals.values()].map(({c,qty})=>({c,qty:Math.max(0,qty-(current.get(canonical(c))||0))})).filter(x=>x.qty>0):[];
 return pendingHtml(s)+rows+'<div class="bvItemLine"><div><label>Find product (name or SKU)</label><input data-bv-product="'+E(s.id)+'" list="bvProducts" placeholder="STP, TBL-..." autocomplete="off"></div><div><label>Visible qty</label><input data-bv-qty="'+E(s.id)+'" type="number" min="0" max="1000" value="1"></div><button type="button" data-bv-action="add-count" data-bv-id="'+E(s.id)+'">Add</button></div><div class="actions" style="margin-top:8px"><button type="button" data-bv-action="crop" data-bv-id="'+E(s.id)+'" '+(!safePhoto(s.after?.src)&&!s.afterExtras?.some(x=>safePhoto(x.src))?'disabled':'')+'>Identify item from photo</button><button type="button" class="primary" data-bv-action="confirm-counts" data-bv-id="'+E(s.id)+'">Confirm full visible counts</button></div>'+(prior?'<p class="note">Previous confirmed baseline: '+E(prior.visit.date)+' · '+before.length+' products.</p>':'<p class="note">No confirmed previous product count. Confirm this visit as the baseline.</p>')+(prior&&s.countsConfirmed?'<h4>Suggested restock — missing from display</h4>'+(missing.length?missing.map(({c,qty})=>{const p=resolveProduct(c.productId),available=balances.filter(b=>b.productId===(p?.id||c.productId)&&b.location==='Home / Available').reduce((n,b)=>n+Number(b.qty||0),0);return '<div class="bvRow"><span>'+E(c.name)+' · '+qty+' fewer visible</span>'+badge('Home / Available: '+available,available>=qty?'Good':'Wait')+'</div>'}).join(''):'<p>No decrease in previously confirmed visible products.</p>')+'<p class="note">Check for moves, obscured items and sales reports. Suggestions are not confirmed sales or theft.</p>':'');
}
function refreshProductsList(){let dl=el('bvProducts');if(!dl){dl=document.createElement('datalist');dl.id='bvProducts';page.append(dl)}dl.innerHTML=products.filter(p=>p.sku).map(p=>'<option value="'+E(p.sku+' — '+p.name)+'"></option>').join('')}
function matchProduct(value){value=value.trim().toLowerCase();return products.find(p=>productCodes(p).some(code=>code.toLowerCase()===value)||p.sku?.toLowerCase()===value||(p.sku+' — '+p.name).toLowerCase()===value)||products.find(p=>p.name.toLowerCase()===value)}
async function addCount(slotId,p,qty,region=null){
 const slot=getSlot(slotId);if(active?.openingInventory||!slot||!p||!Number.isSafeInteger(qty)||qty<0||qty>1000)return note('Select an existing product and enter a whole quantity from 0 to 1000.',true);
 readDetails();const c=slot.counts.find(x=>x.productId===p.id);if(c)c.qty=qty;else slot.counts.push({productId:p.id,sku:p.sku,name:p.name,qty,unitRetail:Number(p.retail||0)});
 if(c)c.unitRetail=Number(p.retail||0);if(qty===0)removeReviewedProduct(slot,p.id);else addReviewedRegion(slot,region,p);slot.countsConfirmed=false;const saved=await saveActive('Visible count saved; confirm full shelf counts when finished.');if(!saved&&original)active=copy(original);return saved;
}
function photoPick(id,kind,camera){if(busy||!active||active.openingInventory)return;pick={key:active.key,id,kind,camera};const input=el(camera?'bvCamera':'bvGallery');input.value='';input.click()}
function photoQualityPixels(data,w,h){
 const gray=new Float32Array(w*h);let sum=0,dark=0,clip=0;
 for(let i=0;i<gray.length;i++){let v=.2126*data[4*i]+.7152*data[4*i+1]+.0722*data[4*i+2];gray[i]=v;sum+=v;if(v<35)dark++;if(v>245)clip++}
 let edge=0,gradient=0,n=0,detail=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,v=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w],dx=gray[i+1]-gray[i-1],dy=gray[i+w]-gray[i-w];edge+=v*v;gradient+=dx*dx+dy*dy;if(Math.abs(v)>22)detail++;n++}
 return {mean:sum/gray.length,sharpness:edge/Math.max(n,1),edgeRatio:edge/Math.max(gradient,1),detail:detail/Math.max(n,1),dark:dark/gray.length,clip:clip/gray.length}
}
function qualityWarnings(q){
 const warnings=[];
 if(q.mean<75||q.dark>.55)warnings.push('Lighting: photo may be too dark.');
 if(q.clip>.60)warnings.push('Lighting: photo may be overexposed.');
 // Conservative advisory, not a focus guarantee: thin detail and low Laplacian/gradient ratio
 // can also occur in correctly focused, low-texture merchandise.
 if(q.sharpness<65||q.detail<.009||q.edgeRatio<.08)warnings.push('Sharpness: possible blur or insufficient fine detail. Zoom in before keeping.');
 return warnings;
}
function loadImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Cannot read photo for quality check'));im.src=src})}
function pixelsFromImage(im,w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,w,h);return ctx.getImageData(0,0,w,h).data}
function fingerprint(im){const pix=pixelsFromImage(im,16,16),rgb=[];for(let i=0;i<pix.length;i+=4)rgb.push(pix[i],pix[i+1],pix[i+2]);return {ratio:im.width/Math.max(1,im.height),rgb}}
function sameViewScore(a,b){
 if(!a||!b||!Array.isArray(a.rgb)||!Array.isArray(b.rgb)||a.rgb.length!==768||b.rgb.length!==768||Math.abs(Math.log(a.ratio/b.ratio))>.24)return Infinity;
 let best=Infinity;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  let va=0,vb=0,n=0;for(let y=1;y<15;y++)for(let x=1;x<15;x++){let i=(y*16+x)*3,j=((y+dy)*16+x+dx)*3;va+=(a.rgb[i]+a.rgb[i+1]+a.rgb[i+2])/3;vb+=(b.rgb[j]+b.rgb[j+1]+b.rgb[j+2])/3;n++}
  const exposure=va/n-vb/n;if(Math.abs(exposure)>45)continue;
  let delta=0;for(let y=1;y<15;y++)for(let x=1;x<15;x++){let i=(y*16+x)*3,j=((y+dy)*16+x+dx)*3;for(let k=0;k<3;k++)delta+=Math.abs(a.rgb[i+k]-b.rgb[j+k]-exposure)}
  best=Math.min(best,delta/(3*n)+Math.abs(exposure)*.08);
 }
 return best
}
const photoFingerCache=new Map();
async function fingerprintOf(p){if(p.fingerprint?.rgb?.length===768)return p.fingerprint;const key=p.id;if(key&&photoFingerCache.has(key))return photoFingerCache.get(key);const sig=fingerprint(await loadImage(p.src));if(key){photoFingerCache.set(key,sig);if(photoFingerCache.size>80)photoFingerCache.delete(photoFingerCache.keys().next().value)}return sig}
async function duplicateShelf(v,target,kind,src,sig){
 const field=kind.startsWith('before')?'before':'after',candidates=[];
 for(const slot of v.slots){if(slot.id===target)continue;for(const p of [slot[field],...(slot[field+'Extras']||[])]){if(!safePhoto(p?.src))continue;if(p.src===src)return {slot,photo:p,exact:true};candidates.push({slot,photo:p})}}
 if(!sig)return null;
 // Check recent captures, plus the immediately preceding area. Avoid decoding a whole location on a tablet.
 const prior=v.slots[v.slots.findIndex(s=>s.id===target)-1]?.id;
 candidates.sort((a,b)=>(b.slot.id===prior)-(a.slot.id===prior)||String(b.photo.capturedAt||'').localeCompare(String(a.photo.capturedAt||'')));
 let best=null;for(const c of candidates.slice(0,10)){try{const score=sameViewScore(sig,await fingerprintOf(c.photo));if(score<=15&&(!best||score<best.score))best={...c,score}}catch{}}
 return best
}
async function visibleShelfCode(f,v,target){
 if(!('BarcodeDetector' in window)||typeof createImageBitmap!=='function')return null;
 try{const formats=await BarcodeDetector.getSupportedFormats();if(!formats.includes('qr_code'))return null;
 const im=await createImageBitmap(f);let codes;try{codes=await new BarcodeDetector({formats:['qr_code']}).detect(im)}finally{im.close()}
 const recognized=[...new Set(codes.map(x=>v.slots.find(s=>s.id.toUpperCase()===String(x.rawValue||'').trim().toUpperCase())?.id).filter(Boolean))];
 if(recognized.length===1&&recognized[0]!==target)return v.slots.find(s=>s.id===recognized[0]);
 }catch{}return null
}
const photoCheckDialog=document.createElement('dialog');photoCheckDialog.id='bvPhotoCheck';
photoCheckDialog.innerHTML='<h2>Check this photo</h2><p id="bvPhotoCheckArea"></p><img id="bvPhotoCheckImage" alt="New photo awaiting review"><div id="bvPhotoCheckWarnings" role="status"></div><div id="bvPhotoCheckReference" hidden><p id="bvPhotoCheckReferenceLabel"></p><img id="bvPhotoCheckReferenceImage" alt="Similar photo saved for another area"></div><div class="actions"><button type="button" class="primary" id="bvPhotoCheckRetake">Retake / discard new photo</button><button type="button" id="bvPhotoCheckKeep">Keep photo anyway</button></div><p class="bvTiny">Warnings are suggestions, not proof of focus or shelf identity. Nothing is saved until you choose.</p>';page.append(photoCheckDialog);
function confirmPhotoWarnings(src,area,warnings,similar){
 return new Promise(resolve=>{
  el('bvPhotoCheckArea').textContent=area;
  el('bvPhotoCheckImage').src=src;
  el('bvPhotoCheckWarnings').innerHTML=warnings.map(w=>'<div class="'+(/Wrong shelf|duplicate|matches/i.test(w)?'bvBad':'bvWait')+'">'+E(w)+'</div>').join('');
  el('bvPhotoCheckReference').hidden=!similar;
  if(similar){el('bvPhotoCheckReferenceLabel').textContent='Similar saved view: '+similar.slot.name;el('bvPhotoCheckReferenceImage').src=similar.photo.src}
  let settled=false;const end=keep=>{if(settled)return;settled=true;photoCheckDialog.close();el('bvPhotoCheckImage').src='';el('bvPhotoCheckReferenceImage').src='';resolve(keep)};
  el('bvPhotoCheckKeep').onclick=()=>end(true);el('bvPhotoCheckRetake').onclick=()=>end(false);photoCheckDialog.oncancel=e=>{e.preventDefault();end(false)};photoCheckDialog.showModal();
 });
}
async function receivePhoto(input){
 const f=input.files?.[0],p=pick;input.value='';pick=null;if(!f||!p||!active||p.key!==active.key||busy)return;
 const s=getSlot(p.id);if(!s)return;if(!p.kind.endsWith('Extras')&&s[p.kind]&&!confirm('Replace this visit’s '+p.kind+' photo? Older visit photos are kept.'))return;
 busy=true;note('Checking photo quality and nearby shelf photos…');try{
 const src=await compressPhoto(f);if(!safePhoto(src))throw Error('Unsupported image');if(active?.key!==p.key)throw Error('Visit changed');
 let warnings=[],sig=null,similar=null;try{const im=await loadImage(src),scale=Math.min(1,480/Math.max(im.width,im.height)),w=Math.max(3,Math.round(im.width*scale)),h=Math.max(3,Math.round(im.height*scale));warnings=qualityWarnings(photoQualityPixels(pixelsFromImage(im,w,h),w,h));sig=fingerprint(im)}catch{warnings.push('Automatic quality check unavailable. Review the photo for blur and lighting.')}
 similar=await duplicateShelf(active,p.id,p.kind,src,sig);
 if(similar)warnings.push('Possible duplicate shelf: this image '+(similar.exact?'exactly matches':'looks similar to')+' '+similar.slot.name+'. Check that you are photographing '+s.name+'.');
 const wrong=await visibleShelfCode(f,active,p.id);if(wrong)warnings.push('Wrong shelf? The visible QR code matches '+wrong.name+', not the selected '+s.name+'.');
 if(warnings.length&&!(await confirmPhotoWarnings(src,s.name+' · '+(p.kind.startsWith('before')?'Arrival':'Departure'),warnings,similar))){busy=false;note('Photo not saved. Retake when ready.');if(active.guidedVersion){selectArea(p.id,false);el('bv-slot-'+p.id)?.scrollIntoView({block:'start'})}return}
 if(active?.key!==p.key)throw Error('Visit changed');const photo={id:uuid(),src,capturedAt:new Date().toISOString(),source:p.camera?'camera':'gallery',...(sig?{fingerprint:sig}:{}),...(warnings.length?{qualityWarnings:warnings,warningAcceptedAt:new Date().toISOString()}: {})};if(p.kind.endsWith('Extras')){(s[p.kind]||=[]).push(photo);if(p.kind==='afterExtras')s.countsConfirmed=false;}else s[p.kind]=photo;if(p.kind==='after'){s.skip='';s.countsConfirmed=false;}else if(p.kind==='before'){s.arrivalSkip='';}}catch(e){note('Photo not saved: '+e.message,true);busy=false;return}busy=false;if(active.guidedVersion)focusSlot=p.id;
 if(await saveActive('Photo saved — review the picture for '+s.name+' before continuing.')){
  if(active.guidedVersion)selectArea(p.id,false);
  el('bv-slot-'+p.id)?.scrollIntoView({block:'start',behavior:'smooth'})
 }else if(original?.key===p.key){active=copy(original);try{fillDetails();renderActive()}catch{}}
}
function manage(){if(!active||active.openingInventory)return note('This opening audit is archived. Edit fixtures from a new visit.',true);readDetails();el('bvTemplate').hidden=!el('bvTemplate').hidden;if(!el('bvTemplate').hidden)renderTemplate()}
function renderTemplate(){el('bvTemplate').innerHTML='<h3>Case & shelf layout for '+E(active.location)+'</h3><p class="note">Set these in walking order. The top surface is Shelf 01. Add cases, single displays and photo angles; reorder using the arrows. The same stable IDs are reused on future visits.</p>'+active.slots.map((s,i)=>'<div class="bvRow"><span>'+String(i+1)+'. '+E(s.name)+'<small class="bvTiny" style="display:block">'+E(s.id)+'</small></span><div class="actions"><button type="button" data-bv-action="move-up" data-bv-id="'+E(s.id)+'" '+(i===0?'disabled':'')+'>↑</button><button type="button" data-bv-action="move-down" data-bv-id="'+E(s.id)+'" '+(i===active.slots.length-1?'disabled':'')+'>↓</button><button type="button" data-bv-action="rename" data-bv-id="'+E(s.id)+'">Rename</button><button type="button" data-bv-action="remove-slot" data-bv-id="'+E(s.id)+'">Remove slot</button></div></div>').join('')+'<label>New shelf or display name</label><input id="bvNewSlot" placeholder="e.g. Shelf 3 — Magnets"><button type="button" id="bvAddSlot">Add shelf</button>';el('bvAddSlot').onclick=()=>{const name=el('bvNewSlot').value.trim();if(name)changeTemplate('add',null,name)};if(active.guidedVersion){el('bvTemplate').insertAdjacentHTML('beforeend','<h4>Add a fixture with numbered shelves</h4><label>Case name and position</label><input id="bvFixtureName" placeholder="e.g. Tall wire rack — front"><label>Number of shelves including top</label><input type="number" id="bvFixtureN" min="1" max="20" value="4"><button type="button" id="bvFixtureAdd">Add fixture</button><label>Additional overall photo angle (not counted as inventory)</label><input id="bvAngleName" placeholder="e.g. Left wall close-up"><button type="button" id="bvAngleAdd">Add photo angle</button><div class="bvNote"><label><input type="checkbox" id="bvLayoutVerify" style="width:auto"> I checked the displays and photo order for this location.</label><button type="button" class="primary" id="bvConfirmLayout">Confirm & save layout for future visits</button></div>');el('bvConfirmLayout').onclick=confirmLayout;el('bvFixtureAdd').onclick=()=>addFixture();el('bvAngleAdd').onclick=()=>{const n=el('bvAngleName').value.trim();if(n)changeTemplate('angle',null,n)}}}
function addFixture(){
 const name=el('bvFixtureName').value.trim(),n=Number(el('bvFixtureN').value);if(!name||!Number.isInteger(n)||n<1||n>20)return note('Enter a fixture name and 1–20 shelves.',true);
 const prefix=({'Chicken Coop':'CC','Wild West A':'WWA','Wild West B':'WWB','Wild West C':'WWC','The Locals':'LOC','The Locals Wall':'LOCW','Rustic Rooster':'RR'})[active.location]||'FX';
 const allNames=[...active.slots,...older(active).flatMap(x=>x.slots)].map(s=>Number(s.name.match(/^Case (\d+)/)?.[1]||0));const num=String(Math.max(0,...allNames)+1).padStart(2,'0'),root=prefix+'-C'+num+'-'+uuid().slice(0,8).toUpperCase();return changeTemplate('fixture',null,Array.from({length:n},(_,i)=>({id:root+'-S'+String(i+1).padStart(2,'0'),name:'Case '+num+' · '+name+' · Shelf '+String(i+1).padStart(2,'0')+(i===0?' (top)':'')})));
}
async function changeTemplate(action,id,name){
 if(busy||!active||active.openingInventory)return;readDetails();const old=copy(active.slots);
 if(action==='add'||action==='angle')active.slots.push({id:(action==='angle'?'angle-':'')+uuid(),name,after:null,before:null,arrivalSkip:'',skip:'',counts:[],countsConfirmed:false,note:''});
 else if(action==='fixture'){for(const it of name)active.slots.push({id:it.id,name:it.name,after:null,before:null,arrivalSkip:'',skip:'',counts:[],countsConfirmed:false,note:''})}
 else if(action==='rename')getSlot(id).name=name;
 else if(action==='move-up'||action==='move-down'){const i=active.slots.findIndex(s=>s.id===id),j=i+(action==='move-up'?-1:1);if(i<0||j<0||j>=active.slots.length)return;[active.slots[i],active.slots[j]]=[active.slots[j],active.slots[i]]}
 else if(action==='remove'){if(active.slots.length<=1)return note('Keep at least one photo slot.',true);const s=getSlot(id);if(pendingItems(s).length||s.after||s.before||s.beforeExtras?.length||s.afterExtras?.length||s.counts?.length||s.countsConfirmed)return note('This slot has photos or counts. Keep it for the visit; rename it if needed.',true);active.slots=active.slots.filter(x=>x.id!==id)}
 const key=templateKey(active.location),prior=templates.find(t=>t.key===key),record={key,kind:'visit-template',location:active.location,layoutConfirmed:false,slots:active.slots.map(({id,name})=>({id,name}))};active.layoutConfirmed=false;
 try{const saved=await saveRecord(record,prior||null);templates=templates.filter(t=>t.key!==key);templates.push(saved);if(!(await saveActive('Display checklist saved for future visits.')))return;renderTemplate()}catch(e){active.slots=old;note(e.message,true)}
}
async function confirmLayout(){
 if(!active||busy||!el('bvLayoutVerify')?.checked)return note('Check the layout confirmation box first.',true);
 if(!active.slots.some(s=>!isOverview(s)))return note('Add at least one named case shelf or merchandise display before confirming.',true);
 const key=templateKey(active.location),prior=templates.find(t=>t.key===key),record={key,kind:'visit-template',location:active.location,layoutConfirmed:true,slots:active.slots.map(({id,name})=>({id,name}))};
 try{const saved=await saveRecord(record,prior||null);templates=templates.filter(t=>t.key!==key);templates.push(saved);active.layoutConfirmed=true;if(await saveActive('Layout confirmed and saved for future visits.')){el('bvTemplate').hidden=true;el('bvGuided').scrollIntoView({block:'start'})}}catch(e){note(e.message,true)}
}
async function finish(){
 if(!active||busy||active.openingInventory)return;readDetails();const missing=active.slots.filter(s=>!departureDone(s)),arrivalMissing=active.photoWorkflow===2?active.slots.filter(s=>!arrivalDone(s)):[];
 if(pendingVisitCount(active))return note('Resolve or exclude the '+pendingVisitCount(active)+' unidentified selections before finishing. You can save and resume this draft at home.',true);
 if(!active.type)return note('Choose the visit type before finishing.',true);
 if(active.type==='open'&&!active.traffic)return note('Record observed traffic or choose Not observable / unknown.',true);
 if(active.type==='open'&&active.traffic==='unknown'&&!active.notes)return note('Add a brief note explaining why traffic was not observable.',true);
 if(active.guidedVersion&&active.auditMode&&(!auditSlots().length||auditSlots().some(s=>!s.countsConfirmed||pendingItems(s).length)))return note('Confirm every inventory area before finishing the opening count.',true);
 if(!active.report)return note('Choose the sales report / tags status, including Not yet due or Not applicable.',true);
 if(arrivalMissing.length||missing.length)return note('Still missing: '+[arrivalMissing.length?'Arrival — '+arrivalMissing.map(s=>s.name).join(', '):'',missing.length?'Departure — '+missing.map(s=>s.name).join(', '):''].filter(Boolean).join('; ')+'. Take photos or skip with a reason before finishing.',true);
 if(!active.departure&&active.date===today())el('bvDeparture').value=timeNow();
 if(active.guidedVersion&&active.auditMode&&!active.openingInventory){const a=auditSummary();active.openingInventory={capturedAt:new Date().toISOString(),date:active.date,units:a.units,value:a.value,rows:a.rows,areaCount:a.slots,stockBaseline:a.stockBaseline};}active.status='complete';await saveActive('Visit finished and saved. Your photos will be included in the full backup.');
}
function renderHistory(){
 const l=el('bvHistLoc').value,rows=visitRows(l);
 if(histSelected&&!rows.some(v=>v.key===histSelected)){rememberReview();histSelected=null;reviewSlot='';comparePrevious=null;el('bvCompare').hidden=true;el('bvCompare').innerHTML=''}
 el('bvHistoryList').innerHTML=rows.length?rows.map(v=>{const n=completion(v),position=reviewPosition(v),paused=position&&histSelected!==v.key,slot=paused&&v.slots.find(x=>x.id===position.slot);return '<div class="bvRow"><div><b>'+E(v.date)+'</b> · '+E(v.arrival||'')+' '+badge(v.status==='complete'?'Complete':'Draft',v.status==='complete'?'Good':'Wait')+'<br><small>'+n.ap+' arrival / '+n.dp+' departure photos · '+n.done+'/'+n.total+' reviewed</small>'+(paused?'<br><span class="bvStatus bvWait">Paused'+(slot?' · '+E(slot.name):'')+'</span>':'')+'</div><div class="actions"><button type="button" data-bv-open="'+E(v.key)+'">Open</button><button type="button" data-bv-history="'+E(v.key)+'">'+(paused?'Start comparison':'Compare')+'</button>'+(paused?'<button type="button" class="primary" data-bv-resume-review="'+E(v.key)+'">▶ Resume review</button>':'')+'</div></div>'}).join(''):'<p class="note">No visits saved for this location yet.</p>';
 if(histSelected)renderCompare();
}
function renderCompare(){
 const v=visits.find(x=>x.key===histSelected);if(!v)return;
 const prevs=older(v),prev=prevs.find(x=>x.key===comparePrevious)||prevs[0];comparePrevious=prev?.key||null;
 const ids=[...new Set([...v.slots.map(s=>s.id),...(prev?.slots||[]).map(s=>s.id)])];if(!ids.length){el('bvCompare').hidden=false;el('bvCompare').innerHTML='<p>No photo areas in this visit.</p>';return}
 if(!ids.includes(reviewSlot))reviewSlot=ids[0];const index=ids.indexOf(reviewSlot),id=reviewSlot,s=v.slots.find(x=>x.id===id),p=prev?.slots.find(x=>x.id===id);
 const toolbar='<div class="bvReviewToolbar"><button type="button" class="bvReviewPause" data-bv-review-action="pause">⏸ Pause review</button><button type="button" data-bv-review-action="exit">✕ Exit review</button></div>';
 const nav='<div class="bvReviewNav"><button type="button" data-bv-review-action="previous" '+(index===0?'disabled':'')+'>← Previous area</button><button type="button" class="primary" data-bv-review-action="'+(index===ids.length-1?'exit':'next')+'">'+(index===ids.length-1?'Finish review ✓':'Next area →')+'</button></div>';
 const name=x=>v.slots.find(s=>s.id===x)?.name||prev?.slots.find(s=>s.id===x)?.name||x;
 el('bvCompare').hidden=false;
 el('bvCompare').innerHTML='<h3>Saved visit photos · '+E(v.location)+' · '+E(v.date)+'</h3><p>'+completion(v).ap+' arrival photos · '+completion(v).dp+' departure photos</p>'+toolbar.replace('bvReviewToolbar','bvReviewToolbar bvStickyReview')+(active?.key===v.key?'<button type="button" id="bvReturnToPhotos">Return to current shelf (pause review)</button>':'')+'<label>Earlier visit</label><select id="bvPreviousSelect">'+(prevs.length?prevs.map(x=>'<option value="'+E(x.key)+'" '+(x.key===comparePrevious?'selected':'')+'>'+E(x.date+' '+(x.arrival||'')+' · '+(x.status==='complete'?'Complete':'Draft'))+'</option>').join(''):'<option>No earlier visit</option>')+'</select><label for="bvReviewArea">Jump to a named area</label><select id="bvReviewArea">'+ids.map((x,i)=>'<option value="'+E(x)+'" '+(x===id?'selected':'')+'>'+(i+1)+'. '+E(name(x))+'</option>').join('')+'</select><div id="bvReviewHeading" class="bvReviewHeading"><b>Area '+(index+1)+' of '+ids.length+' · '+E(name(id))+'</b><div class="bvProgress"><div style="width:'+Math.round((index+1)/ids.length*100)+'%"></div></div></div>'+nav+'<article class="bvSlot"><div class="bvPhotoPair">'+photoFigure(s?.before,'Arrival · '+v.date,id,'history-arrival')+photoFigure(s?.after,'Departure · '+v.date,id,'history-current')+(s?.beforeExtras||[]).map((x,i)=>photoFigure(x,'Additional arrival '+(i+1),id,'history-beforeExtras:'+i)).join('')+(s?.afterExtras||[]).map((x,i)=>photoFigure(x,'Additional departure '+(i+1),id,'history-afterExtras:'+i)).join('')+(prev?photoFigure(p?.after,'Earlier departure · '+prev.date,id,'history-previous'):'')+'</div></article>'+nav+toolbar;
 el('bvPreviousSelect').onchange=()=>{comparePrevious=el('bvPreviousSelect').value;renderCompare()};
 el('bvReviewArea').onchange=()=>{reviewSlot=el('bvReviewArea').value;renderCompare();el('bvReviewHeading').scrollIntoView({block:'start'})};
 if(el('bvReturnToPhotos'))el('bvReturnToPhotos').onclick=()=>stopReview(true,true);
 rememberReview();
}
function reviewAction(action){
 if(!histSelected)return;
 if(action==='pause'||action==='exit')return stopReview(action==='pause');
 const v=visits.find(x=>x.key===histSelected),prev=visits.find(x=>x.key===comparePrevious);if(!v)return;
 const ids=[...new Set([...v.slots.map(s=>s.id),...(prev?.slots||[]).map(s=>s.id)])],idx=ids.indexOf(reviewSlot),next=idx+(action==='next'?1:-1);
 if(next<0||next>=ids.length)return;reviewSlot=ids[next];renderCompare();el('bvReviewHeading').scrollIntoView({block:'start'});
}
function renderWeekly(){
 if(!validDate(el('bvWeekDate').value))return;const start=monday(el('bvWeekDate').value),end=dayShift(start,6);const rows=visits.filter(v=>v.date>=start&&v.date<=end);
 const all=locationGroups(start,end).regular;
 el('bvWeekList').innerHTML='<p><b>'+start+' through '+end+'</b> · Regular booths only</p>'+(!all.length?'<p class="note">No regular booths in this week.</p>':'')+all.map(l=>{
 const items=rows.filter(v=>v.location===l),wk=weeks.find(x=>x.location===l&&x.week===start);const incomplete=items.filter(v=>v.status!=='complete'||completion(v).done<completion(v).total||!v.type||!v.report||(v.type==='open'&&(!v.traffic||(v.traffic==='unknown'&&!v.notes))));const status=items.length?incomplete.length?badge('Visit incomplete','Wait'):badge('Visit recorded','Good'):wk?.reason?badge(wk.reason,'None'):badge('Not yet recorded','Wait');
 return '<div class="bvSlot"><div class="bvRow"><b>'+E(l)+'</b>'+status+'</div>'+items.map(v=>'<div class="bvRow"><span>'+E(v.date)+' · '+completion(v).photos+' photos · '+E(v.type==='worknight'?'Vendor work night':v.traffic||'Traffic not recorded')+'</span><button type="button" data-bv-open="'+E(v.key)+'">Review</button></div>').join('')+(items.length?'':'<button type="button" data-bv-week="'+E(l)+'">Record reason / not visited</button>')+'</div>';
 }).join('');
}
async function weekReason(l){
 const start=monday(el('bvWeekDate').value);if(!locationGroups(start,dayShift(start,6)).regular.includes(l))return note('This is not a regular booth in this week.',true);const key=WP+start+':'+encodeURIComponent(l),old=weeks.find(x=>x.key===key);
 const answer=prompt('Why is there no visit record? e.g. Not visited, store closed, vendor night not attended, other.',old?.reason||'Not visited');if(answer==null||!answer.trim())return;
 try{const row=await saveRecord({key,kind:'visit-week',location:l,week:start,reason:answer.trim()},old||null);weeks=weeks.filter(x=>x.key!==key);weeks.push(row);renderWeekly();note('Weekly reason saved. No sales or traffic assumed.')}catch(e){note(e.message,true)}
}
function zoom(id,kind){let src,label;const s=getSlot(id);
 if(kind==='previous'){const p=active&&previousPhoto(active,id);src=p?.slot.after?.src;label=p?.visit.date}
 else if(['history-current','history-previous','history-arrival'].includes(kind)){const v=visits.find(x=>x.key===(kind==='history-previous'?comparePrevious:histSelected));src=v?.slots.find(x=>x.id===id)?.[kind==='history-arrival'?'before':'after']?.src;label=v?.date}
 else if(/^history-(before|after)Extras:\d+$/.test(kind)){const [field,i]=kind.slice(8).split(':');const v=visits.find(x=>x.key===histSelected);src=v?.slots.find(x=>x.id===id)?.[field]?.[Number(i)]?.src;label=v?.date+' — extra photo';}
 else if(/^(before|after)Extras:\d+$/.test(kind)){const [field,i]=kind.split(':');src=s?.[field]?.[Number(i)]?.src;label=s?.name+' — additional photo';}else{src=s?.[kind]?.src;label=s?.name+' — '+kind}if(safePhoto(src)){el('bvLightboxImg').src=src;el('bvLightboxLabel').textContent=label||'';el('bvLightbox').showModal()}
}
function cropPhotoKey(p){if(p.id)return p.id;let h=2166136261;for(let i=0;i<p.src.length;i++){h=Math.imul(h^p.src.charCodeAt(i),16777619)}return 'legacy-'+(p.capturedAt||'')+'-'+(h>>>0).toString(16)}
function regionOverlap(a,b){if(!a||!b||a.photoKey!==b.photoKey)return 0;const w=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),h=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return Math.min(1,w*h/Math.max(1e-9,Math.min(a.w*a.h,b.w*b.h)))}
function addReviewedRegion(slot,region,product){if(!region||!product)return;const list=slot.reviewedRegions||=[];if(!list.some(m=>m.productId===product.id&&regionOverlap(m,region)>.95))list.push({...region,productId:product.id,sku:product.sku});}
function removeReviewedProduct(slot,productId){slot.reviewedRegions=(slot.reviewedRegions||[]).filter(m=>m.productId!==productId)}
function regionMarks(slot,photoKey){return [...(slot.reviewedRegions||[]).filter(m=>slot.counts?.some(c=>c.productId===m.productId&&c.qty>0)).map(m=>({...m,state:'confirmed',label:m.sku||'Matched'})),...pendingItems(slot).filter(q=>q.region).map(q=>({...q.region,state:'pending',label:'Pending'})),...(slot.excludedItems||[]).filter(q=>q.region).map(q=>({...q.region,state:'excluded',label:'Excluded'}))].filter(m=>m.photoKey===photoKey)}
let cropSources=[],cropSourceIndex=0,cropSearching=false,cropResultToken=0,cropPendingId=null;
function cropRegion(){if(cropPendingId||!cropRect||!cv.width||!cv.height)return null;return {photoKey:cropSources[cropSourceIndex].photoKey,x:cropRect.x/cv.width,y:cropRect.y/cv.height,w:cropRect.w/cv.width,h:cropRect.h/cv.height}}
function checkCropOverlap(region){if(!region)return true;const slot=getSlot(cropSlot);const match=regionMarks(slot,region.photoKey).find(m=>regionOverlap(m,region)>.65);return !match||confirm('Selection overlaps a '+match.state+' item ('+match.label+'). Check this is a different item or an intentional correction. Continue?')}

function openCrop(id,pendingId=null){const s=getSlot(id);if(!s||busy||active.openingInventory)return;const pending=pendingItems(s).find(q=>q.id===pendingId);if(pendingId&&!pending)return;cropPendingId=pendingId;cropSources=pending?[{src:pending.src,photoKey:'pending-'+pending.id}]:[s.after,...(s.afterExtras||[])].filter(x=>safePhoto(x?.src)).map(x=>({...x,photoKey:cropPhotoKey(x)}));if(!cropSources.length)return;readDetails();cropSlot=id;el('bvCropArea').textContent=active.location+' · '+s.name+(pending?' · Saved unidentified item: '+pending.note:'');el('bvCropPhoto').innerHTML=cropSources.map((x,i)=>'<option value="'+i+'">'+(pending?'Saved item photo':'Photo '+(i+1))+'</option>').join('');el('bvCropPending').hidden=!!pending;el('bvCropExclude').hidden=!!pending;el('bvCropClear').hidden=!!pending;el('bvCropLegend').hidden=!!pending;el('bvCrop').showModal();loadCropPhoto(0)}
function loadCropPhoto(i){invalidateCropSearch();cropSourceIndex=i;cropRect=null;const version=cropToken;const img=new Image();cropImg=img;img.onload=()=>{if(cropToken!==version||cropImg!==img)return;drawCrop();if(cropPendingId){cropRect={x:0,y:0,w:cv.width,h:cv.height};drawCrop();el('bvCropResults').textContent='Saved crop ready. Tap Compare selected item to look for a match.'}else el('bvCropResults').textContent='Drag around a single item. Compare it, or save it for later identification.'};img.src=cropSources[i].src}
el('bvCropPhoto').onchange=()=>loadCropPhoto(Number(el('bvCropPhoto').value));el('bvCropMethod').onchange=invalidateCropSearch;
function selectedCrop(){if(cropPendingId){const q=pendingItems(getSlot(cropSlot)).find(q=>q.id===cropPendingId);if(!q||!safePhoto(q.src))throw Error('Saved crop no longer exists');return q.src}if(!cropRect||cropRect.w<12||cropRect.h<12||!cropImg?.complete)throw Error('Drag a rectangle around one visible item first.');const c=document.createElement('canvas'),scale=cropImg.width/cv.width,f=Math.min(1,600/Math.max(cropRect.w*scale,cropRect.h*scale));c.width=Math.max(1,Math.round(cropRect.w*scale*f));c.height=Math.max(1,Math.round(cropRect.h*scale*f));c.getContext('2d').drawImage(cropImg,cropRect.x*scale,cropRect.y*scale,cropRect.w*scale,cropRect.h*scale,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.85)}
el('bvCropPending').onclick=async()=>{if(busy||!active||active.openingInventory)return;let src;try{src=selectedCrop()}catch(e){el('bvCropResults').textContent=e.message;return}const region=cropRegion();if(!checkCropOverlap(region))return;const desc=prompt('Short description or what needs checking (e.g. blue dragon, price hidden):','');if(desc===null)return;const slot=getSlot(cropSlot);if(!slot)return;if(pendingItems(slot).some(q=>q.src===src))return el('bvCropResults').textContent='This selection is already in the unidentified list.';if(!confirm('Save this item for later identification? It will not count toward stock until resolved.'))return;(slot.pendingItems||=[]).push({id:uuid(),src,region,note:desc.trim()||'Unidentified item',createdAt:new Date().toISOString()});slot.countsConfirmed=false;const saved=await saveActive('Unidentified item saved. Resolve it at this shelf or from the visit list later.');if(!saved){active=copy(original);return}invalidateCropSearch();cropRect=null;drawCrop();el('bvCropResults').textContent='Saved as unidentified. Select another item, or close to review the shelf.'};
el('bvCropExclude').onclick=async()=>{if(busy||cropPendingId)return;let src;try{src=selectedCrop()}catch(e){return el('bvCropResults').textContent=e.message}const region=cropRegion();if(!checkCropOverlap(region))return;const reason=prompt('Exclude from inventory — why? (e.g. display stand, neighboring vendor, already counted in another photo)');if(!reason?.trim())return;const slot=getSlot(cropSlot);(slot.excludedItems||=[]).push({id:uuid(),src,region,reason:reason.trim()});slot.countsConfirmed=false;if(!await saveActive('Selection excluded. No stock changes.')){active=copy(original);return}invalidateCropSearch();cropRect=null;drawCrop();el('bvCropResults').textContent='Excluded selection recorded. Continue reviewing.'}
el('bvCropClear').onclick=async()=>{if(busy||cropPendingId)return;const slot=getSlot(cropSlot),photoKey=cropSources[cropSourceIndex].photoKey;if(!confirm('Clear confirmed review marks for this photograph only? Counts, unresolved items and exclusions will remain.'))return;slot.reviewedRegions=(slot.reviewedRegions||[]).filter(m=>m.photoKey!==photoKey);if(!await saveActive('Review marks cleared; counts unchanged.')){active=copy(original);return}invalidateCropSearch();cropRect=null;drawCrop()}
async function resolvePending(id,qid,selected=null){const slot=getSlot(id),q=pendingItems(slot).find(x=>x.id===qid);if(!q)return false;let p=selected;if(!p){const search=prompt('Enter exact product code or name for: '+q.note,'');if(search===null)return false;p=matchProduct(search);}if(!p)return note('No existing product match. Register new only after checking the catalog.',true);const existing=slot.counts.find(c=>c.productId===p.id),n=prompt(p.name+' · '+p.sku+' · '+money(Number(p.retail||0))+' each. Enter TOTAL visible quantity of this product on this shelf, including any already counted:',String(existing?.qty||1));if(n===null||!/^\d+$/.test(n)||Number(n)<1||Number(n)>1000)return;const addRef=confirm('Is this cropped photo clear and showing only '+p.name+'? OK saves it as an additional master product reference for all locations. Cancel resolves the item without adding the photo.');if(!confirm('Resolve '+q.note+' as '+p.sku+' and set shelf quantity to '+n+'?'))return;readDetails();const draft=copy(active),ds=draft.slots.find(x=>x.id===id),c=ds.counts.find(x=>x.productId===p.id);if(c){c.qty=Number(n);c.unitRetail=Number(p.retail||0)}else ds.counts.push({productId:p.id,sku:p.sku,name:p.name,qty:Number(n),unitRetail:Number(p.retail||0)});ds.pendingItems=ds.pendingItems.filter(x=>x.id!==qid);addReviewedRegion(ds,q.region,p);ds.countsConfirmed=false;draft.updatedAt=new Date().toISOString();busy=true;let committed=false;try{await rev8Transaction([PRODUCTS,META],state=>{const current=state[META].find(x=>x.key===draft.key),prod=state[PRODUCTS].find(x=>x.id===p.id&&!x.mergedInto);if(!current||current.updatedAt!==original?.updatedAt||!prod||JSON.stringify(prod)!==JSON.stringify(p))throw Error('Product or visit changed. Reopen and try again.');const writes=[[META,draft]];if(addRef&&!recordPhotos(prod).includes(q.src)){const photos=recordPhotos(prod);if(photos.length>=12)throw Error('Product has 12 reference photos. Resolve without adding a photo or edit the product gallery.');writes.push([PRODUCTS,{...prod,photos:[...photos,q.src],photo:prod.photo||photos[0]||q.src,updatedAt:new Date().toISOString()}])}return {writes}});committed=true;active=copy(draft);original=copy(draft);visits=visits.map(v=>v.key===draft.key?draft:v);renderPendingVisits();await refresh();refreshProductsList();fillDetails();renderActive();renderHistory();renderWeekly();note('Identification saved'+(addRef?' with product reference photo.':'.')+' Confirm shelf counts when ready.')}catch(e){note((committed?'Saved, refresh failed: ':'Not saved: ')+e.message,true)}finally{busy=false}}
function drawCrop(){if(!cropImg?.naturalWidth)return;const c=el('bvCropCanvas'),scale=Math.min(1,600/Math.max(cropImg.width,cropImg.height));c.width=Math.round(cropImg.width*scale);c.height=Math.round(cropImg.height*scale);const ctx=c.getContext('2d');ctx.drawImage(cropImg,0,0,c.width,c.height);if(!cropPendingId&&getSlot(cropSlot)){for(const m of regionMarks(getSlot(cropSlot),cropSources[cropSourceIndex].photoKey)){const x=m.x*c.width,y=m.y*c.height,w=m.w*c.width,h=m.h*c.height,colors={confirmed:'#16a34a',pending:'#f59e0b',excluded:'#9ca3af'};ctx.strokeStyle=colors[m.state];ctx.lineWidth=3;ctx.strokeRect(x,y,w,h);ctx.font='bold 12px sans-serif';const tw=ctx.measureText(m.label).width+8;ctx.fillStyle=colors[m.state];ctx.fillRect(x,Math.max(0,y-15),tw,15);ctx.fillStyle='#fff';ctx.fillText(m.label,x+4,Math.max(12,y-3));}}if(cropRect){ctx.strokeStyle='#00b7ff';ctx.lineWidth=3;ctx.strokeRect(cropRect.x,cropRect.y,cropRect.w,cropRect.h)}}
function cropPos(e){const c=el('bvCropCanvas'),r=c.getBoundingClientRect();return {x:Math.max(0,Math.min(c.width,(e.clientX-r.left)*c.width/r.width)),y:Math.max(0,Math.min(c.height,(e.clientY-r.top)*c.height/r.height))}}
const cv=el('bvCropCanvas');cv.onpointerdown=e=>{if(cropSearching||cropPendingId||!cropImg?.complete||!cropImg.naturalWidth)return;invalidateCropSearch();cropStart=cropPos(e);cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(!cropStart)return;const p=cropPos(e);cropRect={x:Math.min(p.x,cropStart.x),y:Math.min(p.y,cropStart.y),w:Math.abs(p.x-cropStart.x),h:Math.abs(p.y-cropStart.y)};drawCrop()};cv.onpointerup=()=>cropStart=null;cv.onpointercancel=()=>cropStart=null;
function invalidateCropSearch(){cropToken++;cropResultToken=0;if(cropSearching&&typeof stopPhotoRecognition==='function')stopPhotoRecognition();cropSearching=false;el('bvCropSearch').disabled=false;el('bvCropPhoto').disabled=false;el('bvCropMethod').disabled=false;el('bvCropResults').textContent='Select one item and compare it.'}
function rankCropMatches(matches,limit=8){return [...matches].sort((a,b)=>b.score-a.score||String(a.p.sku).localeCompare(String(b.p.sku))).slice(0,limit)}
// Cache only reference vectors keyed by actual photo content (not SKU). Added/replaced photos are automatically fresh.
const boothReferenceVectors=new Map();
async function boothReferenceVector(src){const cached=boothReferenceVectors.get(src);if(cached)return cached;const value=await recognitionWait('embed',src);if(value?.vector?.length){if(boothReferenceVectors.size>=1800)boothReferenceVectors.delete(boothReferenceVectors.keys().next().value);boothReferenceVectors.set(src,value.vector)}return value.vector}
function recognitionWait(action,src,progress){let timer;return Promise.race([recognitionRequest(action,src,progress),new Promise((_,reject)=>{timer=setTimeout(()=>{reject(Error('Image recognition timed out'));stopPhotoRecognition()},action==='init'?180000:45000)})]).finally(()=>clearTimeout(timer))}
async function searchCrop(){
 let src;try{src=selectedCrop()}catch(e){return el('bvCropResults').textContent=e.message}
 if(cropSearching||busy||!active||active.openingInventory)return;
 const token=++cropToken,key=active.key,slot=cropSlot,loc=active.location;cropResultToken=0;cropSearching=true;
 const current=()=>token===cropToken&&active?.key===key&&cropSlot===slot&&el('bvCrop').open;
 const status=t=>{if(current())el('bvCropResults').textContent=t};
 el('bvCropSearch').disabled=true;el('bvCropPhoto').disabled=true;el('bvCropMethod').disabled=true;
 const method=el('bvCropMethod').value;
 try{
  const candidates=products.filter(p=>!p.mergedInto&&recordPhotos(p).length),localIds=new Set(balances.filter(b=>b.location===loc&&b.qty>0).map(b=>b.productId));let matches=[],used=method,failed=0;
  if(method==='smart'){
   try{status('Loading smarter image recognition…');await recognitionWait('init',null,p=>status('Preparing recognition model '+Math.round(p)+'%…'));if(!current())return;const query=await recognitionWait('embed',src);if(!current())return;
    for(let i=0;i<candidates.length;i++){if(!current())return;const p=candidates[i];let score=-Infinity,photo='';for(const saved of recordPhotos(p)){try{const vector=await boothReferenceVector(saved);if(!current())return;const v=recognitionSimilarity(query.vector,vector);if(Number.isFinite(v)&&v>score){score=v;photo=saved}}catch(e){if(!current())return;failed++;if(failed>=5)throw e}}if(Number.isFinite(score))matches.push({p,score,photo});status('Smarter recognition: '+(i+1)+' / '+candidates.length+' products. New reference photos included automatically.')}
    if(!matches.length&&candidates.length)throw Error('No readable reference images');
   }catch(e){if(!current())return;status('Smart matching unavailable; using basic photo comparison…');used='basic';matches=[];failed=0}
  }
  if(used==='basic'){const f=await imageFeatures(src);for(let i=0;i<candidates.length;i++){if(!current())return;const p=candidates[i];let score=-Infinity,photo='';for(const saved of recordPhotos(p)){try{const d=-featureDistance(f,await imageFeatures(saved));if(d>score){score=d;photo=saved}}catch{failed++}}if(Number.isFinite(score))matches.push({p,score,photo});status('Basic comparison: '+(i+1)+' / '+candidates.length+' products…')}}
  if(!current())return;cropResultToken=token;const results=rankCropMatches(matches);
  el('bvCropResults').innerHTML='<p class="note">'+(used==='smart'?'Smarter image recognition':method==='smart'?'Basic comparison (smart engine unavailable)':'Basic comparison')+' · '+matches.length+' products compared. '+(failed?failed+' images skipped. ':'')+'Check the design, size, price and code before using any match. Other locations are searched too.</p>'+ (results.length?results.map(m=>'<div class="bvRow"><div style="flex:1"><b>'+E(m.p.name)+'</b><br>'+E(m.p.sku)+' · '+money(Number(m.p.retail||0))+(localIds.has(m.p.id)?'<br><small>Recorded at this location</small>':'')+'</div>'+(safePhoto(m.photo)?'<img style="width:76px;height:76px;object-fit:contain" src="'+E(m.photo)+'" alt="Saved product photo">':'')+'<button type="button" data-bv-match="'+E(m.p.id)+'">Confirm match</button></div>').join(''):'<p>No comparable photos found.</p>')+'<p class="note">No exact match? Save as unidentified, or close and scan the product tag / enter its code.</p>';
 }catch(e){status('Could not compare: '+e.message+' — save as unidentified or enter code manually.')}finally{if(token===cropToken){cropSearching=false;el('bvCropSearch').disabled=false;el('bvCropPhoto').disabled=false;el('bvCropMethod').disabled=false}}
}
const detailIds={type:'bvType',traffic:'bvTraffic',arrival:'bvArrival',departure:'bvDeparture',actions:'bvActions',seasonal:'bvSeasonal',stockouts:'bvStockouts',report:'bvReport',notes:'bvNotes'};
window.addEventListener('beforeunload',e=>{if(busy||(active&&original&&Object.entries(detailIds).some(([field,id])=>String(original[field]||'')!==el(id).value.trim()))){e.preventDefault();e.returnValue='';}});
el('bvCrop').addEventListener('close',invalidateCropSearch);el('bvCropSearch').onclick=searchCrop;el('bvCropClose').onclick=()=>el('bvCrop').close();el('bvLightboxClose').onclick=()=>el('bvLightbox').close();
el('bvStartButton').onclick=()=>startVisit();el('bvNewButton').onclick=()=>{if(confirm('Start a separate visit record for this location and date?'))startVisit(true)};
el('bvStartJump').onclick=()=>el('bvStart').scrollIntoView({block:'start'});el('bvHistoryJump').onclick=()=>el('bvHistory').scrollIntoView({block:'start'});el('bvWeekJump').onclick=()=>el('bvWeekly').scrollIntoView({block:'start'});el('bvLocation').onchange=()=>{if(el('bvLocation').value)el('bvOtherLocation').value='';el('bvOtherVisitSummary').textContent='Other / occasional locations';fillHistoryLocations(selectedVisit());renderHistory()};el('bvOtherLocation').onchange=()=>{if(el('bvOtherLocation').value)el('bvLocation').value='';el('bvOtherVisitSummary').textContent=el('bvOtherLocation').value?'Other location: '+el('bvOtherLocation').value:'Other / occasional locations';fillHistoryLocations(selectedVisit());renderHistory()};el('bvDate').onchange=()=>{const prior=selectedVisit();updateVisitChoice(prior,!prior);if(prior&&!selectedVisit())note('That booth is no longer active on the selected date. Choose another location.',true);fillHistoryLocations(selectedVisit());renderHistory()};el('bvLocationSettingsSave').onclick=saveLocationSettings;
el('bvHistLoc').onchange=renderHistory;el('bvWeekDate').onchange=renderWeekly;el('bvType').onchange=trafficRule;el('bvSaveDetails').onclick=async()=>{if(await saveActive())visitWeather()};el('bvManage').onclick=manage;el('bvFinish').onclick=finish;el('bvClose').onclick=async()=>{if(await saveActive('Visit saved. Resume it next time.')){active=null;original=null;el('bvActive').hidden=true;el('bvStart').scrollIntoView({block:'start'})}};
el('bvCamera').onchange=()=>receivePhoto(el('bvCamera'));el('bvGallery').onchange=()=>receivePhoto(el('bvGallery'));
page.addEventListener('click',async e=>{
 const b=e.target.closest('button');const img=e.target.closest('img[data-bv-zoom]');if(img)return zoom(img.dataset.bvZoom,img.dataset.bvKind);if(!b)return;
 if(b.dataset.bvOpen)return openExisting(b.dataset.bvOpen,b.dataset.bvPendingSlot||null);if(b.dataset.bvResumeReview)return openReview(b.dataset.bvResumeReview,true);if(b.dataset.bvHistory)return openReview(b.dataset.bvHistory);if(b.dataset.bvReviewAction)return reviewAction(b.dataset.bvReviewAction);if(b.dataset.bvWeek)return weekReason(b.dataset.bvWeek);
 if(b.dataset.bvMatch){const p=products.find(p=>p.id===b.dataset.bvMatch),slot=getSlot(cropSlot);if(!p||!active||busy||active.openingInventory||cropResultToken!==cropToken||!slot)return;if(cropPendingId){const id=cropSlot,qid=cropPendingId;el('bvCrop').close();return resolvePending(id,qid,p)}const region=cropRegion();if(!checkCropOverlap(region))return;const old=slot.counts.find(x=>x.productId===p.id);const n=prompt('Confirm '+p.name+' ('+p.sku+') · '+money(Number(p.retail||0))+' each. TOTAL quantity on this shelf, not an additional quantity:',String(old?.qty??1));if(n===null)return;if(!/^\d+$/.test(n.trim())||Number(n)<1||Number(n)>1000)return alert('Enter a whole quantity from 1 to 1000.');const id=cropSlot;invalidateCropSearch();cropRect=null;const saved=await addCount(id,p,Number(n),region);drawCrop();if(el('bvCrop').open)el('bvCropResults').textContent=saved?'Confirmed '+p.sku+'. Select another item or close to review the shelf.':'Count not saved. Review the visit notice and reopen if necessary.';return}
 const {bvAction:a,bvId:id,bvIndex:i}=b.dataset;if(!a||!active||busy||active.openingInventory)return;const s=getSlot(id);if(!s)return;
 if(a==='next-photo-area'){if(active.guidedVersion&&stepAreaDone(active,s,Number(active.step||0)))advanceArea();return}
 if(a==='before-extra'||a==='after-extra')return photoPick(id,a==='before-extra'?'beforeExtras':'afterExtras',true);
 if(['camera','gallery','before-camera','before-gallery'].includes(a))return photoPick(id,a.startsWith('before')?'before':'after',a==='camera'||a==='before-camera');
 if(a==='compare-pending')return openCrop(id,i);if(a==='resolve-pending')return resolvePending(id,i);
 if(a==='new-pending')return openNewItem(id,i);
 if(a==='exclude-pending'){const q=pendingItems(s).find(x=>x.id===i);if(!q)return;const reason=prompt('Why exclude? e.g. display stand, another vendor, already counted:', '');if(!reason?.trim())return;(s.excludedItems||=[]).push({...q,reason:reason.trim()});s.pendingItems=s.pendingItems.filter(x=>x.id!==i);s.countsConfirmed=false;return saveActive('Exclusion saved; no inventory count recorded.')}
 if(a==='crop')return openCrop(id);if(a==='scan-item')return openScan('item',id);if(a==='new-item')return openNewItem(id);
 if(a==='skip'||a==='arrival-skip'){const arrival=a==='arrival-skip',key=arrival?'arrivalSkip':'skip';if(safePhoto(s[arrival?'before':'after']?.src))return note('This phase already has a photo. Keep it or replace it.',true);const why=prompt('Why is this '+(arrival?'arrival':'departure')+' photo skipped? e.g. '+reasonOptions.slice(2,6).join(', ')+', not applicable:',s[key]||'');if(why===null||!why.trim())return;readDetails();s[key]=why.trim();if(await saveActive('Skip reason saved.'))advanceArea();return}

 if(a==='move-up'||a==='move-down')return changeTemplate(a,id);
 if(a==='rename'){const name=prompt('New display name:',s.name);if(name?.trim())return changeTemplate('rename',id,name.trim());return}
 if(a==='remove-slot'){if(confirm('Remove this empty slot from the current and future checklist? Earlier photos are preserved.'))return changeTemplate('remove',id);return}
 if(a==='add-count'){const inp=[...page.querySelectorAll('[data-bv-product]')].find(x=>x.dataset.bvProduct===id),qty=[...page.querySelectorAll('[data-bv-qty]')].find(x=>x.dataset.bvQty===id);const p=matchProduct(inp.value);if(!p||qty.value==='')return note('Select the product by exact name or SKU and enter the visible quantity.',true);return addCount(id,p,Number(qty.value))}
 if(a==='edit-count'){const c=s.counts[Number(i)];if(!c)return;const v=prompt('Visible quantity for '+c.name,c.qty);if(v===null||!/^\d+$/.test(v.trim())||Number(v)>1000)return;readDetails();c.qty=Number(v);if(c.qty===0)removeReviewedProduct(s,c.productId);s.countsConfirmed=false;return saveActive('Count changed. Confirm full counts again.')}
 if(a==='remove-count'){readDetails();const removed=s.counts.splice(Number(i),1)[0];if(removed)removeReviewedProduct(s,removed.productId);s.countsConfirmed=false;return saveActive('Count removed. Confirm full counts again.')}
 if(a==='confirm-counts'){if(pendingItems(s).length)return note('Resolve or exclude every unidentified item before confirming this shelf.',true);if(!safePhoto(s.after?.src)&&!(active.auditMode&&s.skip))return note('Take a departure photo or record a reason before confirming the shelf count.',true);if(!confirm('Confirm this is the complete visible product count for this shelf, including zero counts where relevant? Missing or hidden items are not automatically sold.'))return;readDetails();s.countsConfirmed=true;if(await saveActive('Confirmed shelf counts saved. Review suggested restocking differences.'))advanceArea();return}
});
page.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('img[data-bv-zoom]'))zoom(e.target.dataset.bvZoom,e.target.dataset.bvKind)});
nav.addEventListener('click',refreshProductsList);el('bvStartButton').addEventListener('click',refreshProductsList);el('bvNewButton').addEventListener('click',refreshProductsList);
// Daily station observations and context journals: local backup-covered records, not ledger entries.
const WX='business:weather:', CT='business:disruption:', EC='business:event-conditions:';
const cities=['Gentry, AR','Prairie Grove, AR','Siloam Springs, AR','Lincoln, AR'];
const weatherCity=l=>/^Chicken Coop$/i.test(l)?cities[0]:/^(The Locals|Wild West|Rustic Rooster)/i.test(l)?cities[1]:/^Pickin Chicken$/i.test(l)?cities[2]:/^Appletown/i.test(l)?cities[3]:'';
const stations={
 'Gentry, AR':[['USW00053955','Siloam Springs Airport'],['USW00053922','Northwest Arkansas National Airport']],
 'Siloam Springs, AR':[['USW00053955','Siloam Springs Airport'],['USW00053922','Northwest Arkansas National Airport']],
 'Prairie Grove, AR':[['USW00093993','Fayetteville Drake Field'],['USW00053922','Northwest Arkansas National Airport']],
 'Lincoln, AR':[['USW00093993','Fayetteville Drake Field'],['USW00053955','Siloam Springs Airport']]
};
let wxRows=[],contextRows=[],salesContext=[],wxAttempt=new Map(),wxInflight=new Map(),contextEdit=null,eventEdit=null,wxEdit=null;
const wxKey=(city,date)=>WX+encodeURIComponent(city)+':'+date;
const wxFind=(city,date)=>wxRows.find(x=>x.key===wxKey(city,date));
function upsert(list,row){const i=list.findIndex(x=>x.key===row.key);if(i<0)list.push(row);else list[i]=row;}
const numeric=x=>x!==undefined&&x!==null&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
function weatherValues(raw){return {high:numeric(raw.TMAX),low:numeric(raw.TMIN),rain:numeric(raw.PRCP),snow:numeric(raw.SNOW)}}
const dailyText=w=>w?[(w.high!=null||w.low!=null)?'High '+(w.high==null?'—':w.high+'°F')+' / Low '+(w.low==null?'—':w.low+'°F'):null,w.rain!=null?w.rain+' in precipitation':null,w.snow!=null?w.snow+' in snow':null].filter(Boolean).join(' · '):'';
function weatherLabel(city,date){
 if(!city)return '<p class="bvNote">No station assigned for this location. Add a manual observation in the journal.</p>';
 const w=wxFind(city,date);
 return '<div class="bvNote"><b>'+E(city)+' · '+E(date)+'</b><br>'+ (w?.daily?E(dailyText(w.daily))+'<br><span class="bvTiny">NOAA: '+E(w.stationName)+' — nearby daily station, not booth conditions.</span>':badge('Daily weather pending / unavailable','Wait')+'<br><span class="bvTiny">Daily archive may be delayed; retry while online. No missing measurement is treated as zero.</span>')+(w?.observation?'<br><b>Observed:</b> '+E(w.observation):'')+'</div>';
}
let arrivalWeatherRows=[],arrivalWxPending=new Set(),arrivalWxErrors=new Map();
const airportList=city=>city==='Gentry, AR'||city==='Siloam Springs, AR'?['KSLG','KXNA']:['KFYV','KXNA'];
function paintVisitWeather(){if(!active)return;const w=arrivalWeatherRows.find(x=>x.key==='business:visit-weather:'+active.key),err=arrivalWxErrors.get(active.key);el('bvVisitWeather').innerHTML='<div class="bvNote"><b>Arrival weather</b><p>'+ (w?E(w.summary+' · '+w.station+' · '+w.localTime+(w.source==='Manual observation'?' (manual observation)':' (nearby station observation)')):E(err||'Pending arrival observation — use retry when online.'))+'</p><button type="button" id="bvWxRetryArrival">Retry arrival weather</button></div>'+weatherLabel(weatherCity(active.location),active.date);el('bvWxRetryArrival').onclick=()=>visitWeather(true);const manual=document.createElement('button');manual.type='button';manual.textContent='Enter observed conditions';manual.onclick=async()=>{if(!active||busy)return;const v=copy(active),key='business:visit-weather:'+v.key,old=arrivalWeatherRows.find(r=>r.key===key);const summary=prompt('Enter weather you personally observed at the booth (temperature and conditions). Do not guess:',old?.source==='Manual observation'?old.summary:'');if(!summary?.trim())return;if(old&&!confirm('Replace this visit arrival weather record with your manual observation?'))return;try{const saved=await saveRecord({key,kind:'visit-weather',visitKey:v.key,city:weatherCity(v.location),date:v.date,source:'Manual observation',summary:summary.trim(),station:'Manually entered',localTime:v.date+' '+(v.arrival||'time unknown')},old||null);upsert(arrivalWeatherRows,saved);paintVisitWeather()}catch(e){note(e.message,true)}};el('bvWxRetryArrival').after(manual);}
function centralArrivalInstant(date,time){
 if(!validDate(date)||!/^\d{2}:\d{2}$/.test(time))return NaN;const wall=Date.parse(date+'T'+time+':00Z');if(!Number.isFinite(wall))return NaN;
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 // Match wall-clock against both central UTC offsets. A repeated or nonexistent DST hour is ambiguous and must not be guessed.
 const hits=[5,6].map(h=>wall+h*3600000).filter(ts=>{const parts=fmt.formatToParts(new Date(ts));const get=k=>parts.find(x=>x.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day')+'T'+get('hour')+':'+get('minute')===date+'T'+time});return hits.length===1?hits[0]:NaN;
}
async function arrivalWeather(v,force=false){
 const key='business:visit-weather:'+v.key,city=weatherCity(v.location);if(!city||!v.arrival||arrivalWeatherRows.some(x=>x.key===key)||arrivalWxPending.has(key))return;
 const target=centralArrivalInstant(v.date,v.arrival);if(!Number.isFinite(target)){arrivalWxErrors.set(v.key,'Arrival time is invalid or ambiguous. Confirm the time or record conditions manually.');return}if(target>Date.now()+60000){arrivalWxErrors.set(v.key,'Arrival is in the future. Weather can be recorded after the visit starts.');return}
 if(Date.now()-target>7*86400000){arrivalWxErrors.set(v.key,'Arrival station history is outside the seven-day window. Enter a local observation or retrieve daily NOAA history.');return}
 arrivalWxPending.add(key);
 try{let best=null;for(const station of airportList(city)){try{const params=new URLSearchParams({start:new Date(target-90*60000).toISOString(),end:new Date(Math.min(Date.now(),target+90*60000)).toISOString(),limit:'100'}),response=await fetch('https://api.weather.gov/stations/'+station+'/observations?'+params,{headers:{Accept:'application/geo+json'},signal:AbortSignal.timeout(12000)});if(!response.ok)continue;const payload=await response.json();for(const {properties:p} of payload.features||[]){if(!p?.timestamp||!Number.isFinite(p.temperature?.value))continue;const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(p.timestamp));const get=k=>parts.find(x=>x.type===k)?.value;const localTime=get('year')+'-'+get('month')+'-'+get('day')+' '+get('hour')+':'+get('minute');const distance=Math.abs(Date.parse(p.timestamp)-target);if(distance<=90*60000&&(!best||distance<best.distance)){best={station,localTime,distance,summary:Math.round(p.temperature.value*9/5+32)+'°F · '+(p.textDescription||'conditions not reported'),observedAt:p.timestamp}}}if(best&&best.distance<30*60000)break}catch(e){console.warn('Station lookup pending',e.message)}}
 if(!best)throw Error('No nearby observation found within 90 minutes of arrival. Retry later or record manual conditions.');
 const saved=await saveRecord({key,kind:'visit-weather',visitKey:v.key,city,date:v.date,source:'National Weather Service station observation',...best},null);arrivalWeatherRows.push(saved);arrivalWxErrors.delete(v.key)
 }catch(e){arrivalWxErrors.set(v.key,e.message)}finally{arrivalWxPending.delete(key)}
}
window.addEventListener('online',()=>{if(active)visitWeather(true)});
function refreshLocalContext(meta){arrivalWeatherRows=meta.filter(x=>x.kind==='visit-weather');wxRows=meta.filter(x=>x.key?.startsWith(WX));contextRows=meta.filter(x=>x.key?.startsWith(CT)||x.key?.startsWith(EC));}
async function fetchWeather(city,dates,force=false){
 if(!stations[city])return;
 const requested=[...new Set(dates)].filter(d=>validDate(d)&&d<=today()&&(force||!wxFind(city,d)?.daily)&& (force||!wxAttempt.has(wxKey(city,d))||Date.now()-wxAttempt.get(wxKey(city,d))>3600000)).sort();
 if(!requested.length)return;
 // Bound requests: 31-day slices, only save dates with relevant visits or dated sales.
 for(let i=0;i<requested.length;){
 const start=requested[i],endLimit=dayShift(start,30),batch=[];while(i<requested.length&&requested[i]<=endLimit)batch.push(requested[i++]);
 const inflightKey=city+'|'+start+'|'+batch.at(-1);if(wxInflight.has(inflightKey)){await wxInflight.get(inflightKey);continue}
 const job=(async()=>{
  for(const d of batch)wxAttempt.set(wxKey(city,d),Date.now());
  try{
   const params=new URLSearchParams({dataset:'daily-summaries',stations:stations[city].map(a=>a[0]).join(','),startDate:start,endDate:batch.at(-1),dataTypes:'TMAX,TMIN,PRCP,SNOW',units:'standard',format:'json'});
   const response=await fetch('https://www.ncei.noaa.gov/access/services/data/v1?'+params,{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Weather service unavailable');const raw=await response.json();if(!Array.isArray(raw))throw Error('Unexpected weather response');
   for(const date of batch){
    let best=null;for(const [id,name] of stations[city]){const hit=raw.find(r=>r.STATION===id&&r.DATE===date);if(!hit)continue;const daily=weatherValues(hit);if(Object.values(daily).some(v=>v!=null)){const score=Object.values(daily).filter(v=>v!=null).length;if(!best||score>Object.values(best.daily).filter(v=>v!=null).length)best={stationId:id,stationName:name,daily};if(daily.high!=null&&daily.low!=null&&daily.rain!=null)break}}
    if(!best)continue;const old=wxFind(city,date);if(storageMode!=='indexeddb'||!db)continue;
    try{const saved=await saveRecord({...old,key:wxKey(city,date),kind:'weather',city,date,...best,source:'NOAA NCEI Daily Summaries',retrievedAt:new Date().toISOString()},old||null);upsert(wxRows,saved)}catch(e){console.warn('Weather save skipped',e.message)}
   }
  }catch(e){console.warn('Weather lookup pending',e.message)}
 })();wxInflight.set(inflightKey,job);try{await job}finally{wxInflight.delete(inflightKey)}
 }
}
function visitWeather(force=false){
 if(!active)return;const city=weatherCity(active.location),date=active.date;paintVisitWeather();arrivalWeather(copy(active),force).then(paintVisitWeather);fetchWeather(city,[date],force).then(paintVisitWeather);
}
const journal=document.createElement('section');journal.id='bvJournal';
journal.innerHTML=`<div class="bvHero"><h2>Weather, Events & Disruptions</h2><p>Capture conditions that may help explain unusual sales. Not proof of cause.</p></div>
<h3>Daily weather by city</h3><p class="note">Nearby NOAA daily observed high/low, precipitation and snow are automatically retrieved for recorded dates when connected. The archive can lag; note local conditions or temperature now, and the archive can fill in later.</p>
<div class="bvFormGrid"><div><label>City</label><select id="bvWxCity"></select></div><div><label>Date</label><input id="bvWxDate" type="date"></div></div><div id="bvWxView"></div>
<label>Local observed conditions (optional)</label><textarea id="bvWxObservation" placeholder="Cold, snowing, 20°F; heavy rain; wind; road conditions"></textarea><div class="actions"><button type="button" class="primary" id="bvWxSave">Save local observation</button><button type="button" id="bvWxFetch">Refresh NOAA weather</button><button type="button" id="bvReturnVisit">Return to visit</button></div>
<h3>Regional / local disruption</h3><p class="note">Record storms, tornado damage, outages, road closures or event cancellation. Specify what you know; do not assume a sales effect.</p>
<label>Disruption title</label><input id="bvDisTitle" placeholder="Siloam Springs tornado / roads affected"><div class="bvFormGrid"><div><label>From date (if known)</label><input id="bvDisStart" type="date"></div><div><label>Through date (if known)</label><input id="bvDisEnd" type="date"></div></div><label>Affected location(s)</label><div id="bvDisLocs"></div><label>Details / observed impact</label><textarea id="bvDisNote" placeholder="Neither booth damaged; possible travel disruption; actual impact unknown"></textarea><div class="actions"><button type="button" class="primary" id="bvDisSave">Save disruption</button><button type="button" id="bvDisClear">New / clear</button></div>
<h3>Event operating conditions — one record per event day</h3><p class="note">Record actual selling minutes, not setup/packing, subtracting any closed or interrupted time. Enter the same event name used in Sales for a read-only link.</p>
<div class="bvFormGrid"><div><label>Event name</label><input id="bvEvName" placeholder="2nd Saturday"></div><div><label>Event date</label><input id="bvEvDate" type="date"></div><div><label>City (optional)</label><select id="bvEvCity"></select></div><div><label>Event operation</label><select id="bvEvStatus"><option>Normal</option><option>Interrupted</option><option>Ended early</option><option>Cancelled</option></select></div><div><label>Planned selling minutes</label><input id="bvEvPlan" type="number" min="0" max="1440" step="1" placeholder="240 for 4 hours"></div><div><label>Actual selling minutes</label><input id="bvEvActual" type="number" min="0" max="1440" step="1" placeholder="Subtract interruption time"></div><div><label>Gross sales if not entered in Sales (optional)</label><input id="bvEvGross" type="number" min="0" step=".01"></div></div>
<label>Weather / interruption reason or other notes</label><textarea id="bvEvNote" placeholder="Lightning forced city closure; no confirmed effect on normal sales"></textarea><div class="actions"><button type="button" class="primary" id="bvEvSave">Save event conditions</button><button type="button" id="bvEvClear">New / clear</button></div>
<div id="bvJournalStatus" role="status" class="status"></div><h3>Saved disruptions & event notes</h3><div id="bvContextList"></div>`;
page.insertBefore(journal,el('bvHistory'));
el('bvActiveHeader').after(Object.assign(document.createElement('div'),{id:'bvVisitWeather'}),Object.assign(document.createElement('button'),{id:'bvVisitWeatherNote',type:'button',textContent:'Record local weather / disruption'}));
const field=id=>el(id).value.trim(),jstatus=t=>el('bvJournalStatus').textContent=t;
function setWxEditor(city,date){if(city)el('bvWxCity').value=city;el('bvWxDate').value=date||today();showWxEditor();wxLookup(false)}
function showWxEditor(){const city=field('bvWxCity'),date=field('bvWxDate');wxEdit=wxFind(city,date)||null;el('bvWxObservation').value=wxEdit?.observation||'';el('bvWxView').innerHTML=weatherLabel(city,date)}
async function wxLookup(force){const city=field('bvWxCity'),date=field('bvWxDate');if(!validDate(date)||!city)return;el('bvWxFetch').disabled=true;try{await fetchWeather(city,[date],force);if(city===field('bvWxCity')&&date===field('bvWxDate')){el('bvWxView').innerHTML=weatherLabel(city,date);wxEdit=wxFind(city,date)||null;}paintVisitWeather()}finally{el('bvWxFetch').disabled=false}}
const physicalLocation=l=>/^wild west(?:\s+(?:booth\s*)?[abc])?$/i.test(l)?'Wild West':/^(?:the )?locals(?:\s+wall|\s+\(combined\))?$/i.test(l)?'The Locals':l;
const physicalLocations=ls=>[...new Set(ls.map(physicalLocation))];
const contextLocationMatches=(reportLocation,affectedLocation)=>!reportLocation||affectedLocation==='All locations'||physicalLocation(reportLocation)===physicalLocation(affectedLocation)||locMatches(reportLocation,{location:affectedLocation});
function affectedChoices(){
 const start=field('bvDisStart')||today(),end=field('bvDisEnd')||start,g=locationGroups(start,end);
 const standard=physicalLocations(['All locations',...g.regular]),extra=physicalLocations([...g.other,...g.event]).filter(l=>!standard.includes(l));
 return {standard,extra};
}
function retainedHistorical(selected=contextEdit?.locations||[]){
 const {standard,extra}=affectedChoices();
 return physicalLocations(selected).filter(l=>!standard.includes(l)&&!extra.includes(l));
}
function disSelected(){return [...el('bvDisLocs').querySelectorAll('[data-bv-dis-loc]:checked')].map(x=>x.dataset.bvDisLoc)}
function disChecks(selected=[]){
 const {standard,extra}=affectedChoices();selected=physicalLocations(selected);
 const historic=retainedHistorical(contextEdit?.locations||selected);
 const checks=ls=>ls.map(l=>'<label class="bvDisChoice"><input type="checkbox" data-bv-dis-loc="'+E(l)+'" '+(selected.includes(l)?'checked':'')+'><span>'+E(l)+'</span></label>').join('');
 el('bvDisLocs').innerHTML='<div class="bvFormGrid">'+checks(standard)+'</div>'+(extra.length?'<details class="bvDisclosure" '+(extra.some(l=>selected.includes(l))?'open':'')+'><summary>Other locations &amp; events</summary><div class="bvFormGrid">'+checks(extra)+'</div></details>':'')+(historic.length?'<p class="bvTiny">Historical links retained from this record: '+E(historic.join(', '))+'</p>':'');
}
function clearDis(){contextEdit=null;for(const id of ['bvDisTitle','bvDisStart','bvDisEnd','bvDisNote'])el(id).value='';disChecks()}
function clearEvent(){eventEdit=null;for(const id of ['bvEvName','bvEvPlan','bvEvActual','bvEvGross','bvEvNote'])el(id).value='';el('bvEvDate').value=today();el('bvEvStatus').value='Normal';el('bvEvCity').value=''}
function eventStats(e,sales){
 const rows=sales.filter(r=>exact(r)&&r.date===e.date&&r.location==='Event / Other'&&r.eventName?.trim().toLowerCase()===e.name.toLowerCase());
 const amount=rows.length?rows.reduce((sum,r)=>sum+gross(r),0):e.gross;
 return {amount,source:rows.length?'dated Sales ledger':amount!=null?'manual context amount':'no matched sales',perHour:amount!=null&&e.actual>0?amount/(e.actual/60):null};
}
function contextHtml(rows,sales,edit=false){return rows.length?rows.map(c=>{
 const event=c.kind==='event-conditions';const stats=event?eventStats(c,sales):null;
 return '<article class="bvSlot"><div class="bvRow"><b>'+E(event?c.name:c.title)+'</b>'+badge(event?c.status:'Disruption','Wait')+'</div><p>'+E(event?c.date+' · '+(c.city||'City not specified'):(c.start||'Date unconfirmed')+(c.end?' to '+c.end:'')+' · '+(physicalLocations(c.locations||[]).join(', ')||'Affected locations unknown'))+'</p>'+(event?'<p>Planned: '+(c.planned==null?'Unknown':c.planned+' min')+' · Actual: '+(c.actual==null?'Unknown':c.actual+' min')+' · Gross: '+(stats.amount==null?'Unknown':money(stats.amount))+' ('+E(stats.source)+') · '+(stats.perHour==null?'Sales/hr unavailable':money(stats.perHour)+'/actual selling hour')+'</p>':'')+(c.note?'<p>'+E(c.note)+'</p>':'')+(edit?'<button type="button" data-bv-context-edit="'+E(c.key)+'">Edit record</button>':'')+'</article>';
 }).join(''):'<p class="note">No disruption or event condition records yet.</p>'}
function renderJournal(){el('bvContextList').innerHTML=contextHtml([...contextRows].sort((a,b)=>(b.date||b.start||'').localeCompare(a.date||a.start||'')),salesContext,true)}
async function journalLoad(rows){refreshLocalContext(rows);options('bvWxCity',cities,'Choose city');options('bvEvCity',cities,'City not specified');if(!el('bvWxCity').value)el('bvWxCity').value=cities[0];el('bvWxDate').value ||= today();el('bvEvDate').value ||= today();if(!contextEdit)disChecks();showWxEditor();salesContext=await getAll('retailSales');renderJournal()}
el('bvVisitWeatherNote').onclick=()=>{if(active)setWxEditor(weatherCity(active.location),active.date);journal.scrollIntoView({block:'start'})};
el('bvReturnVisit').onclick=()=>{if(active)el('bvActive').scrollIntoView({block:'start'});else el('bvStart').scrollIntoView({block:'start'})};
el('bvJournalJump').onclick=()=>{journal.scrollIntoView({block:'start'});wxLookup(false)};
for(const id of ['bvWxCity','bvWxDate'])el(id).onchange=()=>{showWxEditor();wxLookup(false)};
el('bvWxFetch').onclick=()=>wxLookup(true);
el('bvWxSave').onclick=async()=>{const city=field('bvWxCity'),date=field('bvWxDate'),observation=field('bvWxObservation');if(!city||!validDate(date)||!observation)return jstatus('Choose a city/date and enter the observed conditions.');const old=wxFind(city,date);try{const saved=await saveRecord({...old,key:wxKey(city,date),kind:'weather',city,date,observation},old||null);upsert(wxRows,saved);showWxEditor();paintVisitWeather();jstatus('Local observation saved.')}catch(e){jstatus(e.message)}};
el('bvDisClear').onclick=clearDis;el('bvEvClear').onclick=clearEvent;for(const id of ['bvDisStart','bvDisEnd'])el(id).onchange=()=>disChecks(disSelected());
el('bvDisSave').onclick=async()=>{const title=field('bvDisTitle'),start=field('bvDisStart'),end=field('bvDisEnd'),note=field('bvDisNote'),locations=physicalLocations([...disSelected(),...retainedHistorical()]);if(!title||!note||!locations.length||(start&&!validDate(start))||(end&&(!validDate(end)||!start||end<start)))return jstatus('Enter a title, affected locations and notes. Dates can be unknown; end date cannot precede start date.');const old=contextEdit;try{const saved=await saveRecord({key:old?.key||CT+uuid(),kind:'disruption',title,start,end,locations,note},old||null);upsert(contextRows,saved);clearDis();renderJournal();jstatus('Disruption saved — effect on sales not assumed.')}catch(e){jstatus(e.message)}};
el('bvEvSave').onclick=async()=>{const name=field('bvEvName'),date=field('bvEvDate'),city=field('bvEvCity'),status=field('bvEvStatus'),planned=numeric(field('bvEvPlan')),actual=numeric(field('bvEvActual')),gross=numeric(field('bvEvGross')),note=field('bvEvNote');if(!name||!validDate(date)||[planned,actual].some(x=>x!=null&&(!Number.isInteger(x)||x<0||x>1440))||(gross!=null&&gross<0)||(status==='Cancelled'&&actual!=null&&actual!==0))return jstatus('Check event name, date, selling minutes (0–1440) and sales. Cancelled events cannot have positive actual time.');const old=eventEdit,dupe=contextRows.find(x=>x.kind==='event-conditions'&&x.date===date&&x.name.toLowerCase()===name.toLowerCase()&&x.key!==old?.key);if(dupe)return jstatus('An event with this name/date is already recorded. Edit that record.');try{const saved=await saveRecord({key:old?.key||EC+uuid(),kind:'event-conditions',name,date,city,status,planned,actual,gross,note},old||null);upsert(contextRows,saved);clearEvent();salesContext=await getAll('retailSales');renderJournal();jstatus('Event conditions saved. No sales were added.');if(city)fetchWeather(city,[date])}catch(e){jstatus(e.message)}};
journal.addEventListener('click',e=>{const b=e.target.closest('[data-bv-context-edit]');if(!b)return;const row=contextRows.find(x=>x.key===b.dataset.bvContextEdit);if(!row)return;if(row.kind==='disruption'){contextEdit=row;for(const [id,key] of Object.entries({bvDisTitle:'title',bvDisStart:'start',bvDisEnd:'end',bvDisNote:'note'}))el(id).value=row[key]||'';disChecks(row.locations||[]);el('bvDisTitle').scrollIntoView({block:'center'})}else{eventEdit=row;for(const [id,key] of Object.entries({bvEvName:'name',bvEvDate:'date',bvEvCity:'city',bvEvStatus:'status',bvEvPlan:'planned',bvEvActual:'actual',bvEvGross:'gross',bvEvNote:'note'}))el(id).value=row[key]??'';el('bvEvName').scrollIntoView({block:'center'})}});
function contextReport(rows,meta,l,from,to){
 const within=d=>validDate(d)&&(!from||d>=from)&&(!to||d<=to);
 const daily=new Map();
 const relevant=meta.filter(v=>v.key?.startsWith(VP)&&locMatches(l,v)&&within(v.date));
 for(const r of [...rows.filter(exact),...relevant]){
  const city=weatherCity(r.location);if(!city)continue;const key=city+'|'+r.date;
  if(!daily.has(key))daily.set(key,{city,date:r.date,value:0,lines:0,visits:0});
  const d=daily.get(key);if(r.key?.startsWith(VP))d.visits++;else{d.value+=gross(r);d.lines++}
 }
 const contexts=meta.filter(c=>c.key?.startsWith(CT)||c.key?.startsWith(EC)).filter(c=>c.kind==='disruption'?(!l||c.locations?.some(location=>contextLocationMatches(l,location)))&&(!c.start||!to||c.start<=to)&&(!c.end||!from||c.end>=from):(!l||l==='Event / Other')&&within(c.date));
 for(const c of contexts.filter(c=>c.kind==='event-conditions'&&c.city&&within(c.date))){const key=c.city+'|'+c.date;if(!daily.has(key))daily.set(key,{city:c.city,date:c.date,value:0,lines:0,visits:0,event:true});}
 const list=[...daily.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.city.localeCompare(b.city));
 const table=list.length?'<div class="bvScroll"><table><thead><tr><th>Date / city</th><th>Daily weather / notes</th><th>Recorded gross sales</th></tr></thead><tbody>'+list.map(d=>'<tr><td>'+E(d.date+' · '+d.city)+'</td><td>'+weatherLabel(d.city,d.date)+'</td><td>'+E(d.lines?money(d.value):'No dated sales')+'</td></tr>').join('')+'</tbody></table></div>':'<p>No dated sales or visits in a mapped city for this selection.</p>';
 return {html:'<h3>Weather & sales context</h3><p class="bvNote">Station observations are matched by city and actual sales / visit date, never report-entry date. Missing days are not zero. Weather and disruption records add context; they do not establish causation.</p><button type="button" id="bvOpenJournal">Open weather & disruption journal</button><p id="bvWxReportStatus" class="bvTiny"></p>'+table+'<h3>Regional disruptions & event interruptions</h3>'+contextHtml(contexts,rows),list};
}
async function syncReportWeather(list,run){const groups=new Map();for(const d of list.filter(d=>!wxFind(d.city,d.date)?.daily).slice(0,60)){const g=groups.get(d.city)||[];g.push(d.date);groups.set(d.city,g)}if(!groups.size)return;const status=el('bvWxReportStatus');if(status)status.textContent='Checking up to 60 recent missing city-days; archived observations may lag.';await Promise.all([...groups].map(([city,dates])=>fetchWeather(city,dates)));if(run===analRun&&analMode==='context')await analytics(true)}

// Read-only reports. Sales ledger rows are never rewritten or added to statements.
const analyticsSection=document.createElement('section');analyticsSection.id='bvAnalytics';analyticsSection.innerHTML=`<div class="bvHero"><h2>Sales Analytics & Restocking</h2><p>Color charts for best sellers, weekly patterns and seasonal sales.</p></div><div class="bvCards"><button class="bvCard bvBlue" data-bv-report="best">🏆 Best Sellers<small>Products ranked by units or revenue</small></button><button class="bvCard bvGreen" data-bv-report="days">📅 Busiest & slowest days<small>Sales activity and observations</small></button><button class="bvCard bvPurple" data-bv-report="season">📈 Seasonal Trends<small>Month-to-month changes and seasons</small></button><button class="bvCard bvOrange" data-bv-report="places">🏪 Location Performance<small>Compare locations in the selected period</small></button><button class="bvCard bvPurple" data-bv-report="context">🌦 Weather &amp; Disruptions<small>Daily weather, sales dates, interruptions and regional events</small></button></div><div class="bvFormGrid"><div><label for="bvAnalLoc">Location</label><select id="bvAnalLoc"></select></div><div><label for="bvAnalPeriod">Reporting period</label><select id="bvAnalPeriod"><option value="90">Last 90 days</option><option value="month">This calendar month</option><option value="year">Year to date</option><option value="all">All recorded dates</option><option value="custom">Custom dates</option></select></div><div><label for="bvAnalMetric">Ranking metric</label><select id="bvAnalMetric"><option value="units">Units sold</option><option value="gross">Gross sales</option></select></div><div><label for="bvAnalLimit">Best seller count</label><select id="bvAnalLimit"><option>5</option><option>10</option><option>20</option></select></div><div id="bvAnalFromWrap" hidden><label for="bvAnalFrom">From</label><input id="bvAnalFrom" type="date"></div><div id="bvAnalToWrap" hidden><label for="bvAnalTo">Through</label><input id="bvAnalTo" type="date"></div><div><label for="bvAnalYear">Seasonal year</label><input id="bvAnalYear" type="number" min="2000" max="2100" value="${new Date().getFullYear()}"></div></div><div class="actions"><button type="button" id="bvAnalRefresh">Refresh chart</button><button type="button" id="bvAnalPrint">Print chart</button></div><div id="bvAnalyticsResult" aria-live="polite"></div>`;
el('reports').prepend(analyticsSection);
let analMode='best',analRun=0;
const gross=r=>{const x=retailGross(r);return Number.isFinite(x)?Math.max(0,x):0};
const units=r=>Number.isFinite(Number(r.qty))?Math.max(0,Number(r.qty)):0;
const exact=r=>validDate(r.date)&&(!r.periodStart||r.periodStart===r.date)&&!r.summaryOnly;
function locMatches(l,r){return !l||l===r.location||(l==='Wild West'&&/^Wild West(?: [ABC])?$/.test(r.location))||(l==='The Locals (combined)'&&/^The Locals(?: Wall)?$/.test(r.location))}
function ranges(){const t=today(),p=el('bvAnalPeriod').value;switch(p){case'90':return[dayShift(t,-89),t];case'month':return[t.slice(0,7)+'-01',t];case'year':return[t.slice(0,4)+'-01-01',t];case'custom':return[el('bvAnalFrom').value,el('bvAnalTo').value];default:return['','']}}
function fmt(v,metric){return metric==='gross'?money(v):String(Math.round(v*10)/10)}
function bars(rows,metric,color){
 const max=Math.max(0,...rows.map(r=>r.value));return rows.map(r=>'<div class="bvBarRow"><span>'+E(r.label)+'</span><div class="bvBarTrack"><span style="width:'+(max?Math.min(100,r.value/max*100):0)+'%;background:'+color(r)+'"></span></div><span class="bvBarVal">'+E(r.display??fmt(r.value,metric))+'</span></div>').join('');
}
async function analytics(skipSync=false){
 const run=++analRun;if(!db&&storageMode==='indexeddb')return;
 const selected=el('bvAnalLoc').value;
 const [from,to]=ranges(),metric=el('bvAnalMetric').value;el('bvAnalFromWrap').hidden=el('bvAnalToWrap').hidden=el('bvAnalPeriod').value!=='custom';
 if(from&&to&&from>to){el('bvAnalyticsResult').textContent='Choose a valid date range.';return}
 const [sales,meta]=await Promise.all([getAll('retailSales'),getAll(META)]);if(run!==analRun)return;refreshLocalContext(meta);locationRules=meta.find(r=>r.key===LOCATION_RULE_KEY)||null;
 const group=locationGroups(),regular=[...new Set(['Wild West','The Locals (combined)',...group.regular])],other=[...new Set([...group.other,...group.event,'Event / Other'])].filter(x=>!regular.includes(x)),historical=[...new Set([...group.archive,...sales.map(r=>r.location).filter(Boolean)])].filter(x=>!regular.includes(x)&&!other.includes(x)&&x!=='Home / Available');
 const sel=el('bvAnalLoc');sel.innerHTML='<option value="">All locations</option>'+[['Regular booths',regular],['Other locations & events',other],['Historical locations',historical]].filter(([,ls])=>ls.length).map(([label,ls])=>'<optgroup label="'+E(label)+'">'+ls.map(l=>'<option value="'+E(l)+'">'+E(l)+'</option>').join('')+'</optgroup>').join('');
 sel.value=[...regular,...other,...historical].includes(selected)?selected:'';const l=sel.value;
 const all=sales.filter(r=>locMatches(l,r)&&validDate(r.date)),rows=all.filter(r=>(!from||(r.periodStart||r.date)>=from)&&(!to||r.date<=to));
 const label=(l||'All locations')+' · '+(from||'All start dates')+' to '+(to||'latest');
 const summary='<p class="note">'+E(label)+' · '+rows.length+' ledger lines. Store statements are not counted twice. Undated or missing reports are not assumed to have zero sales.</p>';
 let content='';
 if(analMode==='best'){
  const m=new Map();for(const r of rows){if(r.summaryOnly||!r.qty||!(r.productName||r.sku))continue;const p=resolveProduct(r.productId),name=p?.name||r.productName||r.sku,key=p?.id||r.sku||String(name).toLowerCase();const x=m.get(key)||{label:(p?.sku||r.sku? (p?.sku||r.sku)+' · ':'')+name,units:0,gross:0};x.units+=units(r);x.gross+=gross(r);m.set(key,x)}
  const ranked=[...m.values()].map(x=>({...x,value:x[metric]})).sort((a,b)=>b.value-a.value),n=Number(el('bvAnalLimit').value),limit=ranked[n-1]?.value??-1,list=ranked.filter(x=>x.value>=limit);content='<h3>Best sellers by '+(metric==='units'?'units':'gross revenue')+'</h3>'+summary+(list.length?bars(list,metric,()=> '#246ca8'):'<p>No itemized sales in this period.</p>')+'<p class="note">Ties included; summary-only sales cannot identify best sellers.</p>';
 }else if(analMode==='days'){
  const dated=rows.filter(exact),daily=new Map();for(const r of dated){const k=r.location+'|'+r.date,d=daily.get(k)||{date:r.date,value:0};d.value+=metric==='gross'?gross(r):units(r);daily.set(k,d)}
  const days=weekdays.map((label,i)=>({label,i,value:0,n:0}));for(const d of daily.values()){const w=days[new Date(d.date+'T12:00:00Z').getUTCDay()];w.value+=d.value;w.n++}for(const w of days){w.value=w.n?w.value/w.n:0;w.display=w.n?fmt(w.value,metric)+' · '+w.n+' days':'No dated sales'}
  const ranked=days.filter(w=>w.n).sort((a,b)=>b.value-a.value),busy=ranked.slice(0,3),quiet=ranked.length>=4?ranked.slice(-Math.min(3,ranked.length-3)).reverse():[];
  const observations=meta.filter(x=>x.key?.startsWith(VP)&&x.type==='open'&&['quiet','moderate','busy'].includes(x.traffic)&&validDate(x.date)&&locMatches(l,x)&&(!from||x.date>=from)&&(!to||x.date<=to));const traffic=weekdays.map((label,i)=>{const v=observations.filter(x=>new Date(x.date+'T12:00:00Z').getUTCDay()===i);return {label,value:v.length,display:v.length?v.filter(x=>x.traffic==='quiet').length+' quiet / '+v.length:'No observations'}});
  content='<h3>Recorded weekday sales activity</h3>'+summary+'<p class="bvNote">Average per location-day with itemized dated sales. Days without known data are excluded, not zero. This is a preliminary sales pattern, not actual shopper traffic or a reliable slow-day recommendation.</p>'+bars([...days.slice(1),days[0]],metric,r=>!r.n?'#aebbc5':busy.includes(r)?'#c26243':quiet.includes(r)?'#2d9062':'#7299be')+'<div class="bvFormGrid"><div><h4>Busiest recorded weekdays</h4>'+busy.map(x=>'<p>'+E(x.label)+' · '+E(x.display)+'</p>').join('')+'</div><div><h4>Lower recorded averages</h4>'+(quiet.length?quiet.map(x=>'<p>'+E(x.label)+' · '+E(x.display)+'</p>').join(''):'<p>Insufficient distinct weekdays</p>')+'</div></div><h3>Actual shopper traffic observations</h3><p class="note">Normal shopping-hour visits only. Work nights and unknown traffic are excluded.</p>'+bars([...traffic.slice(1),traffic[0]],'units',()=> '#268d62');
 }else if(analMode==='season'){
  const y=Number(el('bvAnalYear').value);if(!Number.isInteger(y)||y<2000||y>2100)return el('bvAnalyticsResult').textContent='Enter a valid seasonal year.';
  const monthMap=new Map();for(const r of all){const k=r.date.slice(0,7),v=monthMap.get(k)||{value:0,n:0};v.value+=metric==='gross'?gross(r):units(r);v.n++;monthMap.set(k,v)}
  const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];const ms=monthNames.map((label,i)=>{const key=y+'-'+String(i+1).padStart(2,'0'),v=monthMap.get(key),priorKey=i===0?(y-1)+'-12':y+'-'+String(i).padStart(2,'0'),prev=monthMap.get(priorKey);const pct=v&&prev&&prev.value>0?((v.value-prev.value)/prev.value*100):null;return {label,value:v?.value||0,n:v?.n||0,pct,display:v?fmt(v.value,metric)+(pct!=null?' · '+(pct>=0?'+':'')+pct.toFixed(0)+'%':''):'No data'}});
  const seasons=[['Winter (Dec–Feb)',[(y-1)+'-12',y+'-01',y+'-02']],['Spring (Mar–May)',[y+'-03',y+'-04',y+'-05']],['Summer (Jun–Aug)',[y+'-06',y+'-07',y+'-08']],['Fall (Sep–Nov)',[y+'-09',y+'-10',y+'-11']]].map(([label,keys])=>{const months=keys.map(k=>monthMap.get(k)).filter(Boolean),value=months.reduce((a,b)=>a+b.value,0);return {label,value,n:months.length,display:months.length?fmt(value,metric)+' · '+months.length+'/3 months':'No data'}});
  const launches=meta.filter(x=>x.key?.startsWith(VP)&&x.seasonal&&x.date?.startsWith(String(y))&&locMatches(l,x));content='<h3>Seasonal trends · '+y+'</h3><p class="note">Calendar-month recorded sales; month-to-month percentages compare only months with recorded data. Incomplete reporting can skew changes. Summary period totals are assigned to their ending month; actual sale dates are preferred.</p>'+bars(ms,metric,r=>r.pct==null?'#779bc0':r.pct>=0?'#25885b':'#c26243')+'<h3>Seasonal recorded sales</h3>'+bars(seasons,metric,()=> '#7652a1')+'<h3>Seasonal merchandise placed on shelves</h3>'+(launches.length?launches.map(x=>'<div class="bvRow"><b>'+E(x.date)+' · '+E(x.location)+'</b><span>'+E(x.seasonal)+'</span></div>').join(''):'<p>No seasonal placement notes yet. Record them during your booth visits.</p>');
 }else if(analMode==='context'){
  const context=contextReport(rows,meta,l,from,to);el('bvAnalyticsResult').innerHTML=context.html;el('bvOpenJournal').onclick=()=>{tab('boothVisits');journal.scrollIntoView({block:'start'})};if(!skipSync)syncReportWeather(context.list,run).catch(console.warn);return;
 }else{
  const m=new Map();for(const r of rows){const x=m.get(r.location)||{label:r.location,value:0};x.value+=metric==='gross'?gross(r):units(r);m.set(r.location,x)}content='<h3>Location performance</h3>'+summary+bars([...m.values()].sort((a,b)=>b.value-a.value),metric,()=> '#b36a20');
 }
 el('bvAnalyticsResult').innerHTML=content;
}
analyticsSection.addEventListener('click',e=>{const b=e.target.closest('[data-bv-report]');if(b){analMode=b.dataset.bvReport;analytics().catch(e=>el('bvAnalyticsResult').textContent=e.message)}});
for(const id of ['bvAnalLoc','bvAnalPeriod','bvAnalMetric','bvAnalLimit','bvAnalFrom','bvAnalTo','bvAnalYear'])el(id).onchange=()=>analytics().catch(e=>el('bvAnalyticsResult').textContent=e.message);
el('bvAnalRefresh').onclick=()=>analytics().catch(e=>el('bvAnalyticsResult').textContent=e.message);el('bvAnalPrint').onclick=()=>printBusiness('bvAnalyticsResult');
el('bvAnalFrom').value=dayShift(today(),-89);el('bvAnalTo').value=today();
})();
