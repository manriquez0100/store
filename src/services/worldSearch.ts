import type {Book} from '../types';
import {identity} from './deepSearch';
import {trackCatalogEvent} from './catalogAnalytics';
import {trackStoreAction} from './storeActivity';
import {readSavedWorldSearches,saveWorldSearchAccess} from './worldSearchHistory';
export {readSavedWorldSearches,saveWorldSearchAccess} from './worldSearchHistory';
export type {SavedWorldSearch} from './worldSearchHistory';
export type WorldSearch={updatedAt?:string;requestId:string;query:string;status:'pendiente'|'iniciando'|'en_proceso'|'terminado'|'revision'|'error'|'cancelado';progress:number;queueAhead?:number|null;message?:string;resultIds:string[];outcome?:'found'|'not_found'|'review';contactRegistered?:boolean;notificationStatus?:string};
export type SearchAccess={requestId:string;token:string};
export type QueuedSearch=WorldSearch&SearchAccess;
const savedKey=(query:string)=>'world-search-access:'+query.trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const noticeKey=(requestId:string)=>'world-search-notice:'+requestId;
const pendingNotices=new Set<string>();
export function takeSearchNotice(requestId:string):boolean{
  const inMemory=pendingNotices.delete(requestId);
  try{const key=noticeKey(requestId),saved=sessionStorage.getItem(key)==='1';sessionStorage.removeItem(key);return saved||inMemory;}catch{return inMemory;}
}
export function readSavedWorldSearch(query:string):QueuedSearch|null{
  if(!query.trim())return null;
  try{const row=JSON.parse(localStorage.getItem(savedKey(query))||'null');return row&&/^[a-f0-9-]{36}$/.test(row.requestId)&&/^[a-f0-9]{64}$/.test(row.token)?row:null;}catch{return null;}
}
const pending=new Map<string,Promise<QueuedSearch>>();
let api:Promise<string>|undefined;
async function endpoint(){
  if(import.meta.env.DEV)return '/search-api';
  api??=fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async response=>{
    const config=await response.json(),url=new URL(config.apiBase);
    if(!response.ok||config.projectId!==import.meta.env.VITE_FIREBASE_PROJECT_ID||url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.pathname!=='/'||url.search||url.hash||url.username||url.password)throw new Error('El servicio de búsquedas no está configurado.');
    return url.origin;
  }).catch(error=>{api=undefined;throw error;});return api;
}
async function post<T>(path:string,body:unknown,authenticated=false):Promise<T>{
  const url=await endpoint(),session=authenticated?await identity():null;
  const response=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.idToken}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000),cache:'no-store'});
  const result=await response.json().catch(()=>({}));
  if(response.status===429&&path!=='/search/requests')throw Object.assign(new Error("Demasiadas consultas. Espera unos minutos antes de actualizar."),{status:429});
  if(!response.ok)throw Object.assign(new Error(result.detail||'No pudimos consultar la búsqueda. Tu solicitud guardada conserva su lugar.'),{
    status:response.status,retryable:response.status>=500||result.retryable===true||
      (response.status===429&&!/tus .*búsquedas|ventana de 24|consultas seguidas/i.test(result.detail||'')&&result.retryable!==false)
  });
  return result;
}
export function queueWorldSearch(query:string,localAttempt?:string):Promise<QueuedSearch>{
  query=query.trim().replace(/\s+/g,' ');const key=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(pending.has(key))return pending.get(key)!;
  const promise=(async()=>{
    const storageKey='world-search-attempt:'+key;let attemptId='';
    try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&Date.now()-saved.at<86400000)attemptId=saved.attemptId;}catch{/* An accepted request still returns a portable link. */}
    if(localAttempt)attemptId=localAttempt;
    if(!/^[a-f0-9-]{36}$/.test(attemptId))attemptId=crypto.randomUUID();
    try{localStorage.setItem(storageKey,JSON.stringify({attemptId,at:Date.now()}));}catch{/* Storage is optional. */}
    try{
      const row=await post<QueuedSearch>('/search/requests',{query,attemptId},true);
      try{localStorage.setItem(savedKey(query),JSON.stringify(row));}catch{/* The private link remains portable without browser storage. */}
      remember(row,row);
      pendingNotices.add(row.requestId);
      try{sessionStorage.setItem(noticeKey(row.requestId),'1');}catch{/* This tab can still show the prompt. */}
      trackCatalogEvent({kind:'search',query,origin:'deep',outcome:'accepted'});trackStoreAction('deep_search_requested',{query});return row;
    }catch(error){trackCatalogEvent({kind:'search',query,origin:'deep',outcome:'rejected'});trackStoreAction('deep_search_blocked',{query,reason:'unknown'});throw error;}
  })().finally(()=>pending.delete(key));pending.set(key,promise);return promise;
}
export function searchTrackingLink(access:SearchAccess){const url=new URL('/mi-busqueda/',location.origin);url.hash=new URLSearchParams({id:access.requestId,token:access.token}).toString();return url.href;}
export function readSearchAccess():SearchAccess|null{const params=new URLSearchParams(location.hash.slice(1)),requestId=params.get('id')||'',token=params.get('token')||'';return /^[a-f0-9-]{36}$/.test(requestId)&&/^[a-f0-9]{64}$/.test(token)?{requestId,token}:null;}
const credentials=(access:SearchAccess)=>({requestId:access.requestId,token:access.token});

