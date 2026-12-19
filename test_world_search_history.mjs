import assert from 'node:assert/strict';

const values=new Map();
globalThis.localStorage={
  get length(){return values.size;},
  key(index){return [...values.keys()][index]??null;},
  getItem(key){return values.get(key)??null;},
  setItem(key,value){values.set(key,String(value));},
};

const {readSavedWorldSearches,saveWorldSearchAccess}=await import('./src/services/worldSearchHistory.ts');
const first={requestId:'00000000-0000-4000-8000-000000000001',token:'a'.repeat(64),query:'Libro raro'};
const second={requestId:'00000000-0000-4000-8000-000000000002',token:'b'.repeat(64),query:'Otra edición'};
saveWorldSearchAccess(first);
saveWorldSearchAccess(second);
assert.deepEqual(new Set(readSavedWorldSearches().map(row=>row.requestId)),new Set([first.requestId,second.requestId]));
saveWorldSearchAccess({...first,query:'Libro raro corregido'});
assert.equal(readSavedWorldSearches().length,2,'saving the same request does not duplicate it');
assert.equal(readSavedWorldSearches().find(row=>row.requestId===first.requestId)?.query,'Libro raro corregido');

const legacy={requestId:'00000000-0000-4000-8000-000000000003',token:'c'.repeat(64),query:'Búsqueda anterior'};
localStorage.setItem('world-search-access:busqueda anterior',JSON.stringify(legacy));
assert.equal(readSavedWorldSearches().length,3,'existing saved searches are recovered');
localStorage.setItem('world-search-access:broken',JSON.stringify({requestId:'bad',token:'bad',query:'No'}));
assert.equal(readSavedWorldSearches().length,3,'invalid private links are ignored');
console.log('World search history checks passed: multiple requests, deduplication and legacy recovery.');
