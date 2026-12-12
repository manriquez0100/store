import {identity} from './deepSearch';
const project=import.meta.env.VITE_FIREBASE_PROJECT_ID;
let endpoint:Promise<string>|undefined;
async function analyticsEndpoint(){
  endpoint??=fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async r=>{
    if(!r.ok)throw new Error('Sin servicio de estadísticas');
    const config=await r.json(),url=new URL(config.apiBase);
    if(config.projectId!==project||url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Servicio de estadísticas inválido');
    return url.origin+'/catalog/events';
  }).catch(error=>{endpoint=undefined;throw error;});
  return endpoint;
}
export function trackCatalogEvent(event:{kind:'view';bookId:string}|{kind:'search';query:string}){
  const eventId=crypto.randomUUID();
  void (async()=>{
    const [url,session]=await Promise.all([analyticsEndpoint(),identity()]);
    const body=JSON.stringify({...event,eventId});
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.idToken},body,signal:AbortSignal.timeout(8000),keepalive:true});
        if(response.ok||response.status<500)return;
      }catch{/* Retry once with the same event ID; never delay catalog results. */}
    }
  })().catch(()=>{/* Analytics must never block a search or a book page. */});
}
