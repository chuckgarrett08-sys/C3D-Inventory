const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer((q,r)=>{try{const file=path.join(root,new URL(q.url,'http://localhost').pathname==='/'?'index.html':new URL(q.url,'http://localhost').pathname);r.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':'text/html');r.end(fs.readFileSync(file))}catch{r.statusCode=404;r.end()}});
 await new Promise(r=>server.listen(8791,r));const launch={headless:true};if(process.env.C3D_CHROMIUM_HELPER){const helper=require(process.env.C3D_CHROMIUM_HELPER).default;launch.executablePath=await helper.executablePath();launch.args=helper.args}else if(process.env.CHROMIUM_EXECUTABLE_PATH)launch.executablePath=process.env.CHROMIUM_EXECUTABLE_PATH;
 const browser=await chromium.launch(launch);
 try{
  const context=await browser.newContext(),page=await context.newPage();let accept=true;const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>accept?d.accept():d.dismiss());
  const ready=async p=>p.waitForFunction(()=>document.getElementById('notice').textContent.includes('products loaded'));
  await page.goto('http://localhost:8791');await ready(page);
  assert.equal(await page.evaluate(()=>productDraftChanged()),false,'clean startup has no unsaved form');
  const seed=await page.evaluate(async()=>{await put(PRODUCTS,{id:'q',sku:'MAG-001',name:'Queue test',category:'MAG',photos:[]});await put(STOCK,{id:'q|Home / Available',productId:'q',location:'Home / Available',qty:4});await refresh();document.getElementById('labelFormat').value='price';queueAdd('MAG-001',3,tagDestinations[0].name);queueAdd('MAG-001',2,tagDestinations[1].name);tab('labels');return {queue:structuredClone(queue),stock:await getAll(STOCK)}});
  await page.locator('[data-q="0"]').fill('7');seed.queue[0].qty=7;
  assert.equal(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented}),true,'queued labels request a refresh warning');
  await page.reload();await ready(page);assert.deepEqual(await page.evaluate(()=>queue),seed.queue,'copies, destinations and row order survive refresh');assert.equal(await page.evaluate(()=>document.getElementById('labelFormat').value),'price');assert.deepEqual(await page.evaluate(()=>getAll(STOCK)),seed.stock,'restore never changes stock');
  await page.evaluate(()=>{window.print=()=>{};document.getElementById('labelFormat').value='barcode';printLabels()});assert.deepEqual(await page.evaluate(()=>queue),seed.queue,'printing retains queued labels');
  accept=false;await page.evaluate(()=>clearQueue());assert.deepEqual(await page.evaluate(()=>queue),seed.queue,'cancelled clear keeps all labels');accept=true;
  await page.close();const reopened=await context.newPage();reopened.on('dialog',d=>d.accept());await reopened.goto('http://localhost:8791');await ready(reopened);assert.deepEqual(await reopened.evaluate(()=>queue),seed.queue,'queue survives closing and reopening');
  await reopened.evaluate(()=>clearQueue());await reopened.reload();await ready(reopened);assert.equal(await reopened.evaluate(()=>queue.length),0,'confirmed clear remains cleared');
  await reopened.locator('#name').fill('Unsaved item');assert.equal(await reopened.evaluate(()=>productDraftChanged()),true);await reopened.evaluate(()=>resetForm());assert.equal(await reopened.evaluate(()=>productDraftChanged()),false,'cancel resets draft warning');
  await reopened.evaluate(()=>loadProduct('q'));assert.equal(await reopened.evaluate(()=>productDraftChanged()),false,'opening a saved item is not an unsaved edit');
  await reopened.evaluate(()=>{photoGallery.push('data:image/png;base64,test')});assert.equal(await reopened.evaluate(()=>productDraftChanged()),true,'unsaved photo changes trigger warning');await reopened.evaluate(()=>resetForm());
  const key=await reopened.evaluate(()=>PRINT_QUEUE_KEY);await reopened.evaluate(key=>localStorage.setItem(key,'corrupt'),key);await reopened.reload();await ready(reopened);assert.equal(await reopened.evaluate(key=>localStorage.getItem(key),key),'corrupt','unreadable saved queue is not overwritten');assert.match(await reopened.locator('#queuePersistenceStatus').textContent(),/could not be read/);
  const isolated=await context.newPage();await isolated.goto('http://localhost:8791/C3D_Rev8_Isolated_TEST.html');await ready(isolated);assert.equal(await isolated.evaluate(()=>queue.length),0,'isolated test queue is separate');
  assert.deepEqual(errors,[]);console.log('Queue protection: refresh, reopen, mixed destinations, quantity typing, print, clear/cancel, stock preservation, unsaved drafts/photos, corrupt cache and isolated database passed.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
