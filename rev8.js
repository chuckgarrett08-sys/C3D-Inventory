// Revision 8: local photo tools, stock removal, and reviewed, reversible product merges.
function productCodes(p){return [...new Set([p.sku,...(p.alternateSkus||[])].filter(Boolean).map(s=>String(s).toUpperCase()))]}
function productSearchText(p){return [p.name,p.sku,p.type,p.supplier,p.notes,...(p.alternateSkus||[]),...(p.alternateNames||[])].join(' ').toLowerCase()}
function resolveProduct(id){let p=allProducts.find(p=>p.id===id),seen=new Set();while(p?.mergedInto&&!seen.has(p.id)){seen.add(p.id);p=allProducts.find(x=>x.id===p.mergedInto)}return p}
function recordPhotos(p){return [...new Set([...(Array.isArray(p.photos)?p.photos:[]),p.photo].filter(s=>typeof s==='string'&&s.startsWith('data:image/')))]}
const rev8Styles=document.createElement('style');rev8Styles.textContent=`#photoViewer{width:min(96vw,900px)}#viewerStage{height:60vh;overflow:hidden;touch-action:none;background:#17212a;display:flex;align-items:center;justify-content:center}#viewerImage{max-width:100%;max-height:100%;object-fit:contain;transform-origin:center;user-select:none;pointer-events:none}#photoViewer button,#photoFinder button,#mergeDialog button{margin:4px}#finderResults img{width:90px;height:90px;object-fit:contain;cursor:pointer}img[role=button]{cursor:zoom-in}#mergeLocations input{min-width:85px}.rev8Result{border-top:1px solid #ddd;padding:12px 0}#mergeDialog{width:min(95vw,800px)}`;document.head.append(rev8Styles);
document.body.insertAdjacentHTML('beforeend',`
<dialog id="photoViewer" aria-labelledby="viewerTitle"><h2 id="viewerTitle">Photos</h2><p id="viewerCount"></p><div id="viewerStage"><img id="viewerImage" alt="Enlarged product photograph" draggable="false"></div><div class="actions"><button id="viewerPrev" onclick="viewerStep(-1)">← Previous</button><button id="viewerNext" onclick="viewerStep(1)">Next →</button><button onclick="viewerZoom(1.4)">Zoom +</button><button onclick="viewerZoom(1/1.4)">Zoom −</button><button onclick="viewerReset()">Fit</button><button onclick="document.getElementById('photoViewer').close()">Close</button></div><p class="note">Pinch to zoom, drag to move; swipe left or right at Fit to browse photos.</p></dialog>
<dialog id="photoFinder" aria-labelledby="finderTitle"><h2 id="finderTitle">Find by Photo</h2><p class="note">Photo search v4 uses image recognition on this device. Photos stay here. First use downloads about 110 MB and prepares your saved photos; use Wi-Fi and allow several minutes. Matches still need checking, especially similar sizes or colors.</p><label>Search method</label><select id="finderMethod"><option value="smart">Smarter image recognition</option><option value="basic">Basic comparison</option></select><button onclick="preparePhotoRecognition()">Prepare smarter photo search</button><label>Search collection</label><select id="finderScope"><option value="shop">Shop inventory</option><option value="vinted">Vinted</option><option value="all">Both collections</option></select><div class="actions"><button onclick="finderPick(true)">📷 Take Photo</button><button onclick="finderPick(false)">Choose Existing Photo</button><button onclick="useDraftPhoto()">Use current entry photo</button><button onclick="document.getElementById('photoFinder').close()">Close</button></div><input hidden type="file" accept="image/*" id="finderInput"><p id="finderStatus" role="status"></p><div id="finderResults"></div></dialog>
<dialog id="mergeDialog" aria-labelledby="mergeTitle"><h2 id="mergeTitle">Merge Duplicate Products</h2><p class="note">Choose the SKU to keep. Both SKUs and descriptions will find that product. Prior sales remain unchanged. Review stock at every location; the suggested quantity is the larger existing count to help avoid double counting.</p><label>Primary product to keep</label><select id="mergePrimary"></select><label>Duplicate product</label><select id="mergeDuplicate"></select><div id="mergeLocations"></div><p id="mergeError" class="error" role="status"></p><div class="actions"><button id="mergeSave" class="primary" onclick="commitMerge()">Reviewed — merge products</button><button onclick="document.getElementById('mergeDialog').close()">Cancel</button></div></dialog>`);
for(const [target,scope] of [['matches','shop'],['entries','shop'],['vinList','vinted']]){const b=document.createElement('button');b.type='button';b.textContent='🔎 Find by Photo';b.onclick=()=>openPhotoFinder(scope);$(target).before(b)}
const mergeButton=document.createElement('button');mergeButton.textContent='Merge Duplicate Products';mergeButton.onclick=openMerge;$('entries').before(mergeButton);
const auditSection=document.createElement('section');auditSection.innerHTML='<h2>Stock removals & duplicate merges</h2><p class="note">Damage and loss record the item cost when removed. Count corrections have no damage cost. Unknown costs are flagged for review.</p><div class="actions"><button onclick="renderAudit()">Refresh history</button><button onclick="exportRemovalCSV()">Export removals CSV</button><button onclick="printBusiness(\'rev8History\')">Print history</button></div><div id="rev8History"></div>';$('reports').append(auditSection);
let viewer={photos:[],index:0,title:'',scale:1,x:0,y:0},viewerPointers=new Map(),viewerStart=null;
function openViewer(photos,index,title){if(!photos.length)return msg('No saved photographs for this item.',true);viewer={photos:[...photos],index:Math.max(0,Math.min(index,photos.length-1)),title,scale:1,x:0,y:0};viewerShow();if(!$('photoViewer').open)$('photoViewer').showModal()}
function viewerTransform(){$('viewerImage').style.transform=`translate(${viewer.x}px,${viewer.y}px) scale(${viewer.scale})`}
function viewerReset(){viewer.scale=1;viewer.x=viewer.y=0;viewerTransform()}
function viewerShow(){$('viewerTitle').textContent=viewer.title;$('viewerCount').textContent=`Photo ${viewer.index+1} of ${viewer.photos.length}`;$('viewerImage').src=viewer.photos[viewer.index];$('viewerPrev').disabled=viewer.index===0;$('viewerNext').disabled=viewer.index===viewer.photos.length-1;viewerReset()}
function viewerStep(d){const i=viewer.index+d;if(i<0||i>=viewer.photos.length)return;viewer.index=i;viewerShow()}
function viewerZoom(f){viewer.scale=Math.max(1,Math.min(8,viewer.scale*f));if(viewer.scale===1)viewer.x=viewer.y=0;viewerTransform()}
function viewDraftPhotos(v,i){openViewer(v?vinPhotos:photoGallery,i,v?($('vinEditId').value?'Vinted — ':'New Vinted item — ')+$('vinName').value:($('sku').value||'New product')+' — '+$('name').value)}
async function viewSaved(v,id){const p=v?await get('vinted',id):resolveProduct(id);if(p)openViewer(recordPhotos(p),0,(v?p.vin:p.sku)+' — '+p.name)}
document.addEventListener('click',e=>{const p=e.target.closest('[data-view-product]'),v=e.target.closest('[data-view-vin]');if(p)viewSaved(false,p.dataset.viewProduct);if(v)viewSaved(true,v.dataset.viewVin)});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('img[role=button]')){e.preventDefault();e.target.click()}if(!$('photoViewer').open)return;if(e.key==='ArrowLeft')viewerStep(-1);if(e.key==='ArrowRight')viewerStep(1)});
$('viewerStage').addEventListener('wheel',e=>{e.preventDefault();viewerZoom(e.deltaY<0?1.15:1/1.15)},{passive:false});
const pointDistance=()=>{const a=[...viewerPointers.values()];return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
$('viewerStage').addEventListener('pointerdown',e=>{e.preventDefault();$('viewerStage').setPointerCapture(e.pointerId);viewerPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});viewerStart={x:e.clientX,y:e.clientY,panX:viewer.x,panY:viewer.y,scale:viewer.scale,distance:pointDistance(),multi:viewerPointers.size>1};});
$('viewerStage').addEventListener('pointermove',e=>{if(!viewerPointers.has(e.pointerId)||!viewerStart)return;viewerPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(viewerPointers.size===2&&viewerStart.distance){viewer.scale=Math.max(1,Math.min(8,viewerStart.scale*pointDistance()/viewerStart.distance));viewerTransform()}else if(viewerPointers.size===1&&viewer.scale>1&&!viewerStart.multi){viewer.x=viewerStart.panX+e.clientX-viewerStart.x;viewer.y=viewerStart.panY+e.clientY-viewerStart.y;viewerTransform()}});
function endViewerPointer(e){if(!viewerPointers.has(e.pointerId))return;if(e.type!=='pointercancel'&&viewerPointers.size===1&&viewerStart&&!viewerStart.multi&&viewer.scale===1){const dx=e.clientX-viewerStart.x,dy=e.clientY-viewerStart.y;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))viewerStep(dx<0?1:-1)}viewerPointers.delete(e.pointerId);if(!viewerPointers.size)viewerStart=null}
$('viewerStage').addEventListener('pointerup',endViewerPointer);$('viewerStage').addEventListener('pointercancel',endViewerPointer);$('photoViewer').addEventListener('close',()=>{viewerPointers.clear();viewerStart=null});

