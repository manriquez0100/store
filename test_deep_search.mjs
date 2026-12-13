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
vm.runInNewContext(code, { exports, AbortSignal, URLSearchParams, crypto: webcrypto, localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, fetch: async (url, options = {}) => {
  calls.push({ url, options });
  if (url === '/firebase-config.json') return { ok: true, json: async () => ({ projectId: 'fixture-project', apiKey: 'public-web-key' }) };
  if (url.includes('accounts:signUp')) { count++; return { ok: true, json: async () => ({ idToken: 'token', refreshToken: 'refresh', localId: 'owner', expiresIn: 3600 }) }; }
  if (url.endsWith(':commit')) {
    const write = JSON.parse(options.body).writes[0];
    if (write.updateMask) row = { ...row, ...write.update.fields };
    else row = { ...write.update.fields, quotaAt: { timestampValue: new Date().toISOString() } };
    return { ok: true, json: async () => ({}) };
  }
  assert.ok(url.endsWith('/solicitudes_busqueda/owner'), 'only the owner document is fetched');
  assert.equal(options.headers.Authorization, 'Bearer token');
  return { ok: !!row, status: row ? 200 : 404, json: async () => ({ fields: row }) };
} });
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
const commits = calls.filter(c => c.url.endsWith(':commit'));
const write = JSON.parse(commits[0].options.body).writes[0];
assert.equal(write.currentDocument.exists, false);
assert.deepEqual(write.updateTransforms.map(f => f.fieldPath), ['createdAt', 'updatedAt', 'quotaAt']);
await exports.createDeepRequest('El principito', '', false);
assert.equal(calls.filter(c => c.url.endsWith(':commit')).length, 1, 'active request is reused, never overwritten');
await assert.rejects(exports.createDeepRequest('Otro libro','',false),/Ya tienes una búsqueda/);
await exports.cancelDeepRequest();
assert.equal((await exports.getDeepRequest()).cancelRequested, true);
assert.equal(count, 1, 'anonymous identity is reused');
assert.ok(storage.has(exports.requestKey), 'request can be recovered after returning');
row.status={stringValue:'terminado'};
row.requestCount={integerValue:'50'};
row.quotaAt={timestampValue:new Date().toISOString()};
const before=calls.filter(c=>c.url.endsWith(':commit')).length;
await assert.rejects(exports.createDeepRequest('Otro libro','',false),/Agotaste tus 50 búsquedas/);
assert.equal(calls.filter(c=>c.url.endsWith(':commit')).length,before,'quota failure is explained before any write');
row.requestCount={integerValue:'49'};
row.createdAt={timestampValue:new Date(Date.now()-120000).toISOString()};
assert.equal(exports.deepSearchQuota(await exports.getDeepRequest()).remaining,1);
await exports.createDeepRequest('Otro libro','',false);
assert.equal((await exports.getDeepRequest()).requestCount,50);
row.status={stringValue:'terminado'};
row.quotaAt={timestampValue:new Date(Date.now()-86400001).toISOString()};
assert.equal(exports.deepSearchQuota(await exports.getDeepRequest()).remaining,50);
row.createdAt={timestampValue:new Date().toISOString()};
await assert.rejects(exports.createDeepRequest('Un nuevo libro','',false),/Espera .* segundos/);
console.log('Deep search checks passed: persistent identity, owner-only reads, consent, validation, deduplication and cancellation.');
