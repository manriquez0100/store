import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('./src/services/mercadoPago.ts',import.meta.url),'utf8').replaceAll('import.meta.env.VITE_FIREBASE_PROJECT_ID',"'fixture'");
const exports={};const saved=new Map();let request=null;let commits=0;let orderReads=0;
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,AbortSignal,crypto:webcrypto,localStorage:{setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)||null,removeItem:k=>saved.delete(k)},require:name=>{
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
const customer={name:'Cliente QA',phone:'4771234567',email:'qa@example.test',street:'Calle de prueba',number:'123',interior:'',neighborhood:'Centro',city:'CDMX',state:'CDMX',postalCode:'06000',references:'',country:'MX',consent:true};
await assert.rejects(exports.requestPurchase([{id:'b',stock:0,price:123.45,priceIncludesShipping:true}],customer),/no está disponible/);
const id=await exports.requestPurchase([{id:'b',stock:1,price:123.45,priceIncludesShipping:true}],customer);
assert.ok(saved.has(exports.purchaseKey));assert.equal(commits,1);
const readsBeforeWaiting=orderReads;
const waiting=await exports.purchaseStatus(id);
assert.equal(waiting.order,null);assert.equal(waiting.status,'queued');
assert.match(waiting.message,/Preparando/);
assert.equal(orderReads,readsBeforeWaiting,'queued requests do not read an order that does not exist yet');
assert.equal(await exports.requestPurchase([{id:'b',stock:1,price:123.45}],customer),id,'the same queued selection is recovered');assert.equal(commits,1);
console.log('Mercado Pago frontend checks passed: private requests, exact cents, stock, trusted URLs and pending-order recovery.');

function cloudFixture(previousMode='test',options={}){
  const out={};const calls=[];const cache=new Map();const removed=[];const failure=options.failure;let commits=0;
  const priorId='11111111-1111-4111-8111-111111111111';
  const priorBooks=options.books||[{id:'b',title:'Libro',stock:1,price:123.45}];
  const total=priorBooks.reduce((n,b)=>n+Math.round(b.price*100),0);
  const delivery={...customer,phone:'+52'+customer.phone};
  let request={ownerId:'owner',orderId:priorId,bookIds:priorBooks.map(b=>b.id),expectedCents:total,customer:delivery,status:options.status||'ready',createdAt:options.createdAt||new Date(Date.now()-120000).toISOString(),quotaAt:options.quotaAt||new Date().toISOString(),requestCount:options.requestCount||1};
  if(options.affiliateCode)request.affiliateCode=options.affiliateCode;
  cache.set('mp-purchase:fixture',priorId);
  let order={id:priorId,items:priorBooks.map(b=>({id:b.id,title:b.title,unitCents:Math.round(b.price*100)})),totalCents:total,customer:delivery,mode:previousMode,paymentStatus:'pending',expiresAt:new Date(Date.now()+600000).toISOString()};
  if(options.affiliateCode)order.affiliate={code:options.affiliateCode,name:'Creadora'};
  if(options.order)order={...order,...options.order};
  const field=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(field)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,v])=>[k,field(v)]))}};
  const decode=f=>f.stringValue??f.booleanValue??f.timestampValue??(f.integerValue!==undefined?Number(f.integerValue):f.arrayValue?f.arrayValue.values.map(decode):Object.fromEntries(Object.entries(f.mapValue.fields).map(([k,v])=>[k,decode(v)])));
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:out,URL,AbortSignal,crypto:webcrypto,localStorage:{setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k)||null,removeItem:k=>{removed.push(k);cache.delete(k);}},require:()=>({identity:async()=>({localId:'owner',idToken:'token'}),normalizeWhatsApp:v=>'+52'+v}),fetch:async(url,options={})=>{
    calls.push(url);
    if(url==='/payments-config.json')return {ok:true,json:async()=>({projectId:'fixture',apiBase:'https://buena-memoria-pagos.account.workers.dev',mode:'live'})};
    assert.equal(options.headers.Authorization,'Bearer token');
    if(url.endsWith(':commit')){
      if(failure)return {ok:false,status:failure.status,json:async()=>({error:{status:failure.code,message:failure.message}})};
      const write=JSON.parse(options.body).writes[0];assert.ok(write.update.name.includes('/mp_cloud_checkout_requests/owner'));
      assert.ok(!write.update.fields.paymentStatus);request=Object.fromEntries(Object.entries(write.update.fields).map(([k,v])=>[k,decode(v)]));commits++;return {ok:true};
    }
    if(url.endsWith('/payments/prepare')){order={id:request.orderId,items:request.bookIds.map(id=>({id,title:id==='campbell'?'El héroe de las mil caras':'Libro',unitCents:request.expectedCents})),totalCents:request.expectedCents,customer:request.customer,mode:'live',paymentStatus:'pending'};request.status='ready';return {ok:true,json:async()=>({ok:true})};}
    if(url.endsWith('/sync'))return order.mode==='live'?{ok:true,json:async()=>({ok:true})}:{ok:false,status:409,json:async()=>({detail:'Pedido de otro entorno.'})};
    if(url.endsWith('/mp_cloud_checkout_requests/owner'))return {ok:true,json:async()=>({fields:field(request).mapValue.fields})};
    if(url.includes('/mp_orders/'))return {ok:true,json:async()=>({fields:field(order).mapValue.fields})};
    throw new Error('Unexpected cloud URL: '+url);
  }});
  return {api:out,calls,priorId,cache,removed,get request(){return request;},get commits(){return commits;}};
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