// Local visual comparison v3: joint colors, outlines and a detected colorful subject.
// These are suggestions, not object recognition or calibrated confidence scores.
const photoFeatureCache=new Map();let finderRun=0,finderCandidates=[];
function photoSubjectRegion(a,w=64,h=64){
 // Connected colorful pixels distinguish many shop products from neutral tables.
 // Keep the original and fixed crops too: neutral products may have no region.
 const mask=new Uint8Array(w*h),seen=new Uint8Array(w*h);let best=null;
 for(let i=0;i<mask.length;i++){const j=i*4,max=Math.max(a[j],a[j+1],a[j+2]),min=Math.min(a[j],a[j+1],a[j+2]);mask[i]=max>65&&(max-min)/max>.50?1:0;}
 for(let i=0;i<mask.length;i++){
  if(!mask[i]||seen[i])continue;const queue=[i];seen[i]=1;let count=0,sx=0,sy=0,x0=w,y0=h,x1=0,y1=0;
  for(let k=0;k<queue.length;k++){const n=queue[k],x=n%w,y=Math.floor(n/w);count++;sx+=x;sy+=y;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const next=yy*w+xx;if(mask[next]&&!seen[next]){seen[next]=1;queue.push(next)}}
  }
  const cx=sx/count/w,cy=sy/count/h,center=Math.hypot(cx-.5,cy-.5),area=(x1-x0+1)*(y1-y0+1)/(w*h);
  if(count<w*h*.015||area>.92||center>.36||x1-x0<4||y1-y0<4)continue;
  const score=count*Math.exp(-12*center*center);if(!best||score>best.score)best={score,x0,y0,x1,y1};
 }
 if(!best)return null;const padX=Math.max(.5,(best.x1-best.x0)*.02),padY=Math.max(.5,(best.y1-best.y0)*.02),x=Math.max(0,best.x0-padX),y=Math.max(0,best.y0-padY),right=Math.min(w,best.x1+1+padX),bottom=Math.min(h,best.y1+1+padY);
 return [x/w,y/h,(right-x)/w,(bottom-y)/h];
}
function photoPixelsFeature(a){
 const hist=new Float32Array(4*78),colors=new Float32Array(8*8*3),gray=new Float32Array(32*32),rawColors=new Float32Array(8*8*3),edges=new Float32Array(4*4*8);
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const i=y*32+x,j=i*4,r=a[j]/255,g=a[j+1]/255,b=a[j+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,s=max?d/max:0;
  let h=0;if(d){if(max===r)h=((g-b)/d+6)%6;else if(max===g)h=(b-r)/d+2;else h=(r-g)/d+4;}
  const hue=s<.12?12:Math.min(11,Math.floor(h*2)),sat=Math.min(2,Math.floor(s*3)),v=max<.5?0:1,cell=(y>>4)*2+(x>>4);
  hist[cell*78+hue*6+sat*2+v]+=1/256;
  const c=((y>>2)*8+(x>>2))*3,light=Math.max(.12,max);colors[c]+=r/light/16;colors[c+1]+=g/light/16;colors[c+2]+=b/light/16;
  rawColors[c]+=r/16;rawColors[c+1]+=g/16;rawColors[c+2]+=b/16;
  gray[i]=.299*r+.587*g+.114*b;
 }
 for(let y=1;y<31;y++)for(let x=1;x<31;x++){
  const i=y*32+x,dx=gray[i+1]-gray[i-1],dy=gray[i+32]-gray[i-32],mag=Math.hypot(dx,dy),angle=(Math.atan2(dy,dx)+Math.PI)%(Math.PI);
  edges[((y>>3)*4+(x>>3))*8+Math.min(7,Math.floor(angle/Math.PI*8))]+=mag;
 }
 // Normalize edges globally to retain the object's spatial structure.
 const norm=edges.reduce((s,n)=>s+n,0);if(norm)for(let i=0;i<edges.length;i++)edges[i]/=norm;
 // Blend neighboring hue bins across the red wraparound, and merge light/dark
 // and saturation bins. Lighting should not turn the same hue into a new color.
 const smooth=new Float32Array(hist.length);
 for(let cell=0;cell<4;cell++)for(let hue=0;hue<13;hue++)for(let sat=0;sat<3;sat++){
  const n=hist[cell*78+hue*6+sat*2]+hist[cell*78+hue*6+sat*2+1];
  for(const [offset,weight] of [[-1,.25],[0,.5],[1,.25]]){const hh=hue===12?12:(hue+offset+12)%12;for(let ss=0;ss<3;ss++)for(let v=0;v<2;v++)smooth[cell*78+hh*6+ss*2+v]+=n*weight/6;}
 }
 return {hist:smooth,colors,edges,previous:{hist,colors:rawColors,edges}};
}
function imageFeatures(src){
 if(photoFeatureCache.has(src))return photoFeatureCache.get(src);
 const task=new Promise((resolve,reject)=>{const im=new Image();im.onerror=()=>reject(Error('Unreadable photograph'));im.onload=()=>{try{
  const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d',{willReadFrequently:true}),w=im.naturalWidth,h=im.naturalHeight;
  const regions=[[0,0,w,h]],side=Math.min(w,h);for(const scale of [.85,.65]){const s=side*scale;regions.push([(w-s)/2,(h-s)/2,s,s]);}
  const detection=document.createElement('canvas');detection.width=detection.height=64;const dc=detection.getContext('2d',{willReadFrequently:true});dc.fillStyle='#fff';dc.fillRect(0,0,64,64);dc.drawImage(im,0,0,64,64);const subject=photoSubjectRegion(dc.getImageData(0,0,64,64).data);
  if(subject)regions.push([subject[0]*w,subject[1]*h,subject[2]*w,subject[3]*h]);
  const variants=regions.map(([sx,sy,sw,sh])=>{x.fillStyle='#fff';x.fillRect(0,0,32,32);x.drawImage(im,sx,sy,sw,sh,0,0,32,32);return photoPixelsFeature(x.getImageData(0,0,32,32).data)});
  resolve(variants);
 }catch(e){reject(e)}};im.src=src});
 // Limit retained decoded features when a user tries many searches.
 if(photoFeatureCache.size>=1200)photoFeatureCache.delete(photoFeatureCache.keys().next().value);
 photoFeatureCache.set(src,task);task.catch(()=>photoFeatureCache.delete(src));return task;
}
function featureDistance(a,b){
 const diff=(x,y)=>x.reduce((s,n,i)=>s+Math.abs(n-y[i]),0)/x.length;
 let best=Infinity;for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
  const x=a[i],y=b[j],hist=x.hist.reduce((s,n,k)=>s+Math.abs(n-y.hist[k]),0)/8,edge=x.edges.reduce((s,n,k)=>s+Math.abs(n-y.edges[k]),0)/2;
  const cropPenalty=i===3||j===3?.005*(i!==j):.015*Math.abs(i-j);
  const focusPenalty=.025*((a.length>3&&i!==3)+(b.length>3&&j!==3));
  const d=.35*hist+.15*edge+.50*diff(x.colors,y.colors)+cropPenalty+focusPenalty;best=Math.min(best,d);
 }return best;
}
function wholePhotoDistance(a,b){
 const diff=(u,v)=>u.reduce((s,n,i)=>s+Math.abs(n-v[i]),0)/u.length;let best=Infinity;
 for(let i=0;i<Math.min(3,a.length);i++)for(let j=0;j<Math.min(3,b.length);j++){const x=a[i].previous,y=b[j].previous,hist=x.hist.reduce((s,n,k)=>s+Math.abs(n-y.hist[k]),0)/8,edge=x.edges.reduce((s,n,k)=>s+Math.abs(n-y.edges[k]),0)/2;best=Math.min(best,.45*hist+.30*edge+.25*diff(x.colors,y.colors)+.015*Math.abs(i-j))}return best;
}
function selectPhotoSuggestions(matches,limit=12){
 const focused=[...matches].sort((a,b)=>a.distance-b.distance),whole=[...matches].sort((a,b)=>a.wholeDistance-b.wholeDistance),picked=[],seen=new Set();
 const add=(m,method)=>{if(picked.length>=limit||seen.has(m.index))return;seen.add(m.index);picked.push({...m,method})};
 for(const m of focused.slice(0,Math.ceil(limit/2)))add(m,'Product detail comparison');
 for(const m of whole.slice(0,Math.floor(limit/2)))add(m,'Original comparison');
 for(const m of focused)add(m,'Product detail comparison');
 return picked;
}
function openPhotoFinder(scope='shop'){$('finderScope').value=scope;$('finderStatus').textContent='Photo search v4 — take or choose a photo, or prepare smarter search first. First preparation is slower.';$('finderResults').replaceChildren();$('photoFinder').showModal()}
function finderPick(camera){const f=$('finderInput');f.value='';if(camera)f.setAttribute('capture','environment');else f.removeAttribute('capture');f.click()}
$('finderInput').addEventListener('change',async e=>{try{const f=e.target.files[0];if(f)await runPhotoSearch(await compressPhoto(f))}catch(err){$('finderStatus').textContent=err.message}});
async function useDraftPhoto(){const v=$('finderScope').value==='vinted',p=v?vinPhotos[vinThumb]:photoGallery[thumbnailIndex];if(!p){$('finderStatus').textContent='No photo on the current entry. Choose or take a photo.';return}await runPhotoSearch(p)}
async function runBasicPhotoSearch(src){const run=++finderRun,scope=$('finderScope').value;$('finderResults').replaceChildren();$('finderStatus').textContent='Comparing saved photographs…';try{const f=await imageFeatures(src);finderCandidates=[];if(scope!=='vinted')finderCandidates.push(...products.map(p=>({p,v:false})));if(scope!=='shop')finderCandidates.push(...(await getAll('vinted')).map(p=>({p,v:true})));const matches=[];let count=0,unreadable=0;for(let i=0;i<finderCandidates.length;i++){if(run!==finderRun||!$('photoFinder').open)return;const candidate=finderCandidates[i];let best=Infinity,wholeBest=Infinity,matchPhoto='',wholeMatchPhoto='';for(const photo of recordPhotos(candidate.p)){try{const features=await imageFeatures(photo),d=featureDistance(f,features),whole=wholePhotoDistance(f,features);count++;if(whole<wholeBest){wholeBest=whole;wholeMatchPhoto=photo}if(d<best){best=d;matchPhoto=photo}}catch(e){unreadable++}}if(Number.isFinite(best))matches.push({...candidate,distance:best,wholeDistance:wholeBest,wholeMatchPhoto,matchPhoto,index:i});if(i%12===0){$('finderStatus').textContent=`Checked ${i+1} of ${finderCandidates.length} items…`;await new Promise(r=>setTimeout(r,0))}}if(run!==finderRun||!$('photoFinder').open)return;matches.sort((a,b)=>a.distance-b.distance);$('finderStatus').textContent=`Compared ${count} photos. ${matches.length?'Visual suggestions below — a correct match is not guaranteed.':'No readable saved photographs in this collection.'}${unreadable?' '+unreadable+' unreadable photos skipped.':''}`;$('finderResults').innerHTML=selectPhotoSuggestions(matches).map((m,i)=>`<div class="rev8Result"><b>${i+1}. ${escapeHTML(m.v?m.p.vin:m.p.sku)} — ${escapeHTML(m.p.name)}</b><p>${m.v?'Vinted · '+escapeHTML(m.p.owner):'Shop inventory'} · ${escapeHTML(m.method)} · verify the product</p><img src="${escapeHTML(m.method==='Original comparison'?m.wholeMatchPhoto:m.matchPhoto)}" alt="View match" role="button" tabindex="0" data-finder-view="${m.index}"><button data-finder-select="${m.index}">Open saved item</button></div>`).join('')}catch(e){if(run===finderRun)$('finderStatus').textContent='Photo search could not finish: '+e.message}}
// Recognition runs in its own worker; its separate cache never edits inventory.
let recognitionWorker=null,recognitionRequestId=0;
const recognitionRequests=new Map();
function stopPhotoRecognition(){
 if(recognitionWorker)recognitionWorker.terminate();recognitionWorker=null;
 for(const request of recognitionRequests.values())request.reject(Error('Photo search stopped'));
 recognitionRequests.clear();
}
function recognitionRequest(action,src,onProgress){
 return new Promise((resolve,reject)=>{
  try{
   if(!recognitionWorker){
    recognitionWorker=new Worker(new URL('./photo-recognition-worker.js',location.href),{type:'module'});
    recognitionWorker.onmessage=({data})=>{const request=recognitionRequests.get(data.id);if(!request)return;
     if(data.type==='progress'){request.onProgress?.(data.progress);return;}
     recognitionRequests.delete(data.id);if(data.type==='error')request.reject(Error(data.message));else request.resolve(data);
    };
    recognitionWorker.onerror=()=>{stopPhotoRecognition()};
   }
   const id=++recognitionRequestId;recognitionRequests.set(id,{resolve,reject,onProgress});recognitionWorker.postMessage({id,action,src});
  }catch{reject(Error('Photo recognition needs a supported browser. Use Basic comparison for now.'))}
 });
}
function photoRecognitionActive(run){return run===finderRun&&$('photoFinder').open}
async function recognitionCandidates(scope){const candidates=[];if(scope!=='vinted')candidates.push(...products.map(p=>({p,v:false})));if(scope!=='shop')candidates.push(...(await getAll('vinted')).map(p=>({p,v:true})));return candidates}
function recognitionSimilarity(a,b){let score=0;for(let i=0;i<a.length;i++)score+=a[i]*b[i];return score}
async function preparePhotoRecognition(){
 stopPhotoRecognition();const run=++finderRun;$('finderMethod').value='smart';$('finderResults').replaceChildren();
 try{
  $('finderStatus').textContent='Preparing photo recognition. Keep this page open; the first download and preparation can take several minutes.';
  await recognitionRequest('init',null,p=>{if(photoRecognitionActive(run))$('finderStatus').textContent='Downloading photo recognition… '+Math.round(p)+'%. Keep this page open.'});
  if(!photoRecognitionActive(run))return;
  const candidates=await recognitionCandidates($('finderScope').value),photos=[...new Set(candidates.flatMap(c=>recordPhotos(c.p)))];let count=0,skipped=0,persistent=true;
  for(const src of photos){if(!photoRecognitionActive(run))return;try{const result=await recognitionRequest('embed',src);persistent=persistent&&result.persistent;count++}catch(error){if(!photoRecognitionActive(run))return;skipped++}
   if(photoRecognitionActive(run))$('finderStatus').textContent=`Preparing saved photos: ${count+skipped} of ${photos.length}…`;
  }
  if(photoRecognitionActive(run))$('finderStatus').textContent=`Ready: ${count} saved photos prepared. Take or choose a photo to search.${skipped?' '+skipped+' photos could not be prepared.':''}${persistent?'':' Photo cache unavailable; preparation may repeat next time.'}`;
 }catch(error){if(photoRecognitionActive(run))$('finderStatus').textContent=error.message+' You can select Basic comparison.'}
}
async function runPhotoSearch(src){
 if(recognitionRequests.size)stopPhotoRecognition();
 if($('finderMethod').value==='basic')return runBasicPhotoSearch(src);
 const run=++finderRun;$('finderResults').replaceChildren();$('finderStatus').textContent='Loading photo recognition…';
 try{
  await recognitionRequest('init',null,p=>{if(photoRecognitionActive(run))$('finderStatus').textContent='Downloading photo recognition… '+Math.round(p)+'%. First use needs Wi-Fi; keep this page open.'});
  if(!photoRecognitionActive(run))return;
  const query=await recognitionRequest('embed',src);if(!photoRecognitionActive(run))return;
  const candidates=await recognitionCandidates($('finderScope').value);if(!photoRecognitionActive(run))return;finderCandidates=candidates;
  const matches=[];let count=0,unreadable=0,persistent=query.persistent;
  for(let i=0;i<candidates.length;i++){
   if(!photoRecognitionActive(run))return;const candidate=candidates[i];let best=-Infinity,matchPhoto='';
   for(const photo of recordPhotos(candidate.p)){
    try{const saved=await recognitionRequest('embed',photo);if(!photoRecognitionActive(run))return;persistent=persistent&&saved.persistent;const score=recognitionSimilarity(query.vector,saved.vector);count++;if(score>best){best=score;matchPhoto=photo}}
    catch(error){if(!photoRecognitionActive(run))return;unreadable++}
   }
   if(Number.isFinite(best))matches.push({...candidate,score:best,matchPhoto,index:i});
   $('finderStatus').textContent=`Comparing saved photos: ${i+1} of ${candidates.length} items… First preparation is slower; later searches reuse it.`;
  }
  if(!photoRecognitionActive(run))return;matches.sort((a,b)=>b.score-a.score);
  $('finderStatus').textContent=`Compared ${count} photos with image recognition. ${matches.length?'Check the saved item before selecting it.':'No readable photos in this collection.'}${unreadable?' '+unreadable+' photos skipped.':''}${persistent?'':' Photo cache unavailable; preparation may repeat.'}`;
  $('finderResults').innerHTML=matches.slice(0,12).map((m,i)=>`<div class="rev8Result"><b>${i+1}. ${escapeHTML(m.v?m.p.vin:m.p.sku)} — ${escapeHTML(m.p.name)}</b><p>${m.v?'Vinted · '+escapeHTML(m.p.owner):'Shop inventory'} · Image recognition · verify the product</p><img src="${escapeHTML(m.matchPhoto)}" alt="View match" role="button" tabindex="0" data-finder-view="${m.index}"><button data-finder-select="${m.index}">Open saved item</button></div>`).join('');
 }catch(error){if(photoRecognitionActive(run))$('finderStatus').textContent=error.message+' Select Basic comparison if recognition cannot load.'}
}

