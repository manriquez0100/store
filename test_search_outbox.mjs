import assert from 'node:assert/strict';
import ts from 'typescript';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';

let now=10000,down=true,backup=true,total=0;
const store=new Map(),attempts=[];
const localStorage={get length(){return store.size;},key:i=>[...store.keys()][i],getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const source=readFileSync('src/services/searchOutbox.ts','utf8');
function load(){
  const exports={};
  const api={
    async getCatalogPage(){return {backup,total};},
    async queueWorldSearch(query,id){
      attempts.push({query,id});
      if(query==='Personal')throw Object.assign(new Error('Límite diario'),{status:429,retryable:false});
      if(down)throw Object.assign(new Error('Temporal'),{status:503,retryable:true});
      return {requestId:id,token:'private'};
    },
    readSavedWorldSearch:q=>({query:q}),searchTrackingLink:()=>'/mi-busqueda/'
  };
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    {exports,Date:{now:()=>now},crypto:webcrypto,localStorage,URLSearchParams,window:new EventTarget(),Event,require:()=>api});
  return exports;
}
let api=load();
await assert.rejects(api.submitQuote('Edición uno'),/Guardamos/);
assert.equal(api.localQuotes().length,1);
api=load();
await api.recoverNext();assert.equal(attempts.length,1);
now+=60000;await api.recoverNext();
assert.equal(attempts.length,2);
now+=60000;await api.recoverNext();assert.equal(attempts.length,2);
down=false;now+=60000;await api.recoverNext();
assert.equal(attempts.length,3);
assert.equal(new Set(attempts.map(x=>x.id)).size,1);
assert.equal(api.localLink(api.localQuotes()[0]),'/mi-busqueda/');
assert.ok(!JSON.stringify([...store]).includes('private'));
api.discardLocal(api.localQuotes()[0]);
await assert.rejects(api.submitQuote('Personal'),/Límite diario/);
assert.equal(api.localQuotes().length,0);
api.holdCatalog('Otro libro');api.holdCatalog('Otro libro');
assert.equal(api.localQuotes().length,1);
now+=60000;await api.recoverNext();
assert.equal(attempts.length,4);
backup=false;total=1;now+=60000;await api.recoverNext();
assert.equal(attempts.length,4);
assert.equal(api.localQuotes()[0].ready,'catalog');
api.holdCatalog('Sin resultados');total=0;now+=60000;await api.recoverNext();
assert.equal(attempts.length,5);
assert.equal(api.localQuotes()[1].ready,'world');
console.log('Cola local: reinicio, mismo intento, cuota personal, catálogo de respaldo y recuperación verificados.');
