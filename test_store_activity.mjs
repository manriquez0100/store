import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const requests=[],searches=[],storage=new Map(),listeners={},intervals=[];let observer,fail=true;
const source=readFileSync(new URL('./src/services/storeActivity.ts',import.meta.url),'utf8');
const exports={};
const location={pathname:'/',hash:'',search:'?buscar=Historia'};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  exports,require:path=>path==='./layoutExperiment'?{layoutVariant:()=> 'dense'}:path==='./developerAnalytics'?{analyticsScope:()=> 'customer',developerAnalyticsChanged:'scope-changed'}:path==='./catalogAnalytics'?{postCatalogAnalytics:async(path,data)=>{requests.push({path,data:structuredClone(data)});return !fail;},trackCatalogEvent:event=>searches.push(event)}:{observeDeepSearchRequests:listener=>{observer=listener;}},
  location,URL,URLSearchParams,Date,crypto:webcrypto,innerWidth:390,innerHeight:800,scrollY:0,
  document:{referrer:'https://www.facebook.com/secret?phone=PRIVATE',documentElement:{scrollHeight:2000},addEventListener:(name,listener)=>{listeners[name]=listener;}},addEventListener:()=>{},
  sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},setInterval:fn=>intervals.push(fn),
});
exports.startStoreActivity();exports.startStoreActivity();assert.equal(intervals.length,1);
assert.equal(exports.trackStorePage(),true);assert.equal(exports.trackStorePage(),false,'StrictMode does not double record the same page');
exports.trackStoreAction('cart_add',{bookId:'book',bookTitle:'Libro'});
await exports.flushStoreActivity();assert.equal(requests.length,1);const batch=requests[0].data;
assert.equal(batch.events.length,2);assert.equal(batch.events[0].page,'search');assert.equal(batch.device,'mobile');assert.equal(batch.referral,'facebook');
assert.ok(!JSON.stringify(batch).includes('PRIVATE'));assert.ok(!JSON.stringify(batch).includes('secret'));assert.ok(!JSON.stringify(batch).includes('Historia'),'page view never records a query URL');
fail=false;await exports.flushStoreActivity();assert.equal(requests[1].data.batchId,batch.batchId,'retry reuses batch ID');
await exports.flushStoreActivity();assert.equal(requests.length,2,'empty intervals do not write');
observer({query:'Diccionario infernal',outcome:'rejected',reason:'quota'});observer({query:'Mago de Oz',outcome:'accepted'});
assert.equal(searches[0].origin,'deep');assert.equal(searches[0].outcome,'rejected');
await exports.flushStoreActivity();const events=requests.at(-1).data.events;assert.equal(events[0].action,'deep_search_blocked');assert.equal(events[1].action,'deep_search_requested');
for(let i=0;i<20;i++)exports.trackStoreAction('ui_click',{control:'cart_add'});
await new Promise(resolve=>setImmediate(resolve));assert.equal(requests.at(-1).data.events.length,20,'frequent events use one batch');
assert.ok(requests.every(row=>row.path==='/catalog/activity'));console.log('Store activity batching, deduplication, privacy and deep search tests passed');