$('photoFinder').addEventListener('close',()=>{finderRun++;stopPhotoRecognition()});
$('finderResults').addEventListener('click',e=>{const view=e.target.closest('[data-finder-view]'),select=e.target.closest('[data-finder-select]'),n=view?.dataset.finderView??select?.dataset.finderSelect;if(n===undefined)return;const c=finderCandidates[Number(n)];if(view){openViewer(recordPhotos(c.p),0,(c.v?c.p.vin:c.p.sku)+' — '+c.p.name);return}if(!confirm('Open this saved item? This replaces any unfinished entry in its collection. Cancel to keep working on your entry.'))return;$('photoFinder').close();if(c.v)vinEdit(c.p.id);else loadProduct(c.p.id)});

// Lock and validate current records inside the transaction; errors roll everything back.
function rev8Transaction(stores,build){if(storageMode!=='indexeddb'||!db)return Promise.reject(Error('Permanent storage required'));return new Promise((resolve,reject)=>{const tx=db.transaction([...new Set(stores)],'readwrite'),state={};let left=stores.length,result;tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx._reason||tx.error||Error('Changes cancelled'));tx.onerror=()=>{};for(const name of stores){const r=tx.objectStore(name).getAll();r.onsuccess=()=>{state[name]=r.result;if(--left)return;try{const plan=build(state);result=plan.result;for(const [store,record] of plan.writes)tx.objectStore(store).put(record)}catch(e){tx._reason=e;tx.abort()}}}})}
let removalBusy=false;
async function saveRemoval(p,qty,location){if(removalBusy)return;if(!p||!Number.isInteger(qty)||qty<1)return msg('Select an existing product and a positive whole-number quantity to remove.',true);const reason=$('removalReason').value,notes=$('removalNotes').value.trim(),unitCost=p.cost==null||p.cost===''?null:Number(p.cost),loss=reason==='Count correction'?0:unitCost===null?null:qty*unitCost;if(!confirm(`Remove ${qty} × ${p.sku} from ${location}?\nReason: ${reason}\nCost loss: ${loss===null?'Unknown — review cost':money(loss)}`))return;removalBusy=true;$('save').disabled=true;try{await rev8Transaction([PRODUCTS,STOCK,META],state=>{const current=state[PRODUCTS].find(x=>x.id===p.id),stock=state[STOCK].find(x=>x.productId===p.id&&x.location===location);if(!current||current.mergedInto||JSON.stringify(current)!==JSON.stringify(p))throw Error('Product changed; reopen the item before removing stock');if(!stock||stock.qty<qty)throw Error('Insufficient stock at '+location+'; nothing removed');const after={...stock,qty:stock.qty-qty,updatedAt:new Date().toISOString()},audit={key:'rev8:removal:'+uuid(),kind:'removal',date:new Date().toLocaleDateString('en-CA'),createdAt:new Date().toISOString(),productId:p.id,sku:p.sku,productName:p.name,location,qty,reason,notes,unitCost,loss,beforeQty:stock.qty,afterQty:after.qty};return {writes:[[STOCK,after],[META,audit]]}});await refresh();await renderAudit();resetForm();msg('Removed '+qty+' × '+p.sku+'. '+reason+' recorded with '+(loss===null?'unknown cost flagged':money(loss)+' cost loss')+'.')}catch(e){msg('Stock NOT removed: '+e.message,true)}finally{removalBusy=false;$('save').disabled=false}}
async function removalRecords(){return (await getAll(META)).filter(r=>r.key.startsWith('rev8:removal:'))}
async function renderAudit(){const audit=(await getAll(META)).filter(r=>r.key.startsWith('rev8:')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))),losses=audit.filter(r=>r.kind==='removal'),known=losses.reduce((n,r)=>n+Number(r.loss||0),0),unknown=losses.filter(r=>r.loss===null).length;$('rev8History').innerHTML=`<h3>Stock removal and merge history</h3><p>${losses.reduce((n,r)=>n+r.qty,0)} removed units · Recorded cost loss ${money(known)}${unknown?' · '+unknown+' removals need cost review':''}</p><table><tr><th>Date</th><th>Item / Action</th><th>Location / Detail</th><th>Units</th><th>Cost loss</th></tr>${audit.map(r=>r.kind==='removal'?`<tr><td>${escapeHTML(r.date)}</td><td>${escapeHTML(r.sku)} — ${escapeHTML(r.productName)}</td><td>${escapeHTML(r.location)} · ${escapeHTML(r.reason)}<br>${escapeHTML(r.notes)}</td><td>${r.qty}</td><td>${r.loss===null?'Unknown':money(r.loss)}</td></tr>`:r.kind==='merge'?`<tr><td>${escapeHTML(r.createdAt.slice(0,10))}</td><td>Merged ${escapeHTML(r.duplicateSku)} into ${escapeHTML(r.primarySku)}</td><td colspan="3">${r.undoneAt?'Undone '+escapeHTML(r.undoneAt):`<button data-undo-merge="${escapeHTML(r.key)}">Undo merge</button>`}</td></tr>`:'').join('')}</table>`}
async function exportRemovalCSV(){const rows=await removalRecords(),cols=['date','sku','productName','location','qty','reason','unitCost','loss','notes','beforeQty','afterQty'];download('C3D-stock-removals-'+stamp()+'.csv','\ufeff'+[cols,...rows.map(r=>cols.map(k=>r[k]??''))].map(r=>r.map(csv).join(',')).join('\r\n'),'text/csv')}
$('tReports').addEventListener('click',()=>renderAudit().catch(e=>msg(e.message,true)));
$('rev8History').addEventListener('click',e=>{const b=e.target.closest('[data-undo-merge]');if(b)undoMerge(b.dataset.undoMerge)});

