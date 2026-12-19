import type {Book} from '../types';
import {identity} from './deepSearch';
import {trackCatalogEvent} from './catalogAnalytics';
import {trackStoreAction} from './storeActivity';
import {saveWorldSearchAccess} from './worldSearchHistory';
export {readSavedWorldSearches,saveWorldSearchAccess} from './worldSearchHistory';
export type {SavedWorldSearch} from './worldSearchHistory';
export type WorldSearch={requestId:string;query:string;status:'pendiente'|'iniciando'|'en_proceso'|'terminado'|'revision'|'error'|'cancelado';progress:number;queueAhead?:number|null;message?:string;resultIds:string[];outcome?:'found'|'not_found'|'review';contactRegistered?:boolean;notificationStatus?:string};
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
  if(!response.ok)throw new Error(result.detail||'No pudimos consultar la búsqueda. Tu solicitud guardada conserva su lugar.');return result;
}
export function queueWorldSearch(query:string):Promise<QueuedSearch>{
  query=query.trim().replace(/\s+/g,' ');const key=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(pending.has(key))return pending.get(key)!;
  const promise=(async()=>{
    const storageKey='world-search-attempt:'+key;let attemptId='';
    try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&Date.now()-saved.at<86400000)attemptId=saved.attemptId;}catch{/* An accepted request still returns a portable link. */}
    if(!/^[a-f0-9-]{36}$/.test(attemptId))attemptId=crypto.randomUUID();
    try{localStorage.setItem(storageKey,JSON.stringify({attemptId,at:Date.now()}));}catch{/* Storage is optional. */}
    try{
      const row=await post<QueuedSearch>('/search/requests',{query,attemptId},true);
      try{localStorage.setItem(savedKey(query),JSON.stringify(row));}catch{/* The private link remains portable without browser storage. */}
      saveWorldSearchAccess(row);
      pendingNotices.add(row.requestId);
      try{sessionStorage.setItem(noticeKey(row.requestId),'1');}catch{/* This tab can still show the prompt. */}
      trackCatalogEvent({kind:'search',query,origin:'deep',outcome:'accepted'});trackStoreAction('deep_search_requested',{query});return row;
    }catch(error){trackCatalogEvent({kind:'search',query,origin:'deep',outcome:'rejected'});trackStoreAction('deep_search_blocked',{query,reason:'unknown'});throw error;}
  })().finally(()=>pending.delete(key));pending.set(key,promise);return promise;
}
export function searchTrackingLink(access:SearchAccess){const url=new URL('/mi-busqueda/',location.origin);url.hash=new URLSearchParams({id:access.requestId,token:access.token}).toString();return url.href;}
export function readSearchAccess():SearchAccess|null{const params=new URLSearchParams(location.hash.slice(1)),requestId=params.get('id')||'',token=params.get('token')||'';return /^[a-f0-9-]{36}$/.test(requestId)&&/^[a-f0-9]{64}$/.test(token)?{requestId,token}:null;}
const credentials=(access:SearchAccess)=>({requestId:access.requestId,token:access.token});
export const worldSearchStatus=(access:SearchAccess)=>post<WorldSearch>('/search/status',credentials(access));
export const subscribeWorldSearch=(access:SearchAccess,phone:string,consent:boolean)=>post<WorldSearch>('/search/contact',{...credentials(access),phone,consent});
export const subscribeWorldPush=(access:SearchAccess,pushToken:string)=>post<WorldSearch>('/search/push',{...credentials(access),pushToken,consent:true});

export const worldSearchResults=(access:SearchAccess)=>post<{books:Book[]}>('/search/results',credentials(access));
