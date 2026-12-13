import { identity, normalizeWhatsApp } from './deepSearch';
import type { Book } from '../types';
export type Delivery = { name:string; email:string; phone:string; street:string; number:string; interior:string; neighborhood:string; city:string; state:string; postalCode:string; references:string; country:string; consent:boolean };
export type Purchase = { id:string; items:Array<{id:string;title:string;unitCents:number;quantity?:number;delivery:string;deliveryBaseDate?:string}>; createdAt?:string; totalCents:number; paymentStatus:string; fulfillmentStatus:string; checkoutUrl?:string; expiresAt?:string; mode:string; tracking?:string; carrier?:string; affiliate?:{code:string;name:string} };
const project=import.meta.env.VITE_FIREBASE_PROJECT_ID;
const base=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
export const purchaseKey=`mp-purchase:${project}`;
export const paymentLogKey=`mp-diagnostics:${project}`;
type PaymentLog={at:string;operation:string;reason:string;httpStatus?:number;providerCode?:string;requestCount?:number;retryAfterSeconds?:number;previousStatus?:string};
// Only these diagnostic fields are retained. Never store request bodies, buyer
// data, authentication tokens, URLs or raw provider error messages.
function cleanLog(value:unknown):PaymentLog|null {
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const operations=['prepare','firebase-commit','firebase-read','cloud','configuration'];
  const reasons=['PREPARE_FAILED','HTTP_ERROR','NETWORK_ERROR','COOLDOWN','DAILY_QUOTA','PREPARATION_PENDING','CONFIGURATION_FAILED'];
  if(typeof row.at!=='string'||!Number.isFinite(Date.parse(row.at))||!operations.includes(String(row.operation))||!reasons.includes(String(row.reason)))return null;
  const safe:PaymentLog={at:row.at,operation:String(row.operation),reason:String(row.reason)};
  for(const key of ['httpStatus','requestCount','retryAfterSeconds'] as const)if(typeof row[key]==='number'&&Number.isSafeInteger(row[key])&&row[key]>=0)safe[key]=row[key];
  if(['PERMISSION_DENIED','UNAUTHENTICATED','RESOURCE_EXHAUSTED','INVALID_ARGUMENT','FAILED_PRECONDITION','ABORTED','INTERNAL','UNAVAILABLE','DEADLINE_EXCEEDED','UNKNOWN'].includes(String(row.providerCode)))safe.providerCode=String(row.providerCode);
  if(['queued','processing','ready','error'].includes(String(row.previousStatus)))safe.previousStatus=String(row.previousStatus);
  return safe;
}
export function paymentLogs():PaymentLog[]{
  try{const rows=JSON.parse(localStorage.getItem(paymentLogKey)||'[]');return Array.isArray(rows)?rows.map(cleanLog).filter((row):row is PaymentLog=>!!row).slice(-50):[];}catch{return [];}
}
function logPayment(operation:string,reason:string,context:Partial<PaymentLog>={}){
  const entry=cleanLog({...context,at:new Date().toISOString(),operation,reason});if(!entry)return;
  try{localStorage.setItem(paymentLogKey,JSON.stringify([...paymentLogs(),entry].slice(-50)));}catch{/* logging must never block checkout */}
  try{console.warn('[pagos]',entry);}catch{/* console may be unavailable */}
}
export function clearPurchase(){
  try{localStorage.removeItem(purchaseKey);}catch{/* storage may be unavailable */}
}
let cloudConfiguration:Promise<{apiBase:string;collection:string;mode?:'test'|'live'}>|undefined;
async function paymentConfiguration(){
  cloudConfiguration??=fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(async r=>{
    if(r.status===404)return {apiBase:'',collection:'mp_checkout_requests'};
    if(!r.ok)throw new Error('No pudimos cargar el servicio de pagos.');
    const config=await r.json();
    if(config.projectId!==project)throw new Error('La configuración de pagos no coincide con la tienda.');
    if(!config.apiBase)return {apiBase:'',collection:'mp_checkout_requests'};
    const url=new URL(config.apiBase);
    if(url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('La dirección del servicio de pagos no es válida.');
    const mode=config.mode??(url.hostname.startsWith('buena-memoria-pagos-sandbox.')?'test':'live');
    if(!['test','live'].includes(mode))throw new Error('El entorno de pagos no es válido.');
    return {apiBase:url.origin,collection:'mp_cloud_checkout_requests',mode};
  }).catch(e=>{cloudConfiguration=undefined;logPayment('configuration','CONFIGURATION_FAILED');throw e;});
  return cloudConfiguration;
}
export async function cloudCall(path:string,body:object={}){
  const config=await paymentConfiguration();if(!config.apiBase)return;
  const auth=await identity();
  let r:Response;
  try{r=await fetch(config.apiBase+path,{method:'POST',headers:{Authorization:'Bearer '+auth.idToken,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});}catch(error){logPayment('cloud','NETWORK_ERROR');throw error;}
  if(!r.ok){const error=await r.json().catch(()=>({}));logPayment('cloud','HTTP_ERROR',{httpStatus:r.status});throw Object.assign(new Error(error.detail||'El servicio de pagos no respondió. Reintenta.'),{status:r.status});}
  return r.json();
}
type F={stringValue?:string;booleanValue?:boolean;integerValue?:string;timestampValue?:string;doubleValue?:number;mapValue?:{fields:Record<string,F>};arrayValue?:{values?:F[]}};
function encode(value:unknown):F {
  if(typeof value==='string')return {stringValue:value};
  if(typeof value==='boolean')return {booleanValue:value};
  if(typeof value==='number')return {integerValue:String(value)};
  if(Array.isArray(value))return {arrayValue:{values:value.map(encode)}};
  return {mapValue:{fields:Object.fromEntries(Object.entries(value as object).map(([k,v])=>[k,encode(v)]))}};
}
function decode(value:F):unknown {
  if(value.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields).map(([k,v])=>[k,decode(v)]));
  if(value.arrayValue)return (value.arrayValue.values||[]).map(decode);
  return value.stringValue??value.booleanValue??value.timestampValue??value.doubleValue??(value.integerValue!==undefined?Number(value.integerValue):undefined);
}
async function read(path:string) {
  const auth=await identity();
  let r:Response;
  try{r=await fetch(base+'/'+path,{cache:'no-store',headers:{Authorization:'Bearer '+auth.idToken},signal:AbortSignal.timeout(20000)});}catch(error){logPayment('firebase-read','NETWORK_ERROR');throw error;}
  if(r.status===404)return null;
  if(!r.ok){const failure=await r.json().catch(()=>({}));logPayment('firebase-read','HTTP_ERROR',{httpStatus:r.status,providerCode:failure.error?.status});throw new Error('No pudimos consultar tu pedido. Conserva este navegador y reintenta.');}
  const doc=await r.json();return Object.fromEntries(Object.entries(doc.fields as Record<string,F>).map(([k,v])=>[k,decode(v)]));
}
export async function purchaseStatus(orderId:string):Promise<{order:Purchase|null;message:string;status:string}> {
  const auth=await identity();
  const config=await paymentConfiguration();
  let request=await read(config.collection+'/'+auth.localId);
  if(config.apiBase&&request?.orderId===orderId&&['queued','processing'].includes(String(request.status))){await cloudCall('/payments/prepare',{orderId});request=await read(config.collection+'/'+auth.localId);}
  const matching=request?.orderId===orderId;
  const status=matching?String(request?.status):'unknown';
  // The owner rule deliberately denies nonexistent orders. Wait for the backend
  // to publish the ready request before reading the private order document.
  if(matching&&['queued','processing','error'].includes(status))return {order:null,message:String(request?.message||'Preparando tu pago. El servicio de la librería debe estar disponible.'),status};
  if(config.apiBase){
    try{await cloudCall('/payments/orders/'+encodeURIComponent(orderId)+'/sync');}
    catch(error){if((error as Error&{status?:number}).status===409)return {order:null,message:'Este pedido pertenece a otro entorno de pago. Selecciona «Revisar otro pedido» para preparar una compra nueva.',status:'error'};throw error;}
  }
  const order=await read('mp_orders/'+encodeURIComponent(orderId));
  return {order:order as Purchase|null,message:order?.paymentStatus==='approved'?'Pago verificado con Mercado Pago.':matching?String(request?.message||''):'',status};
}
export function purchaseProblems(books:Book[]):string[] {
  if(!books.length || books.reduce((n,book)=>n+(book.quantity||1),0)>20)return ['Selecciona entre 1 y 20 ejemplares.'];
  if(new Set(books.map(book=>book.id)).size!==books.length)return ['Revisa los títulos duplicados del carrito.'];
  return books.flatMap(book=>{
    const title=book.title||'Este libro';
    if(!Number.isFinite(book.stock)||book.stock<=0)return [`${title}: este ejemplar no está disponible.`];
    if(!Number.isFinite(book.price)||book.price<=0)return [`${title}: el precio está pendiente de confirmar.`];
    if(!Number.isSafeInteger(book.quantity||1)||(book.quantity||1)<1||(book.quantity||1)>20)return [`${title}: revisa la cantidad de ejemplares.`];
    return [];
  });
}
function sameBookIds(ids:unknown,books:Book[]):boolean {
  const selected=books.flatMap(book=>Array(book.quantity||1).fill(book.id));
  return Array.isArray(ids)&&ids.length===selected.length&&selected.every(id=>ids.filter(value=>value===id).length===selected.filter(value=>value===id).length);
}
export function orderMatchesSelection(order:Purchase,books:Book[]):boolean {
  return Array.isArray(order.items)&&sameBookIds(order.items.flatMap(item=>Array(item.quantity||1).fill(item.id)),books)
    &&order.totalCents===books.reduce((n,book)=>n+Math.round(book.price*100)*(book.quantity||1),0)
    &&books.every(book=>order.items.some(item=>item.id===book.id&&item.unitCents===Math.round(book.price*100)&&(item.quantity||1)===(book.quantity||1)));
}
function sameCustomer(value:unknown,customer:Delivery):boolean {
  if(!value||typeof value!=='object')return false;
  const previous=value as Record<string,unknown>;
  return Object.entries(customer).every(([key,current])=>typeof current==='string'
    ? String(previous[key]??'').trim()===current.trim():previous[key]===current);
}
function validateDelivery(customer:Delivery):void {
  const required:Array<[keyof Delivery,string]>=[['name','nombre completo'],['email','correo electrónico'],['phone','teléfono'],['street','calle'],['number','número exterior'],['neighborhood','colonia'],['city','ciudad o municipio'],['state','estado'],['postalCode','código postal']];
  for(const [key,label] of required){const value=customer[key];if(typeof value!=='string'||!value.trim()||value.length>200)throw new Error(`Revisa tu ${label}.`);}
  if(customer.name.trim().length<3)throw new Error('Escribe tu nombre completo (al menos 3 caracteres).');
  if(!/^[^ @]+@[^ @]+[.][^ @]+$/.test(customer.email))throw new Error('Revisa tu correo electrónico.');
  if(!/^[+][0-9]{10,15}$/.test(customer.phone))throw new Error('Escribe un teléfono de 10 dígitos o incluye el código de país.');
  if(!/^[0-9]{5}$/.test(customer.postalCode))throw new Error('Escribe los 5 dígitos de tu código postal.');
  if(typeof customer.interior!=='string'||customer.interior.length>80||typeof customer.references!=='string'||customer.references.length>300)throw new Error('Acorta el interior o las referencias de entrega.');
  if(customer.country!=='MX'||customer.consent!==true)throw new Error('Confirma tus datos de entrega en México y autoriza su uso para esta compra.');
}
function checkNewRequest(previous:Record<string,unknown>|null):void {
  if(!previous)return;
  if(!['ready','error'].includes(String(previous.status))){logPayment('prepare','PREPARATION_PENDING',{previousStatus:String(previous.status)});throw new Error('Hay otro pedido preparándose en este navegador. Espera a que termine su preparación antes de iniciar uno nuevo.');}
  const quotaAt=Date.parse(String(previous.quotaAt));
  if(Date.now()<quotaAt+86400000&&Number(previous.requestCount)>=10){
    logPayment('prepare','DAILY_QUOTA',{requestCount:Number(previous.requestCount)});
    const available=new Date(quotaAt+86400000).toLocaleString('es-MX',{timeZone:'America/Mexico_City'});
    throw new Error(`Llegaste al límite de 10 pedidos nuevos en 24 horas en este navegador. Podrás preparar otro a partir de ${available}, hora del centro de México.`);
  }
  const remaining=Math.ceil((Date.parse(String(previous.createdAt))+60000-Date.now())/1000);
  if(remaining>0){logPayment('prepare','COOLDOWN',{retryAfterSeconds:remaining,requestCount:Number(previous.requestCount)});throw new Error(`Espera ${remaining} segundos para preparar un pedido nuevo. El pedido anterior sigue guardado; no has alcanzado el límite diario.`);}
}
export async function requestPurchase(books:Book[],customer:Delivery,affiliateCode=''):Promise<string> {
  try{return await preparePurchase(books,customer,affiliateCode);}catch(error){logPayment('prepare','PREPARE_FAILED');throw error;}
}
async function preparePurchase(books:Book[],customer:Delivery,affiliateCode:string):Promise<string> {
  clearPurchase();
  affiliateCode=affiliateCode.trim().toUpperCase();
  if(affiliateCode&&!/^[A-Z0-9]{1,5}$/.test(affiliateCode))throw new Error('El código debe tener de 1 a 5 letras mayúsculas o números.');
  const problems=purchaseProblems(books);
  if(problems.length)throw new Error(problems.join(' '));
  const expectedCents=books.reduce((n,book)=>n+Math.round(book.price*100)*(book.quantity||1),0);
  if(!Number.isSafeInteger(expectedCents)||expectedCents<=0||expectedCents>100000000)throw new Error('El importe de la compra no es válido. Revisa tu selección.');
  const delivery={...customer,...Object.fromEntries(Object.entries(customer).map(([key,value])=>[key,typeof value==='string'?value.trim():value])),phone:normalizeWhatsApp(customer.phone)} as Delivery;
  validateDelivery(delivery);
  const auth=await identity();
  const config=await paymentConfiguration();
  const old=await read(config.collection+'/'+auth.localId);
  if(old && String(old.affiliateCode||'')===affiliateCode && sameBookIds(old.bookIds,books) && old.expectedCents===expectedCents && sameCustomer(old.customer,delivery) && ['queued','processing','ready'].includes(String(old.status))) {
    const existing=['queued','processing'].includes(String(old.status))?null:await read('mp_orders/'+old.orderId);
    if((!existing && ['queued','processing'].includes(String(old.status))) || (existing && String((existing.affiliate as {code?:string}|undefined)?.code||'')===affiliateCode && orderMatchesSelection(existing as Purchase,books) && sameCustomer(existing.customer,delivery) && (!config.mode||existing.mode===config.mode)&&existing.paymentStatus==='pending' && (!existing.expiresAt || Date.parse(String(existing.expiresAt))>Date.now()))) {
      const id=String(old.orderId);try{localStorage.setItem(purchaseKey,id);}catch{/* order remains in memory */}return id;
    }
  }
  checkNewRequest(old);
  const id=crypto.randomUUID();
  const sameWindow=!!old?.quotaAt&&Date.now()-Date.parse(String(old.quotaAt))<86400000;
  const fields=encode({ownerId:auth.localId,orderId:id,bookIds:books.flatMap(b=>Array(b.quantity||1).fill(b.id)),expectedCents,customer:delivery,status:'queued',requestCount:sameWindow?Number(old!.requestCount)+1:1}).mapValue!.fields;
  if(affiliateCode)fields.affiliateCode={stringValue:affiliateCode};
  if(sameWindow)fields.quotaAt={timestampValue:String(old!.quotaAt)};
  const r=await fetch(base+':commit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth.idToken},signal:AbortSignal.timeout(20000),body:JSON.stringify({writes:[{update:{name:`projects/${project}/databases/(default)/documents/${config.collection}/${auth.localId}`,fields},currentDocument:{exists:!!old},updateTransforms:['createdAt','updatedAt',...(!sameWindow?['quotaAt']:[])].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}]})}).catch(error=>{logPayment('firebase-commit','NETWORK_ERROR');throw error;});
  if(!r.ok){
    const failure=await r.json().catch(()=>({}));
    logPayment('firebase-commit','HTTP_ERROR',{httpStatus:r.status,providerCode:failure.error?.status,requestCount:Number(old?.requestCount||0),previousStatus:String(old?.status||'')});
    if(r.status===403||failure.error?.status==='PERMISSION_DENIED'){
      // A second tab may have changed the request after our first read.
      checkNewRequest(await read(config.collection+'/'+auth.localId));
      throw new Error('Firebase rechazó la solicitud de compra. Revisa tus datos y recarga la página; si continúa, contacta a la librería.');
    }
    if(r.status===429||failure.error?.status==='RESOURCE_EXHAUSTED')throw new Error('El servicio de pedidos alcanzó temporalmente su capacidad. Reintenta más tarde.');
    if(r.status===401)throw new Error('Tu sesión de compra caducó. Recarga la página y vuelve a intentarlo.');
    throw new Error('No pudimos guardar la solicitud de compra. Reintenta en unos momentos.');
  }
  try {localStorage.setItem(purchaseKey,id);}catch{/* order remains in memory */}
  return id;
}
export function checkoutUrl(value?:string):string|null {
  try{const u=new URL(value||'');return u.protocol==='https:'&&['www.mercadopago.com.mx','sandbox.mercadopago.com.mx','www.mercadopago.com','sandbox.mercadopago.com'].includes(u.hostname)&&!u.username?u.href:null;}catch{return null;}
}