let mergeSnapshot=null,mergeBusy=false;
async function openMerge(){await refresh();if(products.length<2)return msg('At least two saved products are needed to merge duplicates.',true);const options=products.slice().sort((a,b)=>String(a.sku).localeCompare(String(b.sku))).map(p=>`<option value="${escapeHTML(p.id)}">${escapeHTML(p.sku)} — ${escapeHTML(p.name)}</option>`).join('');$('mergePrimary').innerHTML=$('mergeDuplicate').innerHTML=options;$('mergeDuplicate').selectedIndex=1;renderMergeLocations();$('mergeDialog').showModal()}
function renderMergeLocations(){const primary=products.find(p=>p.id===$('mergePrimary').value),duplicate=products.find(p=>p.id===$('mergeDuplicate').value);$('mergeError').textContent='';if(!primary||!duplicate||primary.id===duplicate.id){$('mergeLocations').textContent='Choose two different products.';mergeSnapshot=null;return}const stock=balances.filter(b=>[primary.id,duplicate.id].includes(b.productId));mergeSnapshot=JSON.parse(JSON.stringify({primary,duplicate,stock}));const locs=[...new Set(stock.map(b=>b.location))];$('mergeLocations').innerHTML='<h3>Review each location</h3><p>Keep the larger count if both records describe the same physical units. Enter the sum only if you verified separate stock.</p><table><tr><th>Location</th><th>Primary</th><th>Duplicate</th><th>Final physical count</th></tr>'+locs.map((loc,i)=>{const a=stock.find(b=>b.productId===primary.id&&b.location===loc)?.qty||0,b=stock.find(b=>b.productId===duplicate.id&&b.location===loc)?.qty||0;return `<tr><td>${escapeHTML(loc)}</td><td>${a}</td><td>${b}</td><td><input type="number" min="0" step="1" value="${Math.max(a,b)}" data-merge-location="${i}" aria-label="Final count at ${escapeHTML(loc)}"></td></tr>`}).join('')+'</table><p><label class="inline"><input type="checkbox" id="mergeReviewed"> I verified these are the same product and reviewed every location count.</label></p>';mergeSnapshot.locations=locs}
$('mergePrimary').addEventListener('change',renderMergeLocations);$('mergeDuplicate').addEventListener('change',renderMergeLocations);
function sameRecords(a,b){const sorted=x=>JSON.stringify(x.slice().sort((a,b)=>a.id.localeCompare(b.id)));return sorted(a)===sorted(b)}
async function commitMerge(){if(mergeBusy)return;if(!mergeSnapshot||!$('mergeReviewed')?.checked){$('mergeError').textContent='Choose two products and confirm the stock review.';return}const snapshot=structuredClone(mergeSnapshot),counts=[...$('mergeLocations').querySelectorAll('[data-merge-location]')].map(x=>x.value===''?NaN:Number(x.value));if(counts.some(n=>!validQty(n))){$('mergeError').textContent='Every final count must be a nonnegative whole number.';return}if(!confirm(`Merge ${snapshot.duplicate.sku} into ${snapshot.primary.sku}?\nKeep ${counts.reduce((n,x)=>n+x,0)} units across reviewed locations. Original sales remain in history.`))return;mergeBusy=true;$('mergeSave').disabled=true;try{await rev8Transaction([PRODUCTS,STOCK,META],state=>{const a=state[PRODUCTS].find(p=>p.id===snapshot.primary.id),b=state[PRODUCTS].find(p=>p.id===snapshot.duplicate.id),stock=state[STOCK].filter(x=>[a?.id,b?.id].includes(x.productId));if(!a||!b||a.mergedInto||b.mergedInto||JSON.stringify(a)!==JSON.stringify(snapshot.primary)||JSON.stringify(b)!==JSON.stringify(snapshot.duplicate)||!sameRecords(stock,snapshot.stock))throw Error('Products or counts changed; reopen the merge review');const at=new Date().toISOString(),photos=[...new Set([...recordPhotos(a),...recordPhotos(b)])],primary={...a,photos,photo:a.photo||photos[0]||null,thumbnailIndex:Math.max(0,photos.indexOf(a.photo)),alternateSkus:[...new Set([...(a.alternateSkus||[]),...productCodes(b)])].filter(s=>s!==a.sku),alternateNames:[...new Set([...(a.alternateNames||[]),b.name,...(b.alternateNames||[])])],updatedAt:at},duplicate={...b,mergedInto:a.id,mergedAt:at,updatedAt:at};const afterStock=[];snapshot.locations.forEach((location,i)=>{for(const [p,qty] of [[a,counts[i]],[b,0]]){const old=stock.find(x=>x.productId===p.id&&x.location===location);afterStock.push({...old,id:old?.id||p.id+'|'+location,productId:p.id,location,qty,updatedAt:at})}});const audit={key:'rev8:merge:'+uuid(),kind:'merge',createdAt:at,primarySku:a.sku,duplicateSku:b.sku,beforeProducts:[a,b],afterProducts:[primary,duplicate],beforeStock:stock,afterStock};return {writes:[[PRODUCTS,primary],[PRODUCTS,duplicate],...afterStock.map(x=>[STOCK,x]),[META,audit]]}});queue=queue.map(q=>productCodes(snapshot.duplicate).includes(q.sku)?{...q,sku:snapshot.primary.sku}:q);await refresh();await renderAudit();$('mergeDialog').close();if([snapshot.primary.id,snapshot.duplicate.id].includes($('productId').value))resetForm();msg('Duplicates merged. Both SKUs and descriptions now find '+snapshot.primary.sku+'. Review history to undo if needed.')}catch(e){$('mergeError').textContent='Merge NOT saved: '+e.message}finally{mergeBusy=false;$('mergeSave').disabled=false}}
async function undoMerge(key){if(!confirm('Undo this merge? This is allowed only if the products and their stock have not changed since the merge.'))return;try{await rev8Transaction([PRODUCTS,STOCK,META],state=>{const audit=state[META].find(x=>x.key===key);if(!audit||audit.undoneAt)throw Error('Merge is missing or already undone');const ids=audit.afterProducts.map(x=>x.id),p=state[PRODUCTS].filter(x=>ids.includes(x.id)),stock=state[STOCK].filter(x=>ids.includes(x.productId));if(!sameRecords(p,audit.afterProducts)||!sameRecords(stock,audit.afterStock))throw Error('Products or stock changed after merging; undo blocked to protect later work');const before=new Map(audit.beforeStock.map(x=>[x.id,x]));return {writes:[...audit.beforeProducts.map(x=>[PRODUCTS,x]),...audit.afterStock.map(x=>[STOCK,before.get(x.id)||{id:x.id,productId:x.productId,location:x.location,qty:0}]),[META,{...audit,undoneAt:new Date().toISOString()}]]}});await refresh();await renderAudit();msg('Merge undone. Original products and prior counts restored.')}catch(e){msg('Undo NOT saved: '+e.message,true)}}
// Keep the single-file live app available through its existing home-screen URL.
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)&&(/\/index\.html$/.test(location.pathname)||location.pathname.endsWith('/'))){navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline update unavailable:',e.message))}

// Period reports, receipts, and spending use the same local backup as inventory.
const businessReportFields = {
  businessLocation:'location', businessReportTitle:'title', businessStart:'start', businessEnd:'end',
  businessDue:'due', businessStatus:'status', businessRentMonth:'rentMonth', businessPayoutDate:'payoutDate',
  businessReportNote:'note'
};
const businessMoneyFields = {
  businessGross:'gross', businessCommission:'commission', businessRent:'rent',
  businessCommunity:'community', businessElectric:'electric', businessCard:'card',
  businessRefund:'refund', businessPayout:'payout'
};
const businessExpenseFields = {
  expenseDate:'date', expenseKind:'category', expenseLocation:'location', expenseVendor:'vendor',
  expensePeriod:'period', expenseNote:'note'
};
const businessImportPrefix = 'business:';

function initBusinessReports() {
  const today = new Date().toLocaleDateString('en-CA');
  $('businessMonth').value ||= today.slice(0,7);
  $('expenseDate').value ||= today;
  for (const [id, placeholder] of [['businessLocation','Choose a store or event'],['expenseLocation','Business-wide']]) {
    const previous = $(id).value;
    fillSelect($(id), locations, placeholder);
    if (locations.includes(previous)) $(id).value = previous;
  }
  renderBusinessReports();
}

function readBusinessFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([id,key])=>[key,$(id).value.trim()]));
}

