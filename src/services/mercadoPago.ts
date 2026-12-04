import { identity, normalizeWhatsApp } from './deepSearch';
import type { Book } from '../types';
export type Delivery = { name:string; email:string; phone:string; street:string; number:string; interior:string; neighborhood:string; city:string; state:string; postalCode:string; references:string; country:string; consent:boolean };
export type Purchase = { id:string; items:Array<{id:string;title:string;unitCents:number;delivery:string}>; totalCents:number; paymentStatus:string; fulfillmentStatus:string; checkoutUrl?:string; expiresAt?:string; mode:string; tracking?:string; carrier?:string };
const project=import.meta.env.VITE_FIREBASE_PROJECT_ID;
const base=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
export const purchaseKey=`mp-purchase:${project}`;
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
  }).catch(e=>{cloudConfiguration=undefined;throw e;});
  return cloudConfiguration;
}
async function cloudCall(path:string,body:object={}){
  const config=await paymentConfiguration();if(!config.apiBase)return;
  const auth=await identity();
  const r=await fetch(config.apiBase+path,{method:'POST',headers:{Authorization:'Bearer '+auth.idToken,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
  if(!r.ok){const error=await r.json().catch(()=>({}));throw Object.assign(new Error(error.detail||'El servicio de pagos no respondió. Reintenta.'),{status:r.status});}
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
  const r=await fetch(base+'/'+path,{cache:'no-store',headers:{Authorization:'Bearer '+auth.idToken},signal:AbortSignal.timeout(20000)});
  if(r.status===404)return null;
  if(!r.ok)throw new Error('No pudimos consultar tu pedido. Conserva este navegador y reintenta.');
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
  if(!books.length || books.length>20)return ['Selecciona entre 1 y 20 libros distintos.'];
  if(new Set(books.map(book=>book.id)).size!==books.length)return ['Selecciona un ejemplar de cada libro.'];
  return books.flatMap(book=>{
    const title=book.title||'Este libro';
    if(!Number.isFinite(book.stock)||book.stock<=0)return [`${title}: este ejemplar no está disponible.`];
    if(!Number.isFinite(book.price)||book.price<=0)return [`${title}: el precio está pendiente de confirmar.`];
    return [];
  });
}
function sameBookIds(ids:unknown,books:Book[]):boolean {
  return Array.isArray(ids)&&ids.length===books.length&&new Set(ids).size===books.length&&books.every(book=>ids.includes(book.id));
}
export function orderMatchesSelection(order:Purchase,books:Book[]):boolean {
  return Array.isArray(order.items)&&sameBookIds(order.items.map(item=>item.id),books)
    &&order.totalCents===books.reduce((n,book)=>n+Math.round(book.price*100),0)
    &&books.every(book=>order.items.some(item=>item.id===book.id&&item.unitCents===Math.round(book.price*100)));
}
function sameCustomer(value:unknown,customer:Delivery):boolean {
  if(!value||typeof value!=='object')return false;
  const previous=value as Record<string,unknown>;
  return Object.entries(customer).every(([key,current])=>typeof current==='string'
    ? String(previous[key]??'').trim()===current.trim():previous[key]===current);
}
export async function requestPurchase(books:Book[],customer:Delivery):Promise<string> {
  clearPurchase();
  const problems=purchaseProblems(books);
  if(problems.length)throw new Error(problems.join(' '));
  const expectedCents=books.reduce((n,book)=>n+Math.round(book.price*100),0);
  const delivery={...customer,phone:normalizeWhatsApp(customer.phone)};
  const auth=await identity();
  const config=await paymentConfiguration();
  const old=await read(config.collection+'/'+auth.localId);
  if(old && sameBookIds(old.bookIds,books) && old.expectedCents===expectedCents && sameCustomer(old.customer,delivery) && ['queued','processing','ready'].includes(String(old.status))) {
    const existing=['queued','processing'].includes(String(old.status))?null:await read('mp_orders/'+old.orderId);
    if((!existing && ['queued','processing'].includes(String(old.status))) || (existing && orderMatchesSelection(existing as Purchase,books) && sameCustomer(existing.customer,delivery) && (!config.mode||existing.mode===config.mode)&&existing.paymentStatus==='pending' && (!existing.expiresAt || Date.parse(String(existing.expiresAt))>Date.now()))) {
      const id=String(old.orderId);try{localStorage.setItem(purchaseKey,id);}catch{/* order remains in memory */}return id;
    }
  }
  const id=crypto.randomUUID();
  const sameWindow=!!old?.quotaAt&&Date.now()-Date.parse(String(old.quotaAt))<86400000;
  const fields=encode({ownerId:auth.localId,orderId:id,bookIds:books.map(b=>b.id),expectedCents,customer:delivery,status:'queued',requestCount:sameWindow?Number(old!.requestCount)+1:1}).mapValue!.fields;
  if(sameWindow)fields.quotaAt={timestampValue:String(old!.quotaAt)};
  const r=await fetch(base+':commit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth.idToken},signal:AbortSignal.timeout(20000),body:JSON.stringify({writes:[{update:{name:`projects/${project}/databases/(default)/documents/${config.collection}/${auth.localId}`,fields},currentDocument:{exists:!!old},updateTransforms:['createdAt','updatedAt',...(!sameWindow?['quotaAt']:[])].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}]})});
  if(!r.ok)throw new Error('No pudimos preparar tu pedido. Espera un minuto antes de reintentar (máximo 10 por día).');
  try {localStorage.setItem(purchaseKey,id);}catch{/* order remains in memory */}
  return id;
}
export function checkoutUrl(value?:string):string|null {
  try{const u=new URL(value||'');return u.protocol==='https:'&&['www.mercadopago.com.mx','sandbox.mercadopago.com.mx','www.mercadopago.com','sandbox.mercadopago.com'].includes(u.hostname)&&!u.username?u.href:null;}catch{return null;}
}