export const cancelWorldSearch=(access:SearchAccess)=>post<WorldSearch>('/search/cancel',credentials(access)).then(row=>remember(access,row));
export const subscribeWorldSearch=(access:SearchAccess,phone:string,consent:boolean)=>post<WorldSearch>('/search/contact',{...credentials(access),phone,consent}).then(row=>remember(access,row));
export const subscribeWorldPush=(access:SearchAccess,pushToken:string)=>post<WorldSearch>('/search/push',{...credentials(access),pushToken,consent:true});

export const worldSearchResults=(access:SearchAccess)=>post<{books:Book[]}>('/search/results',credentials(access));


const historyInterval=300_000;
const inFlight=new Map<string,{token:string;promise:Promise<WorldSearch>}>();
const snapshots=new Map<string,QueuedSearch & {lastCheckedAt:number}>();
const retryAfter=new Map<string,number>();
let blockedUntil=0,backoff=0;
const throttleKey='world-search-throttle:v1';
try{
  const saved=JSON.parse(localStorage.getItem(throttleKey)||'null');
  if(saved?.until>Date.now()){blockedUntil=saved.until;backoff=saved.delay;}
}catch{/* Storage is optional. */}

function remember(access:SearchAccess,row:WorldSearch){
  if(row.requestId!==access.requestId)throw new Error('La solicitud recibida no corresponde al enlace.');
  const prior=snapshots.get(access.requestId);
  if(prior?.token===access.token&&prior.updatedAt&&row.updatedAt&&Date.parse(prior.updatedAt)>Date.parse(row.updatedAt)){
    prior.lastCheckedAt=Date.now();
    return prior;
  }
  const entry={...row,...credentials(access),lastCheckedAt:Date.now()};
  snapshots.set(entry.requestId,entry);
  saveWorldSearchAccess(entry);
  return row;
}
export function cachedStatus(access:SearchAccess){
  const local=snapshots.get(access.requestId);
  const saved=readSavedWorldSearches().find(x=>x.requestId===access.requestId&&x.token===access.token);
  const entry=local?.token===access.token&&local.lastCheckedAt>=(saved?.lastCheckedAt||0)?local:saved;
  return entry?.status?entry as QueuedSearch & {lastCheckedAt?:number}:undefined;
}
export function worldSearchStatus(access:SearchAccess):Promise<WorldSearch>{
  const {requestId,token}=access;
  const current=inFlight.get(requestId);
  if(current)return current.token===token?current.promise:Promise.reject(new Error('Comprueba tu enlace privado.'));
  if(document.visibilityState==='hidden'||Date.now()<blockedUntil)
    return Promise.reject(new Error('Espera unos minutos antes de actualizar.'));
  const previous=cachedStatus(access)?.lastCheckedAt;
  async function request(){
    // A second tab may have completed this same check while we waited for the lock.
    const latest=cachedStatus(access);
    if(latest?.lastCheckedAt&&latest.lastCheckedAt!==previous)return latest;
    if(document.visibilityState==='hidden'||Date.now()<blockedUntil)throw new Error('Espera antes de actualizar.');
    return post<WorldSearch>('/search/status',credentials(access)).then(row=>{
      if(Date.now()>=blockedUntil)backoff=0;
      retryAfter.delete(requestId);
      return remember(access,row);
    });
  }
  const operation=typeof navigator!=='undefined'&&navigator.locks
    ?navigator.locks.request('world-search:'+requestId,request):request();
  const promise=operation.catch(error=>{
    if(error.status===429&&Date.now()>=blockedUntil){
      backoff=Math.min(1_800_000,Math.max(120_000,backoff*2));
      blockedUntil=Date.now()+backoff;
      try{localStorage.setItem(throttleKey,JSON.stringify({until:blockedUntil,delay:backoff}));}catch{/* In-memory cooldown. */}
    }
    retryAfter.set(requestId,Date.now()+60_000);
    throw error;
  }).finally(()=>inFlight.delete(requestId));
  inFlight.set(requestId,{token,promise});
  return promise;
}