function readBusinessAmounts(fields) {
  return Object.fromEntries(Object.entries(fields).map(([id,key])=>{
    const value = $(id).value;
    return [key,value === '' ? null : Math.round(Number(value)*100)];
  }));
}

function addBusinessFiles(files, existing) {
  const allowed = new Set(['application/pdf','image/jpeg','image/png','image/webp','image/gif']);
  return Promise.all(Array.from(files, file => {
    if (!allowed.has(file.type)) throw Error('Choose a PDF, JPEG, PNG, WebP, or GIF.');
    return new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = () => resolve({name:file.name,type:file.type,data:reader.result});
      reader.onerror = () => reject(Error('Could not read '+file.name));
      reader.readAsDataURL(file);
    });
  })).then(items => [...existing,...items.filter(item=>!existing.some(old=>old.data===item.data))]);
}

function resetBusinessForm(kind) {
  $('business'+kind+'Form').reset();
  $('business'+kind+'Key').value = '';
  if (kind === 'Expense') $('expenseDate').value = new Date().toLocaleDateString('en-CA');
}

function settlementHasAmounts(report) {
  return ['commission','rent','community','electric','card','refund','payout'].some(key=>report[key]!=null);
}

async function saveBusinessReport(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"], button:not([type])');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const entry = {...readBusinessFields(businessReportFields),...readBusinessAmounts(businessMoneyFields)};
    if (!entry.title || !entry.location || entry.end<entry.start) throw Error('Enter a report name, location and a valid period.');
    if (entry.payout!=null && !entry.payoutDate) throw Error('Enter the date you received the payout.');
    if (entry.rent && !entry.rentMonth) throw Error('Enter the month the withheld rent covers.');
    if (entry.status==='Confirmed zero sales') {
      if (entry.gross) throw Error('Use zero sales only for a report with zero gross sales.');
      entry.gross = 0;
    }
    const key = $('businessReportKey').value || businessImportPrefix+'report:'+uuid();
    const previous = await get(META,key);
    const attachments = await addBusinessFiles($('businessReportFiles').files,previous?.attachments||[]);
    await rev8Transaction([META], state => {
      const reports = state[META].filter(row=>row.key.startsWith('business:report:')&&row.key!==key&&row.location===entry.location);
      if (reports.some(row=>row.start===entry.start&&row.end===entry.end&&row.title.toLowerCase()===entry.title.toLowerCase())) {
        throw Error('A report for this period is already saved. Open that report to update it.');
      }
      if (settlementHasAmounts(entry)&&reports.some(row=>settlementHasAmounts(row)&&row.start<=entry.end&&row.end>=entry.start)) {
        throw Error('This period overlaps a settlement with deductions or a payout. Edit the existing settlement to avoid counting it twice.');
      }
      return {writes:[[META,{...entry,key,kind:'report',attachments}]]};
    });
    resetBusinessForm('Report');
    await renderBusinessReports();
    msg('Report saved.');
  } catch (e) {
    msg(e.message,true);
  } finally {
    button.disabled = false;
  }
}