const campbell={id:'campbell',title:'El héroe de las mil caras',stock:1,price:1149};
for(const status of ['ready']){
  const scenario=cloudFixture('live',{books:[tenebra],status});
  const newId=await scenario.api.requestPurchase([campbell],customer);
  assert.notEqual(newId,scenario.priorId,'switching from Tenebra to Campbell must never recover the old order');
  assert.equal(scenario.request.expectedCents,114900);
  assert.deepEqual(Array.from(scenario.request.bookIds),['campbell']);
  assert.equal(scenario.cache.get(scenario.api.purchaseKey),newId,'saved recovery key is replaced with the new order');
  assert.ok(scenario.removed.includes(scenario.api.purchaseKey),'old recovery cache is removed before preparing');
  assert.equal(scenario.commits,1);
  const prepared=await scenario.api.purchaseStatus(newId);
  assert.equal(prepared.order.totalCents,114900);
  assert.equal(prepared.order.items[0].id,'campbell');
  assert.ok(scenario.api.orderMatchesSelection(prepared.order,[campbell]));
  assert.ok(!scenario.api.orderMatchesSelection(prepared.order,[tenebra]));
}
const changedPrice=cloudFixture('live',{books:[campbell]});
assert.notEqual(await changedPrice.api.requestPurchase([{...campbell,price:1199}],customer),changedPrice.priorId);
const samePriceDifferentBook=cloudFixture('live',{books:[campbell]});
assert.notEqual(await samePriceDifferentBook.api.requestPurchase([{...campbell,id:'different'}],customer),samePriceDifferentBook.priorId);
const changedDelivery=cloudFixture('live',{books:[campbell]});
assert.notEqual(await changedDelivery.api.requestPurchase([campbell],{...customer,name:'Otra persona'}),changedDelivery.priorId);
const unchangedQueued=cloudFixture('live',{books:[campbell],status:'queued'});
assert.equal(await unchangedQueued.api.requestPurchase([campbell],customer),unchangedQueued.priorId);
assert.equal(unchangedQueued.commits,0,'retrying the same in-progress selection creates no duplicate request');
const cachedInvalid=cloudFixture('live');
await assert.rejects(cachedInvalid.api.requestPurchase([{...campbell,stock:0}],customer),/no está disponible/);
assert.equal(cachedInvalid.cache.has(cachedInvalid.api.purchaseKey),false,'a validation failure cannot leave a stale order cached');
cachedInvalid.api.clearPurchase();
assert.equal(cachedInvalid.cache.has(cachedInvalid.api.purchaseKey),false);
console.log('Order isolation regression passed: Tenebra $309 → Campbell $1,149, prices, delivery, cache cleanup and idempotent retries.');

