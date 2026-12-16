// Explicit website publishing. No inventory save or background timer publishes.
const WEBSITE_ORIGIN='https://c3dwildlife.com';
const WEBSITE_META_KEY='catalog:lastPublished';
let websiteSession=null;
const websitePanel=document.createElement('section');
websitePanel.id='websitePublishing';
websitePanel.innerHTML='<h2>Website catalog</h2><p class="note">Save your changes, make your backup, then update the website when you are ready. The public catalog stays at your last successful update until you publish again.</p><div class="actions"><button type="button" class="primary" id="updateWebsite">Update Website</button><a href="https://c3dwildlife.com" target="_blank" rel="noopener">View website</a></div><p id="websiteStatus" role="status" class="note">No website update recorded on this device yet.</p>';
$('notice').after(websitePanel);
const catalogField=document.createElement('label');
catalogField.className='inline';catalogField.innerHTML='<input type="checkbox" id="showInCatalog" checked style="width:auto"> Show in catalog';
$('notes').after(catalogField);
function websiteTime(at){return new Date(at).toLocaleString('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'})+' CT';}
async function showWebsiteStatus(){if(!db||storageMode!=='indexeddb')return;const saved=await get(META,WEBSITE_META_KEY);if(saved?.value)$('websiteStatus').textContent='Last successful website update: '+websiteTime(saved.value.snapshotAt)+' · '+saved.value.count+' products.';}
function websiteCategory(p){
 const name=(String(p.name||'')+' '+String(p.type||'')).toLowerCase(),code=p.category;
 if(/coaster/.test(name))return 'Coasters';
 if(/switch cover/.test(name))return 'UV Printed Products';
 if(/shadow.?box|layered scene/.test(name))return 'Shadow Boxes & Layered Art';
 if(/ornament/.test(name)||code==='ORN')return 'Ornaments';
 if(/key.?chain/.test(name))return 'Keychains & Accessories';
 if(/sign|plaque/.test(name))return 'Signs & Plaques';
 return ({'3DP':'3D Printed Figures & Animals',CLK:'Clickers & Fidgets',SQH:'Squishies',MAG:'Magnets',TBL:'Tumblers, Mugs & Drinkware',LZR:'Laser Engraved Products',UVP:'UV Printed Products',DTF:'UV-DTF Products',ROK:'Rocks & Paint-Your-Own',MINI:'Miniatures & Mystery Items',GBL:'Miniatures & Mystery Items',HYP:'Hype Chains & Medallions',RES:'Other Gifts & Collectibles'})[code]||'Other Gifts & Collectibles';
}
function websiteProducts(rows,stock){
 const stores=new Set(['Wild West A','Wild West B','Wild West C','The Locals','Chicken Coop','Pickin Chicken','Rustic Rooster']);
 return rows.filter(p=>!p.mergedInto&&p.showInCatalog!==false&&p.sku&&!p.sku.startsWith('TEST-')).map(p=>{
  if(typeof p.name!=='string'||!p.name.trim())throw Error((p.sku||'An item')+' needs a product name before publishing.');
  const price=p.retail===null||p.retail===undefined||p.retail===''?null:Number(p.retail);
  if(price!==null&&(!Number.isFinite(price)||price<0))throw Error(p.sku+' has an invalid retail price. Correct it before publishing.');
  const photos=recordPhotos(p),cover=p.photo&&photos.includes(p.photo)?p.photo:photos[p.thumbnailIndex||0];
  return {id:p.id,sku:p.sku,name:p.name,category:websiteCategory(p),price,images:cover?[cover,...photos.filter(x=>x!==cover)]:photos,locations:[...new Set(stock.filter(b=>b.productId===p.id&&b.qty>0&&stores.has(b.location)).map(b=>b.location))],publicDescription:typeof p.publicDescription==='string'?p.publicDescription:'',keywords:Array.isArray(p.publicKeywords)?p.publicKeywords:[],collections:[]};
 });
}
function readWebsiteInventory(){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction([PRODUCTS,STOCK],'readonly');let rows,stock;
  tx.objectStore(PRODUCTS).getAll().onsuccess=e=>rows=e.target.result;
  tx.objectStore(STOCK).getAll().onsuccess=e=>stock=e.target.result;
  tx.oncomplete=()=>resolve({rows,stock});tx.onerror=tx.onabort=()=>reject(tx.error||Error('Could not read the saved inventory.'));
 });
}
function endWebsiteSession(){if(websiteSession?.poll)clearInterval(websiteSession.poll);websiteSession=null;$('updateWebsite').disabled=false;}
async function updateWebsite(){
 if(websiteSession)return;
 if(!db||storageMode!=='indexeddb')return msg('Permanent inventory storage must be available before publishing.',true);
 if(DB==='C3DInventoryRev8IsolatedTest20261201')return msg('The isolated test page cannot publish to your real website. Open your usual Command Center shortcut.',true);
 if(!navigator.onLine){$('websiteStatus').textContent='Connect to the internet, then press Update Website. Nothing has been published.';return;}
 const session=uuid(),publicationId=uuid();
 // Open during the tap so tablet browsers can allow the publishing window.
 const popup=window.open(WEBSITE_ORIGIN+'/publish?session='+encodeURIComponent(session),'c3dWebsitePublisher');
 if(!popup){$('websiteStatus').textContent='Allow pop-ups for Command Center, then press Update Website again.';return;}
 websiteSession={session,popup,snapshot:null,sent:false,poll:null};$('updateWebsite').disabled=true;
 $('websiteStatus').textContent='Preparing saved inventory. Sign in on the publishing page if asked; keep Command Center open.';
 try{
  const {rows,stock}=await readWebsiteInventory();
  const products=websiteProducts(rows,stock);
  if(!products.length)throw Error('No saved products are selected for the catalog.');
  if(!websiteSession||websiteSession.session!==session)return;
  websiteSession.snapshot={products,publicationId};
  websiteSession.poll=setInterval(()=>{if(websiteSession?.session===session&&popup.closed){$('websiteStatus').textContent='Publishing window closed. Check the website update time if you closed it during publishing, then press Update Website again if needed.';endWebsiteSession();}},1500);
 }catch(error){popup.close();endWebsiteSession();$('websiteStatus').textContent='Website not updated: '+error.message;}
}
window.addEventListener('message',async event=>{
 const active=websiteSession;
 if(!active||event.origin!==WEBSITE_ORIGIN||event.source!==active.popup||event.data?.session!==active.session)return;
 const message=event.data;
 if(message.type==='c3d-publisher-ready'&&active.snapshot&&!active.sent){active.popup.postMessage({type:'c3d-publisher-data',session:active.session,snapshot:active.snapshot},WEBSITE_ORIGIN);active.sent=true;}
 if(message.type==='c3d-publisher-progress')$('websiteStatus').textContent=message.message;
 if(message.type==='c3d-publisher-error'){$('websiteStatus').textContent='Website update not confirmed: '+message.message+' You can retry. Inventory and backup are unchanged.';endWebsiteSession();}
 if(message.type==='c3d-publisher-success'&&message.publicationId===active.snapshot?.publicationId){
  const value={snapshotAt:message.snapshotAt,count:message.count};
  $('websiteStatus').textContent='Website updated successfully: '+websiteTime(value.snapshotAt)+' · '+value.count+' products.';
  try{await put(META,{key:WEBSITE_META_KEY,value})}catch(error){$('websiteStatus').textContent+=' Website saved, but this device could not remember the update time.';}
  endWebsiteSession();
 }
});
$('updateWebsite').onclick=updateWebsite;
// Display local publication receipt after the existing startup opens IndexedDB.
const websiteStartup=setInterval(()=>{if(db&&storageMode==='indexeddb'){clearInterval(websiteStartup);showWebsiteStatus().catch(()=>{});}},500);
