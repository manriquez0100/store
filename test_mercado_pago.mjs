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
await assert.rejects(exports.requestPurchase([{id:'b',stock:0,price:123.45,priceIncludesShipping:true}],customer),/no está disponible/);
const id=await exports.requestPurchase([{id:'b',stock:1,price:123.45,priceIncludesShipping:true}],customer);
assert.ok(saved.has(exports.purchaseKey));assert.equal(commits,1);
const readsBeforeWaiting=orderReads;
const waiting=await exports.purchaseStatus(id);
assert.equal(waiting.order,null);assert.equal(waiting.status,'queued');
assert.match(waiting.message,/Preparando/);
assert.equal(orderReads,readsBeforeWaiting,'queued requests do not read an order that does not exist yet');
assert.equal(await exports.requestPurchase([{id:'b2',stock:1,price:500}],customer),id,'existing pending order is recovered');assert.equal(commits,1);
console.log('Mercado Pago frontend checks passed: private requests, exact cents, stock, trusted URLs and pending-order recovery.');

function cloudFixture(previousMode='test'){
  const out={};const calls=[];let commits=0;
  const priorId='11111111-1111-4111-8111-111111111111';
  let request={ownerId:'owner',orderId:priorId,status:'ready',quotaAt:new Date().toISOString(),requestCount:1};
  let order={id:priorId,mode:previousMode,paymentStatus:'pending',expiresAt:new Date(Date.now()+600000).toISOString()};
  const field=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(field)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,v])=>[k,field(v)]))}};
  const decode=f=>f.stringValue??f.booleanValue??f.timestampValue??(f.integerValue!==undefined?Number(f.integerValue):f.arrayValue?f.arrayValue.values.map(decode):Object.fromEntries(Object.entries(f.mapValue.fields).map(([k,v])=>[k,decode(v)])));
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:out,URL,AbortSignal,crypto:webcrypto,localStorage:{setItem(){}},require:()=>({identity:async()=>({localId:'owner',idToken:'token'}),normalizeWhatsApp:v=>'+52'+v}),fetch:async(url,options={})=>{
    calls.push(url);
    if(url==='/payments-config.json')return {ok:true,json:async()=>({projectId:'fixture',apiBase:'https://buena-memoria-pagos.account.workers.dev',mode:'live'})};
    assert.equal(options.headers.Authorization,'Bearer token');
    if(url.endsWith(':commit')){
      const write=JSON.parse(options.body).writes[0];assert.ok(write.update.name.includes('/mp_cloud_checkout_requests/owner'));
      assert.ok(!write.update.fields.paymentStatus);request=Object.fromEntries(Object.entries(write.update.fields).map(([k,v])=>[k,decode(v)]));commits++;return {ok:true};
    }
    if(url.endsWith('/payments/prepare')){order={id:request.orderId,mode:'live',paymentStatus:'pending'};request.status='ready';return {ok:true};}
    if(url.endsWith('/sync'))return order.mode==='live'?{ok:true}:{ok:false,status:409,json:async()=>({detail:'Pedido de otro entorno.'})};
    if(url.endsWith('/mp_cloud_checkout_requests/owner'))return {ok:true,json:async()=>({fields:field(request).mapValue.fields})};
    if(url.includes('/mp_orders/'))return {ok:true,json:async()=>({fields:field(order).mapValue.fields})};
    throw new Error('Unexpected cloud URL: '+url);
  }});
  return {api:out,calls,priorId,get commits(){return commits;}};
}
const cloud=cloudFixture();
const liveId=await cloud.api.requestPurchase([{id:'b',stock:1,price:123.45,priceIncludesShipping:true}],customer);
assert.notEqual(liveId,cloud.priorId,'a pending Sandbox order must not be reused for a live purchase');
assert.equal(cloud.commits,1);
const live=await cloud.api.purchaseStatus(liveId);
assert.equal(live.order.mode,'live');assert.equal(live.status,'ready');
assert.ok(cloud.calls.some(url=>url.endsWith('/payments/prepare')));
assert.ok(cloud.calls.some(url=>url.endsWith('/payments/orders/'+liveId+'/sync')));
const recovery=cloudFixture();const wrongEnvironment=await recovery.api.purchaseStatus(recovery.priorId);
assert.equal(wrongEnvironment.status,'error');assert.equal(wrongEnvironment.order,null);
assert.ok(!recovery.calls.some(url=>url.includes('/mp_orders/')),'wrong-environment recovery does not spend an extra Firestore read');
const sameEnvironment=cloudFixture('live');
assert.equal(await sameEnvironment.api.requestPurchase([{id:'b',stock:1,price:123.45,priceIncludesShipping:true}],customer),sameEnvironment.priorId);
assert.equal(sameEnvironment.commits,0,'an active live order is recovered without another request');
console.log('Cloud checkout passed: owner queue, authenticated prepare/sync, live recovery and isolation from pending Sandbox orders.');

const tenebra={id:'tenebra',title:'Tenebra',stock:1,price:309,priceIncludesShipping:false};
for(const shipping of [false,undefined,true])assert.equal(exports.purchaseProblems([{...tenebra,priceIncludesShipping:shipping}]).length,0);
assert.match(exports.purchaseProblems([{...tenebra,price:NaN}])[0],/precio/);
const catalogCheckout=cloudFixture();
assert.ok(await catalogCheckout.api.requestPurchase([tenebra],customer));
assert.equal(catalogCheckout.commits,1,'published books can proceed even with legacy shipping metadata');
console.log('Catalog checkout passed: published price accepted, unavailable books and invalid prices remain blocked.');
