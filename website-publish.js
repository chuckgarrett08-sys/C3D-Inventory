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
 const stores=new Set(['Wild West A','Wild West B','Wild West C','The Locals','The Locals Wall','Chicken Coop','Pickin Chicken','Rustic Rooster']);
 return rows.filter(p=>!p.mergedInto&&p.showInCatalog!==false&&p.sku&&!p.sku.startsWith('TEST-')).map(p=>{
  if(typeof p.name!=='string'||!p.name.trim())throw Error((p.sku||'An item')+' needs a product name before publishing.');
  const price=p.retail===null||p.retail===undefined||p.retail===''?null:Number(p.retail);
  if(price!==null&&(!Number.isFinite(price)||price<0))throw Error(p.sku+' has an invalid retail price. Correct it before publishing.');
  const photos=recordPhotos(p),cover=p.photo&&photos.includes(p.photo)?p.photo:photos[p.thumbnailIndex||0];
  const stockByLocation=stock.filter(b=>b.productId===p.id&&stores.has(b.location)).map(b=>{if(!Number.isSafeInteger(b.qty)||b.qty<0)throw Error(p.sku+' has an invalid stock count at '+b.location+'. Correct it before publishing.');return {location:b.location,quantity:b.qty};}).filter(b=>b.quantity>0);
  return {id:p.id,sku:p.sku,name:p.name,category:websiteCategory(p),price,images:cover?[cover,...photos.filter(x=>x!==cover)]:photos,locations:stockByLocation.map(b=>b.location),stockByLocation,publicDescription:typeof p.publicDescription==='string'?p.publicDescription:'',keywords:Array.isArray(p.publicKeywords)?p.publicKeywords:[],collections:[]};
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
const WEBSITE_PENDING_KEY='catalog:pendingPublish';
async function websiteAPI(path,active,options={}){
 const r=await fetch(WEBSITE_ORIGIN+path,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+active.session}});
 let value;try{value=await r.json()}catch{throw Error('The publishing service could not be reached. Check your internet connection.');}
 if(!r.ok){const error=Error(value.error||'Website update failed.');error.status=r.status;throw error;}return value;
}
async function websiteDigest(products){const bytes=new TextEncoder().encode(JSON.stringify(products));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
function endWebsiteSession(){if(websiteSession?.poll)clearInterval(websiteSession.poll);websiteSession=null;$('updateWebsite').disabled=false;$('cancelWebsiteUpdate').hidden=true;$('cancelWebsiteUpdate').disabled=false;put(META,{key:WEBSITE_PENDING_KEY,value:null}).catch(()=>{});}
async function websiteSuccess(result){
 const value={snapshotAt:result.snapshotAt,count:result.count};
 $('websiteStatus').textContent='Website updated successfully: '+websiteTime(value.snapshotAt)+' · '+value.count+' products.';
 try{await put(META,{key:WEBSITE_META_KEY,value})}catch(error){$('websiteStatus').textContent+=' The website is saved, but this device could not remember the time.';}
 endWebsiteSession();
}
async function uploadWebsite(active,state){
 if(active.uploading)return;active.uploading=true;$('cancelWebsiteUpdate').disabled=true;clearInterval(active.poll);
 try{
  const products=[],images=new Map(),total=active.products.reduce((n,p)=>n+p.images.length,0);let done=0;
  if(active.products.length<state.count*0.75&&!confirm('This update contains '+active.products.length+' products; the website has '+state.count+'. Publish this smaller catalog? Cancel to check Show in catalog and your tablet inventory.')){endWebsiteSession();$('websiteStatus').textContent='Website update cancelled. The public catalog is unchanged.';return;}
  for(const product of active.products){const uploaded=[];
   for(const src of product.images){
    if(!/^data:image\/(jpeg|png|webp);base64,/.test(src))throw Error(product.sku+' has an unsupported photograph. Replace that photo before publishing.');
    if(!images.has(src)){const comma=src.indexOf(','),type=src.slice(5,src.indexOf(';')),raw=atob(src.slice(comma+1)),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const result=await websiteAPI('/api/publish/image',active,{method:'POST',headers:{'Content-Type':type},body:bytes});images.set(src,result.path);}
    uploaded.push(images.get(src));done++;$('websiteStatus').textContent='Uploading photos: '+done+' of '+total+'. Keep Command Center open.';
   }
   products.push({...product,images:uploaded});
  }
  $('websiteStatus').textContent='Publishing the complete catalog…';
  const result=await websiteAPI('/api/publish/catalog',active,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({products,expectedRevision:state.expectedRevision,publicationId:active.publicationId})});
  await websiteSuccess(result);
 }catch(error){$('websiteStatus').textContent='Website update not confirmed: '+error.message+' Your inventory is safe. Check the website time, then retry if needed.';endWebsiteSession();}
}
async function checkWebsiteAuthorization(){
 const active=websiteSession;if(!active||active.checking||active.uploading)return;
 if(Date.now()>active.expiresAt){$('websiteStatus').textContent='The update request expired. Press Update Website to start again.';endWebsiteSession();return;}
 active.checking=true;
 try{
  const state=await websiteAPI('/api/publish/status',active);
  if(websiteSession!==active)return;
  if(state.state==='complete'){await websiteSuccess({snapshotAt:state.snapshotAt,count:state.publishedCount});return;}
  if(state.authorized)await uploadWebsite(active,state);
 }catch(error){if(error.status!==401)$('websiteStatus').textContent='Waiting for a connection: '+error.message+' Keep Command Center open to retry.';}
 finally{active.checking=false;}
}
function startWebsitePolling(active){websiteSession=active;$('updateWebsite').disabled=true;$('cancelWebsiteUpdate').hidden=false;active.poll=setInterval(checkWebsiteAuthorization,2000);checkWebsiteAuthorization();}
async function updateWebsite(){
 if(websiteSession)return;
 if(!db||storageMode!=='indexeddb')return msg('Permanent inventory storage must be available before publishing.',true);
 if(DB==='C3DInventoryRev8IsolatedTest20261201')return msg('The isolated test page cannot publish to your real website. Open your usual Command Center shortcut.',true);
 if(!navigator.onLine){$('websiteStatus').textContent='Connect to the internet, then press Update Website. Nothing has been published.';return;}
 const session=(uuid()+uuid()).replace(/-/g,''),publicationId=uuid();
 const popup=window.open(WEBSITE_ORIGIN+'/publish?session='+session+'&publicationId='+publicationId,'c3dWebsitePublisher');
 if(!popup){$('websiteStatus').textContent='Allow pop-ups for Command Center, then press Update Website again.';return;}
 $('updateWebsite').disabled=true;
 $('websiteStatus').textContent='On the publishing page, tap Authorize Website Update. Then return here using your C3D shortcut and keep Command Center open.';
 try{
  const {rows,stock}=await readWebsiteInventory(),products=websiteProducts(rows,stock);
  if(!products.length)throw Error('No saved products are selected for the catalog.');
  const pending={session,publicationId,expiresAt:Date.now()+30*60*1000,digest:await websiteDigest(products)};
  await put(META,{key:WEBSITE_PENDING_KEY,value:pending});startWebsitePolling({...pending,products});
 }catch(error){$('updateWebsite').disabled=false;$('websiteStatus').textContent='Website not updated: '+error.message;}
}
const cancelWebsite=document.createElement('button');cancelWebsite.id='cancelWebsiteUpdate';cancelWebsite.type='button';cancelWebsite.hidden=true;cancelWebsite.textContent='Cancel website update';cancelWebsite.onclick=()=>{if(websiteSession?.uploading)return;endWebsiteSession();$('websiteStatus').textContent='Website update cancelled. Public catalog unchanged.';};$('updateWebsite').after(cancelWebsite);
$('updateWebsite').onclick=updateWebsite;
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkWebsiteAuthorization();});
async function restoreWebsiteSession(){
 await showWebsiteStatus();
 const pending=(await get(META,WEBSITE_PENDING_KEY))?.value;
 if(!pending||pending.expiresAt<Date.now()||DB==='C3DInventoryRev8IsolatedTest20261201')return;
 const {rows,stock}=await readWebsiteInventory(),products=websiteProducts(rows,stock);
 if(await websiteDigest(products)!==pending.digest){await put(META,{key:WEBSITE_PENDING_KEY,value:null});$('websiteStatus').textContent='Saved inventory changed while the update was waiting. Press Update Website again to publish the current inventory.';return;}
 $('websiteStatus').textContent='Resuming your requested website update. Keep Command Center open. If not yet authorized, use the publishing page to authorize it first.';startWebsitePolling({...pending,products});
}
const websiteStartup=setInterval(()=>{if(db&&storageMode==='indexeddb'){clearInterval(websiteStartup);restoreWebsiteSession().catch(error=>{$('websiteStatus').textContent='Could not resume website update: '+error.message;});}},500);
