import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const storage=new Map(),calls=[],listeners=new Set(),timers=new Map();
let now=1_800_000_000_000,serial=0,intersect,limited=false,finish=false;
const document={
  visibilityState:'visible',
  addEventListener:(_,cb)=>listeners.add(cb),
  removeEventListener:(_,cb)=>listeners.delete(cb),
};
function visibility(value){
  document.visibilityState=value;
  for(const cb of listeners)cb();
}
async function advance(ms){
  const end=now+ms;
  while(true){
    const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
    if(!next||next[1].at>end)break;
    assert.ok(calls.length<500,'unexpected polling loop');
    timers.delete(next[0]);now=next[1].at;
    await next[1].cb();
  }
  now=end;
}
const context={
  Date:{now:()=>now,parse:Date.parse},AbortSignal,document,
  localStorage:{get length(){return storage.size;},key:i=>[...storage.keys()][i],
    getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
  IntersectionObserver:class{constructor(cb){intersect=v=>cb([{isIntersecting:v}]);}observe(){}disconnect(){}},
  setTimeout(cb,delay){timers.set(++serial,{cb,at:now+delay});return serial;},
  clearTimeout:id=>timers.delete(id),
  async fetch(url,opts){
    assert.equal(url,'/search-api/search/status');
    const {requestId,token}=JSON.parse(opts.body);
    assert.equal(token,'a'.repeat(64));
    calls.push(requestId);
    const saved=history.readSavedWorldSearches().find(r=>r.requestId===requestId);
    const {query,status}=saved;
    return {ok:!limited,status:limited?429:200,json:async()=>({requestId,query,status:finish?'terminado':status,
      resultIds:['book'],progress:finish?100:45,updatedAt:new Date(now).toISOString()})};
  }
};
function load(name){
  const source=readFileSync('src/services/'+name+'.ts','utf8').replaceAll('import.meta.env.DEV','true').replaceAll('import.meta.env.VITE_FIREBASE_PROJECT_ID',"'fixture'");
  const exports={};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    {...context,exports,require:path=>path==='./worldSearchHistory'?history:{}});
  return exports;
}
const history=load('worldSearchHistory');
const api=load('worldSearch');
function item(i,status){
  return {requestId:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),query:'Libro '+i,
    token:'a'.repeat(64),status,resultIds:['book'],progress:40,addedAt:now-i};
}
const rows=Array.from({length:100},(_,i)=>item(i,i<80?'terminado':i<90?'revision':i===91?'pendiente':'en_proceso'));
const seed=data=>storage.set('world-search-list:v1',JSON.stringify(data));
seed(rows);
const callbacks={onRow(){},onError(err){throw err;}};
const list=api.watchSearches({...callbacks,section:{}});
await advance(600000);assert.equal(calls.length,0);
intersect(true);await advance(0);
assert.equal(calls.length,10);
assert.deepEqual(new Set(calls),new Set(rows.slice(90).map(x=>x.requestId)));
await advance(299999);assert.equal(calls.length,10);
await advance(1);assert.equal(calls.length,20);
console.log('100 guardadas, lista visible de 0 a 5 minutos inclusive: 20 consultas frente a 200 anteriores. 0 a las 90 cerradas.');
intersect(false);await advance(300000);assert.equal(calls.length,20);
list.stop();
const fresh=load('worldSearch');
assert.equal(history.readSavedWorldSearches().length,100);
const restored=fresh.cachedStatus(rows[90]);
assert.equal(restored.updatedAt,new Date(restored.lastCheckedAt).toISOString());
assert.equal(restored.resultIds[0],'book');
assert.equal(fresh.cachedStatus({...rows[90],token:'b'.repeat(64)}),undefined);
const watch=current=>fresh.watchSearches({...callbacks,current});
for(const status of ['terminado','revision','cancelado','error']){
  const closed=item(0,status);history.saveWorldSearchAccess(closed);
  const w=watch(closed);await advance(600000);w.stop();
}
assert.equal(calls.length,20);
await Promise.all([fresh.worldSearchStatus(rows[0]),fresh.worldSearchStatus(rows[0])]);
assert.equal(calls.length,21);
calls.length=0;
const current=watch(rows[90]),queued=watch(rows[91]);
await advance(0);assert.equal(calls.length,2);
await advance(59999);assert.equal(calls.length,2);
await advance(1);assert.equal(calls.length,3);
await advance(60000);assert.equal(calls.length,5);
visibility('hidden');assert.equal(timers.size,0);
await advance(65000);visibility('visible');await advance(0);assert.equal(calls.length,6);
finish=true;await advance(120000);assert.equal(calls.length,8);assert.equal(timers.size,0);
current.stop();queued.stop();finish=false;
seed(Array.from({length:25},(_,i)=>item(i,'iniciando')));
calls.length=0;
const many=load('worldSearch').watchSearches({...callbacks,section:{}});
intersect(true);await advance(0);assert.equal(calls.length,10);
await advance(300000);assert.equal(new Set(calls).size,20);
await advance(300000);assert.equal(new Set(calls).size,25);many.stop();
seed([item(0,'iniciando')]);limited=true;calls.length=0;
const retry=load('worldSearch').watchSearches({current:item(0,'iniciando'),onRow(){},onError(){}});
await advance(0);assert.equal(calls.length,1);
await advance(119999);assert.equal(calls.length,1);
await advance(1);assert.equal(calls.length,2);
await advance(239999);assert.equal(calls.length,2);
limited=false;await advance(1);assert.equal(calls.length,3);
retry.stop();assert.equal(timers.size,0);
console.log('TTL, visibilidad, lotes, recuperación, deduplicación y espera progresiva verificados.');

seed(rows);calls.length=0;
const mixed=load('worldSearch');
const detail=mixed.watchSearches({...callbacks,current:rows[90]});
const sidebar=mixed.watchSearches({...callbacks,exclude:rows[90].requestId,section:{}});
intersect(true);await advance(0);
assert.equal(calls.length,10);
assert.equal(new Set(calls).size,10);
await advance(299999);
assert.equal(calls.length,14);
assert.equal(calls.filter(id=>id===rows[90].requestId).length,5);
await advance(1);
assert.equal(calls.length,24);
assert.ok(calls.every(id=>rows.slice(90).some(row=>row.requestId===id)));
detail.stop();sidebar.stop();
assert.equal(timers.size,0);
assert.equal(history.readSavedWorldSearches().length,100);
console.log('Ficha en proceso con historial visible: 24 consultas en cinco minutos, sin repetir la ficha en los lotes.');