async function saveBusinessExpense(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"], button:not([type])');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const entry = {...readBusinessFields(businessExpenseFields),...readBusinessAmounts({expenseAmount:'amount'})};
    if (!entry.vendor||!entry.note||!(entry.amount>0)) throw Error('Enter the vendor, description, and amount paid.');
    const key = $('businessExpenseKey').value || businessImportPrefix+'expense:'+uuid();
    const previous = await get(META,key);
    const attachments = await addBusinessFiles($('expenseFiles').files,previous?.attachments||[]);
    await put(META,{...entry,key,kind:'expense',attachments});
    resetBusinessForm('Expense');
    await renderBusinessReports();
    msg('Expense saved.');
  } catch (e) {
    msg(e.message,true);
  } finally {
    button.disabled = false;
  }
}

function businessMoney(value) {
  return value==null ? '—' : money(value/100);
}

function reportCoversSale(report,sale) {
  const locationMatches = report.location===sale.location ||
    (report.location==='Wild West'&&/^Wild West [ABC]$/.test(sale.location));
  return locationMatches && sale.date<=report.end && (sale.periodStart||sale.date)>=report.start;
}

function businessBottomLine(month, reports, expenses, sales) {
  const inMonth = value=>value?.startsWith(month);
  const total = (rows, getAmount)=>rows.reduce((sum,row)=>sum+(getAmount(row)||0),0);
  const monthlySales = sales.filter(sale=>inMonth(sale.date));
  const gross = total(monthlySales,sale=>Math.round(retailGross(sale)*100));
  const unknownCosts = monthlySales.filter(sale=>retailGross(sale)>0&&sale.unitCost==null).length;
  const productCosts = total(monthlySales,sale=>Math.round((sale.unitCost||0)*(sale.qty||0)*100));
  const curatedReports = reports.filter(report=>report.status==='Complete'||report.status==='Confirmed zero sales');
  const statements = curatedReports.filter(report=>inMonth(report.end));
  const eligibleRent = curatedReports.filter(report=>inMonth(report.rentMonth||report.end));
  const withheld = total(statements,r=>(r.commission||0)+(r.community||0)+(r.electric||0)+(r.card||0)-(r.refund||0))+total(eligibleRent,r=>r.rent);
  const legacyCosts = total(monthlySales,row=>{
    const applies = field=>curatedReports.some(report=>report[field]!=null&&reportCoversSale(report,row));
    const commission = applies('commission') ? 0 : Number(row.commission||0);
    const rent = applies('rent') ? 0 : Number(row.boothRent||0);
    const card = applies('card') ? 0 : Number(row.cardSurcharge||0);
    return Math.round((commission+rent+card+Number(row.eventFee||0))*100);
  });
  const paid = expenses.filter(e=>inMonth(e.date));
  const operating = total(expenses.filter(e=>inMonth(e.period||e.date)&&!['Materials and stock','Equipment'].includes(e.category)),e=>e.amount);
  const payments = total(paid,e=>e.amount);
  const payouts = total(reports.filter(r=>inMonth(r.payoutDate)),r=>r.payout);
  const lines = [
    ['Recorded retail and wholesale sales',gross],
    ['Known cost of sold products',productCosts],
    ['Recorded statement deductions and event fees',withheld+legacyCosts],
    ['Operating expenses paid separately',operating],
    [unknownCosts?'Amount after known costs (product costs incomplete)':'Amount after recorded costs',gross-productCosts-withheld-legacyCosts-operating],
    ['Materials and stock purchases paid',total(paid.filter(e=>e.category==='Materials and stock'),e=>e.amount)],
    ['Equipment purchases paid',total(paid.filter(e=>e.category==='Equipment'),e=>e.amount)],
    ['All purchases and expenses paid',payments],
    ['Store payouts recorded as received',payouts]
  ];
  return '<h3>Monthly business summary</h3><p class="note">Materials and machines are shown as purchases. The amount after recorded costs uses product costs from sale records and operating expenses. Payouts and purchases below show recorded cash movement; cash and event receipts can also appear in sales.</p>'+
    '<table><tr><th>Measure</th><th>Amount</th></tr>'+lines.map(([label,value])=>'<tr><td>'+label+'</td><td>'+businessMoney(value)+'</td></tr>').join('')+'</table>';
}

