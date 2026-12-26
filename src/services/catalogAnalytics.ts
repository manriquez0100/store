import {identity} from './deepSearch';
import {analyticsScope,developerSessionToken} from './developerAnalytics';
const project=import.meta.env.VITE_FIREBASE_PROJECT_ID;
let endpoint:Promise<string>|undefined;
async function analyticsEndpoint(){
  if(import.meta.env.DEV)return '/search-api';
  endpoint??=fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async r=>{
    if(!r.ok)throw new Error('Sin servicio de estadísticas');
    const config=await r.json(),url=new URL(config.apiBase);
    if(config.projectId!==project||url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Servicio de estadísticas inválido');
    return url.origin;
  }).catch(error=>{endpoint=undefined;throw error;});
  return endpoint;
}
export async function postCatalogAnalytics(path:'/catalog/events'|'/catalog/activity',data:unknown){
  const scope=analyticsScope();
  if(!scope)return true;
  const [base,session]=await Promise.all([analyticsEndpoint(),identity()]);
  const body=JSON.stringify(scope==='developer'?{...(data as object),scope,developerSession:developerSessionToken()}:data);
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.idToken},body,signal:AbortSignal.timeout(8000),keepalive:true});
      if(response.ok)return true;
      if(response.status<500)return false;
    }catch{/* The same IDs make a retry safe after a lost response. */}
  }
  return false;
}
export function trackCatalogEvent(event:{kind:'view';bookId:string}|{kind:'search';query:string;origin?:'catalog'|'deep';outcome?:'accepted'|'rejected'}){
  if(!analyticsScope())return;
  const eventId=crypto.randomUUID();
  void (async()=>{
    await postCatalogAnalytics('/catalog/events',{...event,eventId});
  })().catch(()=>{/* Analytics must never block a search or a book page. */});
}
