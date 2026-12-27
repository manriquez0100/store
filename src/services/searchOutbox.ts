import {getCatalogPage} from './catalogRepository';
import {queueWorldSearch,readSavedWorldSearch,searchTrackingLink} from './worldSearch';

const prefix='lbm:pending-quote:v1:';
export const changeEvent='lbm:pending-quotes';
type Intent='catalog'|'world';
export type LocalQuote={query:string;intent:Intent;id:string;created:number;next:number;tries:number;ready?:'catalog'|'world';error?:string};
const key=(query:string)=>prefix+query.trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function changed(){window.dispatchEvent(new Event(changeEvent));}
function read(query:string):LocalQuote|undefined{
  try{return JSON.parse(localStorage.getItem(key(query))||'null')||undefined;}catch{return;}
}
function put(item:LocalQuote,silent=false){
  try{localStorage.setItem(key(item.query),JSON.stringify(item));if(!silent)changed();return true;}catch{return false;}
}
export function localQuotes(){
  const items:LocalQuote[]=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(!k?.startsWith(prefix))continue;
      const item=read(k.slice(prefix.length));
      if(item?.query&&item.id)items.push(item);
    }
  }catch{/* No local persistence available. */}
  return items.sort((a,b)=>a.created-b.created);
}
export function discardLocal(item:LocalQuote){
  if(read(item.query)?.id!==item.id)return;
  localStorage.removeItem(key(item.query));changed();
}
export function localLink(item:LocalQuote){
  if(item.ready==='catalog')return '/?'+new URLSearchParams({buscar:item.query});
  const access=readSavedWorldSearch(item.query);
  return item.ready==='world'&&access?searchTrackingLink(access):undefined;
}
function create(query:string,intent:Intent):LocalQuote{
  return {query,intent,id:crypto.randomUUID(),created:Date.now(),next:Date.now()+60_000,tries:0};
}
export function holdCatalog(query:string,silent=false){
  if(query.trim().length<3||query.length>200)return false;
  const previous=read(query);
  if(previous&&!previous.ready){if(!silent)changed();return true;}
  return put(create(query,'catalog'),silent);
}
export function clearCatalogIntent(query:string){
  const item=read(query);
  if(item?.intent==='catalog')discardLocal(item);
}
function defer(item:LocalQuote){
  item.next=Date.now()+Math.min(1800_000,60_000*2**Math.min(item.tries++,5));
  return put(item);
}
async function send(item:LocalQuote,recovery:boolean){
  const persisted=put(item,true);
  try{
    const result=await queueWorldSearch(item.query,item.id);
    if(read(item.query)?.id===item.id){
      if(recovery)put({...item,ready:'world'});
      else discardLocal(item);
    }
    return result;
  }catch(cause){
    const error=cause as Error & {status?:number;retryable?:boolean};
    if(persisted&&read(item.query)?.id===item.id){
      if(error.retryable||(!error.status&&error.retryable!==false)||error instanceof TypeError||['AbortError','TimeoutError'].includes(error.name)){
        if(defer(item))throw new Error('Guardamos tu consulta en este navegador. Se registrará cuando vuelva el servicio y tengas abierta la tienda.');
      }else if(recovery)put({...item,error:error.message});
      else discardLocal(item);
    }
    throw cause;
  }
}
export function submitQuote(query:string){
  const previous=read(query);
  const item=previous&&!previous.ready?previous:create(query,'world');
  item.intent='world';delete item.error;
  return send(item,false);
}
export async function recoverNext(){
  const item=localQuotes().find(x=>!x.ready&&!x.error&&x.next<=Date.now());
  if(!item)return;
  if(item.intent==='catalog'){
    try{
      const page=await getCatalogPage(1,item.query,0,true);
      if(read(item.query)?.id!==item.id)return;
      if(page.backup){defer(item);return;}
      if(page.total){put({...item,ready:'catalog'});return;}
      item.intent='world';
    }catch{if(read(item.query)?.id===item.id)defer(item);return;}
  }
  try{await send(item,true);}catch{/* The local record retains its retry deadline or error. */}
}
export function watchLocalQuotes(update:(items:LocalQuote[])=>void){
  let disposed=false,busy=false,timer:ReturnType<typeof setTimeout>|undefined;
  function schedule(){
    clearTimeout(timer);
    if(disposed)return;
    const items=localQuotes();
    update(items);
    if(busy||document.hidden||navigator.onLine===false)return;
    const due=Math.min(...items.filter(item=>!item.ready&&!item.error).map(item=>item.next));
    if(Number.isFinite(due))timer=setTimeout(run,Math.max(1000,due-Date.now()));
  }
  async function run(){
    if(disposed||document.hidden||busy)return;
    busy=true;
    try{
      if(navigator.locks)await navigator.locks.request(prefix,recoverNext);
      else await recoverNext();
    }finally{busy=false;schedule();}
  }
  for(const event of ['online','storage',changeEvent])window.addEventListener(event,schedule);
  document.addEventListener('visibilitychange',schedule);
  schedule();
  return ()=>{
    disposed=true;clearTimeout(timer);
    for(const event of ['online','storage',changeEvent])window.removeEventListener(event,schedule);
    document.removeEventListener('visibilitychange',schedule);
  };
}