function dueAt(row:{requestId:string;status?:WorldSearch['status'];lastCheckedAt?:number},history=false){
  if(row.status&&!['pendiente','iniciando','en_proceso'].includes(row.status))return Infinity;
  const interval=history?historyInterval:row.status==='en_proceso'?60_000:120_000;
  return Math.max(blockedUntil,retryAfter.get(row.requestId)||0,row.lastCheckedAt?row.lastCheckedAt+interval:0);
}

// One timer per view. Re-evaluate the saved deadlines when the tab or list returns.
export function watchSearches(options:{
  current?:SearchAccess; exclude?:string; section?:HTMLElement;
  onHistory?:()=>void; onRow:(row:WorldSearch)=>void; onError:(error:Error,id:string)=>void;
}){
  const {current,section}=options;
  let visible=!section,disposed=false,busy=false,nextBatch=0;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const enabled=()=>!disposed&&visible&&document.visibilityState!=='hidden';
  const observer=section&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting;
    schedule();
  }):null;
  if(observer&&section)observer.observe(section);
  else visible=true;

  function candidates(){
    if(current)return [{access:current,due:dueAt(cachedStatus(current)||current)}];
    return readSavedWorldSearches().filter(item=>item.requestId!==options.exclude)
      .map(item=>{
        const recent=snapshots.get(item.requestId);
        const row=recent?.token===item.token&&recent.lastCheckedAt>(item.lastCheckedAt||0)?recent:item;
        return {access:item,due:dueAt(row,true),checked:row.lastCheckedAt||0};
      }).filter(item=>Number.isFinite(item.due)).sort((a,b)=>a.due-b.due||a.checked-b.checked);
  }
  function schedule(){
    clearTimeout(timer);
    if(busy||!enabled())return;
    const due=Math.max(nextBatch,candidates()[0]?.due??Infinity);
    if(Number.isFinite(due))timer=setTimeout(run,Math.max(0,due-Date.now()));
  }
  async function run(){
    if(!enabled()||busy)return;
    busy=true;
    try{
      const batch=candidates().filter(x=>x.due<=Date.now()).slice(0,10);

      for(const {access} of batch){
        if(!enabled()||Date.now()<blockedUntil)break;
        if(dueAt(cachedStatus(access)||access,!current)>Date.now())continue;
        try{
          const row=await worldSearchStatus(access);
          if(!disposed)options.onRow(row);
        }catch(error){if(!disposed)options.onError(error as Error,access.requestId);}
      }
      if(!current&&batch.length)nextBatch=Date.now()+historyInterval;
    }finally{busy=false;schedule();}
  }
  function sync(event:StorageEvent){
    if(event.key!=='world-search-list:v1')return;
    if(current){
      const row=cachedStatus(current);
      if(row)options.onRow(row);
    }else options.onHistory?.();
    schedule();
  }
  if(typeof window!=='undefined')window.addEventListener('storage',sync);
  document.addEventListener('visibilitychange',schedule);
  schedule();
  return {schedule,stop(){
    disposed=true;clearTimeout(timer);observer?.disconnect();
    if(typeof window!=='undefined')window.removeEventListener('storage',sync);
    document.removeEventListener('visibilitychange',schedule);
  }};
}