function businessAttachments(row) {
  return (row.attachments||[]).map((item,index)=>'<button type="button" data-business-file="'+index+'" data-business-record="'+escapeHTML(row.key)+'">'+escapeHTML(item.name)+'</button>').join('');
}

async function renderBusinessReports() {
  const month = $('businessMonth').value;
  if (!month) return;
  const [records,sales,wholesale] = await Promise.all([getAll(META),getAll('retailSales'),getAll(SALES)]);
  const reports = records.filter(row=>row.key.startsWith('business:report:'));
  const expenses = records.filter(row=>row.key.startsWith('business:expense:'));
  const retail = sales.map(sale=>!sale.reportedCommission&&!Number(sale.commissionRate)&&!Number(sale.commission)
    ? {...sale,commission:saleCommission(sale.qty,sale.unitPrice,shopCommissionRate(sale.location))}
    : sale);
  const combined = [...retail,...wholesale.map(sale=>({...sale, location:'Wholesale',unitCost:sale.unitCost??null}))];
  $('businessBottomLine').innerHTML = businessBottomLine(month,reports,expenses,combined);
  const today = new Date().toLocaleDateString('en-CA');
  const shown = reports.filter(r=>r.end.slice(0,7)===month||r.due?.slice(0,7)===month||
    (r.due&&r.due<today&&!['Complete','Confirmed zero sales'].includes(r.status)));
  $('businessReports').innerHTML = shown.length ? shown.sort((a,b)=>a.end.localeCompare(b.end)).map(report=>{
    const amount = retail.filter(sale=>reportCoversSale(report,sale)).reduce((sum,sale)=>sum+Math.round(retailGross(sale)*100),0);
    const status = report.gross!=null&&report.gross!==amount?'Needs review':report.due&&report.due<today&&report.status==='Due'?'Overdue':report.status;
    const comparison = report.gross==null ? '' :
      ' · Statement '+businessMoney(report.gross)+' · Entered '+businessMoney(amount)+' · Difference '+businessMoney(report.gross-amount);
    return '<div class="item"><div class="details"><b>'+escapeHTML(report.location+' — '+report.title)+'</b><p class="note">'+
      escapeHTML(report.start+' through '+report.end+' · '+status+comparison)+'</p><div class="actions">'+
      '<button type="button" data-business-edit="'+escapeHTML(report.key)+'">Edit report</button>'+businessAttachments(report)+'</div></div></div>';
  }).join('') : '<p class="note">No reports scheduled or received for this month.</p>';
  const monthExpenses = expenses.filter(row=>row.date.startsWith(month));
  $('businessExpenses').innerHTML = monthExpenses.length ? monthExpenses.sort((a,b)=>b.date.localeCompare(a.date)).map(expense=>
    '<div class="item"><div class="details"><b>'+escapeHTML(expense.vendor+' — '+expense.note)+'</b><p class="note">'+
    escapeHTML(expense.date+' · '+expense.category+' · '+businessMoney(expense.amount))+'</p><div class="actions">'+
    '<button type="button" data-business-edit="'+escapeHTML(expense.key)+'">Edit expense</button>'+businessAttachments(expense)+'</div></div></div>'
  ).join('') : '<p class="note">No expenses recorded for this month.</p>';
}

