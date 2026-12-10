import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';

const source=readFileSync(new URL('./src/services/cardDownload.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function service(hostname, picker, fetch=async()=>{throw new Error('offline');}){
  const exports={},downloads=[];
  vm.runInNewContext(code,{exports,location:{hostname},window:{showDirectoryPicker:picker},fetch,
    crypto:webcrypto,AbortSignal,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},
    document:{createElement:()=>({click(){downloads.push(this.download);}})},setTimeout:fn=>fn()});
  return {...exports,downloads};
}
const blob=new Blob(['image'],{type:'image/png'});
const writes=[],directories=[];
let picks=0;
const folder={name:'tarjetas',queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',
  getFileHandle:async filename=>({createWritable:async()=>({write:async data=>writes.push({filename,data}),close:async()=>{}})})};
const store={name:'store',getDirectoryHandle:async(name,options)=>{directories.push(name);assert.equal(options.create,true);return folder;}};
const downloads={name:'Downloads',getDirectoryHandle:async(name,options)=>{directories.push(name);assert.equal(options.create,true);return store;}};
const remote=service('shop.example',async options=>{picks++;assert.equal(options.startIn,'downloads');return downloads;});
let destination=await remote.prepareCardDestination();
await remote.saveBookCard(blob,'Cálígula: / prueba',destination);
assert.deepEqual(directories,['store','tarjetas']);
assert.equal(writes.length,1);
assert.match(writes[0].filename,/^tarjeta-caligula-prueba-.*\.png$/);
destination=await remote.prepareCardDestination();
await remote.saveBookCard(blob,'Otro libro',destination);
assert.equal(picks,1,'remembered directory skips the next picker');
assert.equal(remote.downloads.length,0,'folder save does not also download a duplicate');
await remote.prepareCardDestination(true);
assert.equal(picks,2,'operator can choose another directory');

let request;
const local=service('localhost',()=>{throw new Error('no picker on local store');},async(url,options)=>{
  request={url,options};return {ok:true,json:async()=>({saved:true,path:'Downloads/store/tarjetas/libro.png'})};
});
assert.equal(local.canChooseCardFolder(),false);
assert.match(await local.saveBookCard(blob,'Un libro',await local.prepareCardDestination()),/store\/tarjetas/);
assert.equal(request.options.body,blob);
assert.equal(request.options.headers['Content-Type'],'image/png');
assert.equal(request.options.method,'POST');
assert.ok(request.url.startsWith('http://localhost:8000/catalog/cards?title='));
assert.equal(local.downloads.length,0);
const offline=service('127.0.0.1');
assert.match(await offline.saveBookCard(blob,'Libro',await offline.prepareCardDestination()),/ubicación habitual/);
assert.equal(offline.downloads.length,1);
const unsupported=service('shop.example');
assert.equal(unsupported.canChooseCardFolder(),false);
await unsupported.saveBookCard(blob,'Libro',await unsupported.prepareCardDestination());
assert.equal(unsupported.downloads.length,1);
const cancelled=service('shop.example',async()=>{throw Object.assign(new Error('cancelled'),{name:'AbortError'});});
await assert.rejects(cancelled.prepareCardDestination(),error=>error.name==='AbortError');
assert.equal(cancelled.downloads.length,0);
const lostActivation=service('shop.example',async()=>{throw Object.assign(new Error('activation expired'),{name:'SecurityError'});});
const fallback=await lostActivation.prepareCardDestination();
assert.equal(fallback.kind,'browser');
await lostActivation.saveBookCard(blob,'Libro',fallback);
assert.equal(lostActivation.downloads.length,1);
const revoked=service('shop.example');
await revoked.saveBookCard(blob,'Libro',{kind:'folder',directory:{getFileHandle:async()=>{throw Object.assign(new Error('revoked'),{name:'NotAllowedError'});}}});
assert.equal(revoked.downloads.length,1,'a valid generated image still downloads when folder permission is revoked');
console.log('Book cards passed: remembered folders, Downloads/store/tarjetas, local API, no duplicate downloads, cancellation and browser fallback.');
