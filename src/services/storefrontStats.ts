const project = import.meta.env.VITE_FIREBASE_PROJECT_ID;
type StorefrontStats = {titlesFound:number|null;booksReviewed:number|null;sellersConsulted:number|null;availableTitles:number|null;booksShipped:number|null};
const lifetime=15*60_000;
const key='lbm:public-counts:v2:'+project+':'+(import.meta.env.DEV?'local':'public');
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
const sanitize=(data:StorefrontStats)=>({titlesFound:count(data.titlesFound),booksReviewed:count(data.booksReviewed),
  sellersConsulted:count(data.sellersConsulted),availableTitles:count(data.availableTitles),booksShipped:count(data.booksShipped)});
let cached: {value:StorefrontStats;until:number} | undefined;
try{
  const item=JSON.parse(localStorage.getItem(key)||'null');
  if(item?.value&&item.until>Date.now()&&item.until<=Date.now()+lifetime)cached={value:sanitize(item.value),until:item.until};
}catch{ /* Private browsing */ }
let pending: Promise<StorefrontStats> | undefined;
export function getStorefrontStats():Promise<StorefrontStats> {
  if(cached && cached.until>Date.now())return Promise.resolve(cached.value);
  pending??=(async()=>{
    const configResponse=await fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!configResponse.ok)throw new Error('No se pudo consultar el contador.');
    const config=await configResponse.json(),base=new URL(config.apiBase);
    if(config.projectId!==project||base.protocol!=='https:'||!base.hostname.endsWith('.workers.dev')||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('Configuración del contador inválida.');
    let data;
    try{
      const response=await fetch((import.meta.env.DEV?'/search-api':base.origin)+'/storefront/stats',{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw new Error('No se pudo consultar el contador.');
      data=await response.json();
      if(import.meta.env.DEV && !Object.values(sanitize(data)).some(v=>v!==null))throw new Error('Sin métricas en el sandbox.');
    }catch(error){
      if(!import.meta.env.DEV)throw error;
      data=await (await fetch('/local-catalog/stats')).json();
    }
    const value=sanitize(data);
    if(Object.values(value).some(v=>v!==null)){
      cached={value,until:Date.now()+lifetime};
      try{localStorage.setItem(key,JSON.stringify(cached));}catch{ /* Use the in-memory value */ }
    }
    return value;
  })().finally(()=>{pending=undefined;});
  return pending;
}
