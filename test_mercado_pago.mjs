import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('./src/services/mercadoPago.ts',import.meta.url),'utf8').replaceAll('import.meta.env.VITE_FIREBASE_PROJECT_ID',"'fixture'");
const exports={};const saved=new Map();let request=null;let commits=0;let orderReads=0;
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,AbortSignal,crypto:webcrypto,localStorage:{setItem:(k,v)=>saved.set(k,v)},require:name=>{
  assert.equal(name,'./deepSearch');return {identity:async()=>({localId:'owner',idToken:'token'}),normalizeWhatsApp:v=>'+52'+v};
},fetch:async(url,options={})=>{
  if(url==='/payments-config.json')return {status:404};
  assert.equal(options.headers.Authorization,'Bearer token');
  if(url.endsWith(':commit')){commits++;const body=JSON.parse(options.body);request=body.writes[0].update;assert.equal(request.fields.customer.mapValue.fields.phone.stringValue,'+524771234567');assert.equal(request.fields.expectedCents.integerValue,'12345');assert.ok(!request.fields.paymentStatus);return {ok:true};}
  if(url.includes('/mp_orders/')){orderReads++;return {status:404};}
  assert.ok(url.endsWith('/mp_checkout_requests/owner'));return request?{ok:true,json:async()=>request}:{status:404};
}});
assert.equal(exports.checkoutUrl('https://evil.test/pay'),null);
assert.equal(exports.checkoutUrl('http://www.mercadopago.com.mx/pay'),null);
assert.equal(exports.checkoutUrl('https://www.mercadopago.com.mx.evil.test/pay'),null);
assert.ok(exports.checkoutUrl('https://sandbox.mercadopago.com.mx/checkout/v1/redirect'));
const customer={name:'QA',phone:'4771234567',email:'qa@example.test',consent:true};
await assert.rejects(exports.requestPurchase([{id:'b',stock:0,price:123.45,priceIncludesShipping:true}],customer),/Confirma/);
const id=await exports.requestPurchase([{id:'b',stock:1,price:123.45,priceIncludesShipping:true}],customer);
assert.ok(saved.has(exports.purchaseKey));assert.equal(commits,1);
const readsBeforeWaiting=orderReads;
const waiting=await exports.purchaseStatus(id);
assert.equal(waiting.order,null);assert.equal(waiting.status,'queued');
assert.match(waiting.message,/Preparando/);
assert.equal(orderReads,readsBeforeWaiting,'queued requests do not read an order that does not exist yet');
assert.equal(await exports.requestPurchase([{id:'b2',stock:1,price:500}],customer),id,'existing pending order is recovered');assert.equal(commits,1);
console.log('Mercado Pago frontend checks passed: private requests, exact cents, stock, trusted URLs and pending-order recovery.');
