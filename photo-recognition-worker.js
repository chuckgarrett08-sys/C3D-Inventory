// Photos are decoded and compared here, on the user's device. No upload API.
const MODEL='Xenova/clip-vit-base-patch32';
const REVISION='6b7c523703ae26e39be4b03774966f8571c7f523';
const RUNTIME='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const CACHE_VERSION='clip-q8-3.8.1-'+REVISION;
let runtimePromise,modelPromise,dbPromise,persistent=true;
const memory=new Map();
function cacheDatabase(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('C3DPhotoRecognitionCacheV1',1);r.onupgradeneeded=()=>r.result.createObjectStore('vectors');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Photo cache blocked'));});
 return dbPromise;
}
async function cacheRead(key){if(memory.has(key))return memory.get(key);if(!persistent)return null;try{const db=await cacheDatabase();return await new Promise((resolve,reject)=>{const r=db.transaction('vectors').objectStore('vectors').get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}catch{persistent=false;return null}}
async function cacheWrite(key,vector){
 if(memory.size>=64)memory.delete(memory.keys().next().value);memory.set(key,vector);
 if(!persistent)return;try{const db=await cacheDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction('vectors','readwrite');tx.objectStore('vectors').put(vector,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>{};})}catch{persistent=false}
}
async function loadModel(id){
 if(!runtimePromise)runtimePromise=import(RUNTIME);
 const lib=await runtimePromise;
 lib.env.allowLocalModels=false;lib.env.useBrowserCache=true;
 lib.env.backends.onnx.wasm.numThreads=1;
 if(!modelPromise)modelPromise=lib.pipeline('image-feature-extraction',MODEL,{
  revision:REVISION,dtype:'q8',device:'wasm',progress_callback:p=>{
   if(p.status==='progress')self.postMessage({id,type:'progress',progress:Number(p.progress)||0});
  }
 }).catch(error=>{modelPromise=null;throw error});
 return {lib,model:await modelPromise};
}
function validVector(v){return Array.isArray(v)&&v.length===512&&v.every(Number.isFinite)&&Math.abs(Math.hypot(...v)-1)<.02}
async function embed(src,id){
 if(typeof src!=='string'||!/^data:image\/[\w.+-]+;base64,/.test(src))throw Error('Invalid photo');
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src));
 const key=CACHE_VERSION+':'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 const cached=await cacheRead(key);if(validVector(cached))return {vector:cached,cached:true,persistent};
 const {lib,model}=await loadModel(id),comma=src.indexOf(','),bytes=Uint8Array.from(atob(src.slice(comma+1)),c=>c.charCodeAt(0));
 const image=await lib.RawImage.fromBlob(new Blob([bytes],{type:src.slice(5,src.indexOf(';'))}));
 const output=await model(image),vector=Array.from(output.data),norm=Math.hypot(...vector);
 output.dispose?.();if(!norm||vector.length!==512)throw Error('Invalid recognition output');
 for(let i=0;i<vector.length;i++)vector[i]/=norm;
 if(!validVector(vector))throw Error('Invalid recognition vector');
 await cacheWrite(key,vector);return {vector,cached:false,persistent};
}
// Serialize inference so a second click cannot allocate a second model session.
let requests=Promise.resolve();
self.onmessage=({data})=>{requests=requests.then(async()=>{const {id,action,src}=data;try{
 if(action==='init'){await loadModel(id);self.postMessage({id,type:'result',ready:true,persistent});}
 else if(action==='embed')self.postMessage({id,type:'result',...await embed(src,id)});
 else throw Error('Unknown action');
 }catch{self.postMessage({id,type:'error',message:action==='embed'?'This photo could not be compared.':'Photo recognition could not load. Check Wi-Fi, then retry.'});}})};