for(const status of ['queued','processing']){
  const pending=cloudFixture('live',{books:[tenebra],status});
  await assert.rejects(pending.api.requestPurchase([campbell],customer),/Hay otro pedido preparándose/);
  assert.equal(pending.commits,0,'a different cart cannot overwrite a request still being processed');
  assert.equal(pending.cache.has(pending.api.purchaseKey),false);
}
const cooldown=cloudFixture('live',{books:[tenebra],createdAt:new Date().toISOString()});
await assert.rejects(cooldown.api.requestPurchase([campbell],customer),/Espera [0-9]+ segundos/);
assert.equal(cooldown.commits,0);
const quota=cloudFixture('live',{books:[tenebra],requestCount:10});
await assert.rejects(quota.api.requestPurchase([campbell],customer),/límite de 10 pedidos nuevos en 24 horas/);
assert.equal(quota.commits,0);
const quotaExpired=cloudFixture('live',{books:[tenebra],requestCount:10,quotaAt:new Date(Date.now()-86401000).toISOString()});
assert.ok(await quotaExpired.api.requestPurchase([campbell],customer));
assert.equal(quotaExpired.request.requestCount,1);
const invalidDelivery=cloudFixture('live');
await assert.rejects(invalidDelivery.api.requestPurchase([campbell],{...customer,name:'Ab'}),/nombre completo/);
assert.equal(invalidDelivery.calls.length,0,'invalid delivery data is rejected before any Firebase request');
for(const [status,code,expected] of [[403,'PERMISSION_DENIED',/Firebase rechazó/],[429,'RESOURCE_EXHAUSTED',/capacidad/],[401,'UNAUTHENTICATED',/sesión de compra caducó/],[500,'INTERNAL',/guardar la solicitud/]]){
  const rejected=cloudFixture('live',{books:[tenebra],failure:{status,code}});
  await assert.rejects(rejected.api.requestPurchase([campbell],customer),expected);
  assert.equal(rejected.commits,0);
}
console.log('Request diagnostics passed: exact cooldown, rolling daily quota, pending requests, delivery validation and distinct Firebase failures.');

const privateFailure=cloudFixture('live',{books:[tenebra],failure:{status:403,code:'PERMISSION_DENIED',message:customer.email+' bearer-token-secret '+customer.phone}});
await assert.rejects(privateFailure.api.requestPurchase([campbell],customer),/Firebase rechazó/);
const diagnostics=privateFailure.api.paymentLogs();
const denied=diagnostics.find(row=>row.operation==='firebase-commit');
assert.equal(denied.httpStatus,403);assert.equal(denied.providerCode,'PERMISSION_DENIED');
const persisted=privateFailure.cache.get(privateFailure.api.paymentLogKey);
for(const secret of [customer.email,customer.name,customer.phone,'bearer-token-secret','Authorization','idToken'])assert.ok(!persisted.includes(secret),'logs must never store customer data, tokens or raw provider messages');
assert.ok(cooldown.api.paymentLogs().some(row=>row.reason==='COOLDOWN'&&row.retryAfterSeconds>0));
assert.ok(quota.api.paymentLogs().some(row=>row.reason==='DAILY_QUOTA'));
for(let i=0;i<55;i++)await assert.rejects(privateFailure.api.requestPurchase([campbell],{...customer,name:'Ab'}));
assert.equal(privateFailure.api.paymentLogs().length,50,'diagnostics must stay bounded');
privateFailure.cache.set(privateFailure.api.paymentLogKey,'invalid JSON');
assert.equal(privateFailure.api.paymentLogs().length,0,'damaged storage cannot break checkout');
console.log('Payment logs passed: HTTP/provider status, cooldown/quota causes, persistence, 50-entry limit and no personal data or secrets.');
const referred=cloudFixture('live');
const referredId=await referred.api.requestPurchase([{id:'b',stock:1,price:123.45}],customer,'LEER5');
assert.notEqual(referredId,referred.priorId,'adding an affiliate cannot reuse an unattributed order');
assert.equal(referred.request.affiliateCode,'LEER5');
assert.equal(referred.request.expectedCents,12345,'a referral does not discount the charge');
assert.ok(!('affiliate' in referred.request),'the buyer does not supply a trusted creator name');
const sameAffiliate=cloudFixture('live',{affiliateCode:'LEER5'});
assert.equal(await sameAffiliate.api.requestPurchase([{id:'b',stock:1,price:123.45}],customer,'LEER5'),sameAffiliate.priorId);
assert.equal(sameAffiliate.commits,0);
const changedAffiliate=cloudFixture('live',{affiliateCode:'LEER5'});
assert.notEqual(await changedAffiliate.api.requestPurchase([{id:'b',stock:1,price:123.45}],customer,'OTRO'),changedAffiliate.priorId);
assert.equal(changedAffiliate.request.affiliateCode,'OTRO');
const removedAffiliate=cloudFixture('live',{affiliateCode:'LEER5'});
assert.notEqual(await removedAffiliate.api.requestPurchase([{id:'b',stock:1,price:123.45}],customer),removedAffiliate.priorId);
assert.equal(removedAffiliate.request.affiliateCode,undefined);
await assert.rejects(cloudFixture('live').api.requestPurchase([{id:'b',stock:1,price:123.45}],customer,'TOOLONG'),/código/);
console.log('Affiliate checkout passed: attribution persists, totals are unchanged, and adding/changing/removing a code isolates cached orders.');
