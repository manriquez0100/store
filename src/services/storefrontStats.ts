const project = import.meta.env.VITE_FIREBASE_PROJECT_ID;
type StorefrontStats = {titlesFound:number|null;booksReviewed:number|null;sellersConsulted:number|null;availableTitles:number|null;booksShipped:number|null};
let cached: {value:StorefrontStats;until:number} | undefined;
let pending: Promise<StorefrontStats> | undefined;
export function getStorefrontStats():Promise<StorefrontStats> {
  if(cached && cached.until>Date.now())return Promise.resolve(cached.value);
  pending??=(async()=>{
    const configResponse=await fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!configResponse.ok)throw new Error('No se pudo consultar el contador.');
    const config=await configResponse.json(),base=new URL(config.apiBase);
    if(config.projectId!==project||base.protocol!=='https:'||!base.hostname.endsWith('.workers.dev')||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('Configuración del contador inválida.');
    const response=await fetch((import.meta.env.DEV?'/search-api':base.origin)+'/storefront/stats',{cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error('No se pudo consultar el contador.');
    const data=await response.json();
    const count=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
    const value={titlesFound:count(data.titlesFound),booksReviewed:count(data.booksReviewed),sellersConsulted:count(data.sellersConsulted),availableTitles:count(data.availableTitles),booksShipped:count(data.booksShipped)};cached={value,until:Date.now()+60000};return value;
  })().finally(()=>{pending=undefined;});
  return pending;
}