$('businessMonth').addEventListener('change',renderBusinessReports);
$('businessReportForm').addEventListener('submit',saveBusinessReport);
$('businessExpenseForm').addEventListener('submit',saveBusinessExpense);
$('businessNewReport').addEventListener('click',()=>resetBusinessForm('Report'));
$('businessNewExpense').addEventListener('click',()=>resetBusinessForm('Expense'));
$('businessPanel').addEventListener('click',async event=>{
  const button = event.target.closest('[data-business-edit],[data-business-file]');
  if (!button) return;
  const row = await get(META,button.dataset.businessEdit||button.dataset.businessRecord);
  if (!row) return;
  if (button.dataset.businessFile!=null) {
    const file = row.attachments?.[Number(button.dataset.businessFile)];
    if (!file || !/^data:(?:application\/pdf|image\/(?:jpeg|png|webp|gif));base64,/.test(file.data)) return;
    const anchor = document.createElement('a');
    anchor.href = file.data;
    anchor.download = file.name;
    anchor.click();
    return;
  }
  const report = row.kind==='report';
  const kind = report?'Report':'Expense';
  resetBusinessForm(kind);
  $('business'+kind+'Key').value = row.key;
  for (const [id,key] of Object.entries(report?businessReportFields:businessExpenseFields)) $(id).value = row[key]??'';
  for (const [id,key] of Object.entries(report?businessMoneyFields:{expenseAmount:'amount'})) {
    $(id).value = row[key]==null?'':(row[key]/100).toFixed(2);
  }
  $('business'+kind+'Form').scrollIntoView({block:'start'});
});

