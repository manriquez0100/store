import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { webcrypto } from 'node:crypto';

const storage = new Map();
const calls = [];
let row = null;
let count = 0;
const source = readFileSync(new URL('./src/services/deepSearch.ts', import.meta.url), 'utf8').replaceAll('import.meta.env.VITE_FIREBASE_PROJECT_ID', "'fixture-project'");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exports = {};
const api={
  async queueWorldSearch(query){
    if(row?.query!==query)row={requestId:webcrypto.randomUUID(),token:'a'.repeat(64),query,status:'pendiente'};
    return row;
  },
  async subscribeWorldSearch(access,phone,consent){calls.push({access,phone,consent});},
  async worldSearchStatus(access){assert.equal(access.token,row.token);return row;},
  async cancelWorldSearch(access){assert.equal(access.requestId,row.requestId);row.status='cancelado';}
};
vm.runInNewContext(code,{exports,require:path=>{assert.equal(path,'./worldSearch');return api;},
  AbortSignal,URLSearchParams,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  fetch:async(url)=>{
    if(url==='/firebase-config.json')return {ok:true,json:async()=>({projectId:'fixture-project',apiKey:'key'})};
    assert.ok(url.includes('accounts:signUp'),'No direct queue calls to Firestore');
    count++;return {ok:true,json:async()=>({idToken:'token',refreshToken:'refresh',localId:'owner',expiresIn:3600})};
  }});
await exports.identity();await exports.identity();
assert.equal(count,1);
const notices=[];exports.observeDeepSearchRequests(notice=>notices.push(notice));
assert.equal(exports.normalizeWhatsApp('477 123 4567'), '+524771234567');
assert.equal(exports.normalizeWhatsApp('+34 612 345 678'), '+34612345678');
assert.throws(() => exports.normalizeWhatsApp('123'), /10/);
await assert.rejects(exports.createDeepRequest('ab', '', false), /3/);
await assert.rejects(exports.createDeepRequest('El principito', '4771234567', false), /Autoriza/);
const created = await exports.createDeepRequest(' El   principito ', '4771234567', true);
assert.equal(created.status, 'pendiente');
assert.equal(notices.at(-1).outcome,'accepted');assert.equal(notices.at(-1).query,'El principito');assert.ok(!JSON.stringify(notices).includes('4771234567'));

assert.equal(created.query, 'El principito');
assert.equal(created.whatsappConsent, true);
assert.equal(created.whatsapp, '+524771234567');
assert.equal(calls.length,1);
assert.equal(calls[0].phone,'+524771234567');
assert.equal((await exports.getDeepRequest()).requestId,created.requestId);
assert.equal((await exports.createDeepRequest('El principito','',false)).requestId,created.requestId);
await exports.cancelDeepRequest();
assert.equal((await exports.getDeepRequest()).cancelRequested,true);
assert.equal(exports.deepSearchQuota({quotaAt:new Date().toISOString(),requestCount:50}).remaining,0);
assert.equal(exports.deepSearchQuota({quotaAt:new Date().toISOString(),requestCount:49}).remaining,1);
console.log('Legacy panel uses the shared world search service and private access.');
