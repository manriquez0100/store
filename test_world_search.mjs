import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';import ts from 'typescript';import {webcrypto} from 'node:crypto';
const history=await import('./src/services/worldSearchHistory.ts');
const storage=new Map(),calls=[],events=[],actions=[],exports={};
const location={origin:'https://shop.example.test',hash:''};let reject=false;
const source=readFileSync('src/services/worldSearch.ts','utf8').replaceAll('import.meta.env.DEV','true').replaceAll('import.meta.env.VITE_FIREBASE_PROJECT_ID',"'fixture'");
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,crypto:webcrypto,Date,AbortSignal,location,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},document:{visibilityState:'visible'},require:path=>path==='./worldSearchHistory'?history:path==='./deepSearch'?{identity:async()=>({idToken:'fixture-token'})}:path==='./catalogAnalytics'?{trackCatalogEvent:event=>events.push(event)}:{trackStoreAction:(action,body)=>actions.push({action,body})},fetch:async(url,options)=>{
 const body=JSON.parse(options.body);calls.push({url,body,headers:options.headers});
 if(url.endsWith('/requests'))return {ok:!reject,json:async()=>reject?{detail:'Cuota agotada'}:{requestId:body.attemptId,query:body.query,token:'a'.repeat(64),status:'pendiente',resultIds:[]}};
 return {ok:true,json:async()=>({requestId:body.requestId,query:'Libro raro',status:'terminado',resultIds:[]})};
}});
const [a,b]=await Promise.all([exports.queueWorldSearch(' Libro   raro '),exports.queueWorldSearch('Libro raro')]);
assert.equal(calls.length,1);assert.equal(a.requestId,b.requestId);assert.deepEqual(Object.keys(calls[0].body).sort(),['attemptId','query']);
await exports.queueWorldSearch('Libro raro');assert.equal(calls[1].body.attemptId,calls[0].body.attemptId,'a reload retry preserves its attempt');
assert.equal(exports.readSavedWorldSearch('Libro raro').requestId,a.requestId,'refreshing the submitted search recovers its private access');
const link=new URL(exports.searchTrackingLink(a));assert.equal(link.pathname,'/mi-busqueda/');assert.equal(link.search,'');assert.ok(link.hash.includes('token='));location.hash=link.hash;assert.equal(exports.readSearchAccess().token,a.token);
await exports.worldSearchStatus(a);assert.equal(calls.at(-1).headers.Authorization,undefined,'another device needs only its private link');
await exports.subscribeWorldSearch(a,'4770000000',true);assert.equal(calls.at(-1).body.consent,true);assert.equal(calls.at(-1).body.phone,'4770000000');assert.ok(!JSON.stringify(events).includes('4770000000'));assert.ok(!JSON.stringify(actions).includes('4770000000'));assert.ok(!JSON.stringify(events).includes(a.token));
reject=true;await assert.rejects(exports.queueWorldSearch('Otro libro'),/Cuota agotada/);assert.equal(actions.at(-1).action,'deep_search_blocked');
console.log('World search: idempotent retries, portable private link, optional consent, no contact/token analytics and quota errors passed.');
