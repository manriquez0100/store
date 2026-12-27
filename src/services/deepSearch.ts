export type DeepRequest = {
  id: string; requestId: string; query: string;
  status: 'pendiente' | 'iniciando' | 'en_proceso' | 'cancelado' | 'terminado' | 'error';
  progress?: number; message?: string; cancelRequested?: boolean; resultIds?: string[];
  whatsapp?: string; whatsappConsent?: boolean; quotaAt?: string; requestCount?: number; createdAt?: string;
  failures?: Record<string, string>;
};
type Identity = { idToken: string; refreshToken: string; localId: string; expiresAt: number };
const project = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const identityKey = `deep-search-identity:${project}`;
export const requestKey = `deep-search-request:${project}`;
export function canRecoverDeepRequest() {
  try { return !!localStorage.getItem(identityKey) && !!localStorage.getItem(requestKey); } catch { return false; }
}
let config: Promise<{ apiKey: string; projectId: string }> | undefined;
let signingIn: Promise<Identity> | undefined;
let currentIdentity: Identity | undefined;

async function configuration() {
  config ??= fetch('/firebase-config.json', { cache: 'no-store' }).then(async r => {
    if (!r.ok) throw new Error('El servicio de búsqueda aún no está configurado.');
    const value = await r.json();
    if (value.projectId !== project || !value.apiKey) throw new Error('La configuración de búsqueda no coincide con el catálogo.');
    return value;
  }).catch(error => { config = undefined; throw error; });
  return config;
}

export async function identity(): Promise<Identity> {
  if (!currentIdentity) { try { currentIdentity = JSON.parse(localStorage.getItem(identityKey) || 'null') || undefined; } catch { /* storage unavailable */ } }
  if (currentIdentity && currentIdentity.expiresAt > Date.now() + 60000) return currentIdentity;
  if (signingIn) return signingIn;
  signingIn = (async () => {
    const { apiKey } = await configuration();
    const saved = currentIdentity;
    const response = await fetch(saved ? `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}` : `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': saved ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: saved ? new URLSearchParams({ grant_type: 'refresh_token', refresh_token: saved.refreshToken }) : JSON.stringify({ returnSecureToken: true }),
    });
    const value = await response.json();
    if (!response.ok) throw new Error('No pudimos identificar tu sesión de búsqueda. Reintenta más tarde.');
    const next = saved ? { idToken: value.id_token, refreshToken: value.refresh_token, localId: value.user_id, expiresAt: Date.now() + Number(value.expires_in) * 1000 } : { idToken: value.idToken, refreshToken: value.refreshToken, localId: value.localId, expiresAt: Date.now() + Number(value.expiresIn) * 1000 };
    currentIdentity = next;
    try { localStorage.setItem(identityKey, JSON.stringify(next)); } catch { /* this session still works */ }
    return next;
  })();
  try { return await signingIn; } finally { signingIn = undefined; }
}

export const DEEP_SEARCH_DAILY_LIMIT=50;
export function deepSearchQuota(previous:DeepRequest|null, clock=Date.now()) {
  const resetAt=Date.parse(previous?.quotaAt||'')+86400000;
  const sameWindow=Number.isFinite(resetAt)&&clock<resetAt;
  const remaining=sameWindow?Math.max(0,DEEP_SEARCH_DAILY_LIMIT-Number(previous?.requestCount||0)):DEEP_SEARCH_DAILY_LIMIT;
  const cooldownSeconds=Math.max(0,Math.ceil((Date.parse(previous?.createdAt||'')+60000-clock)/1000))||0;
  return {remaining,resetAt:sameWindow?resetAt:null,cooldownSeconds};
}
export function normalizeWhatsApp(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+52${digits}`;
  if (!/^\d{10,15}$/.test(digits)) throw new Error('Escribe un WhatsApp de 10 dígitos o incluye el código de país.');
  return `+${digits}`;
}

function savedAccess(){
  try{
    const value=JSON.parse(localStorage.getItem(requestKey)||'null');
    return value?.requestId&&value?.token?{requestId:String(value.requestId),token:String(value.token)}:null;
  }catch{return null;}
}
function legacy(row:import('./worldSearch').WorldSearch):DeepRequest {
  return {...row,id:row.requestId,status:row.status==='revision'?'terminado':row.status,cancelRequested:row.status==='cancelado'};
}
export async function getDeepRequest(): Promise<DeepRequest | null> {
  const access=savedAccess();
  return access?legacy(await (await import('./worldSearch')).worldSearchStatus(access)):null;
}

type DeepSearchNotice={query:string;outcome:'accepted'|'rejected';reason?:string};
const requestObservers=new Set<(notice:DeepSearchNotice)=>void>();
export function observeDeepSearchRequests(listener:(notice:DeepSearchNotice)=>void){requestObservers.add(listener);return()=>{requestObservers.delete(listener);};}
export async function createDeepRequest(query:string,phone:string,consent:boolean):Promise<DeepRequest>{
  const title=query.trim().replace(/\s+/g,' ');
  const notify=(notice:DeepSearchNotice)=>{for(const listener of requestObservers)try{listener(notice);}catch{/* Tracking cannot affect the request. */}};
  try{const row=await performCreateDeepRequest(query,phone,consent);notify({query:row.query,outcome:'accepted'});return row;}
  catch(error){
    const message=String((error as Error).message||'');
    const reason=/\d+ búsquedas|diario|diarias|24 horas/i.test(message)?'quota':/minuto|segundos/i.test(message)?'cooldown':/curso|activa|capacidad/i.test(message)?'busy':/título|caracteres|teléfono|autoriza/i.test(message)?'validation':/fetch|network|conexión|Firebase/i.test(message)?'network':'unknown';
    if(title.length>=3&&title.length<=200)notify({query:title,outcome:'rejected',reason});
    throw error;
  }
}
async function performCreateDeepRequest(query: string, phone: string, consent: boolean): Promise<DeepRequest> {
  query=query.trim().replace(/\s+/g,' ');
  if(query.length<3||query.length>200)throw new Error('Escribe entre 3 y 200 caracteres.');
  const api=await import('./worldSearch');
  const number=normalizeWhatsApp(phone);
  if(number&&!consent)throw new Error('Autoriza el aviso por WhatsApp.');
  const row=await api.queueWorldSearch(query);
  try{localStorage.setItem(requestKey,JSON.stringify({requestId:row.requestId,token:row.token}));}catch{/* The private link remains valid. */}
  if(number)await api.subscribeWorldSearch(row,number,consent);
  return {...legacy(row),whatsapp:number,whatsappConsent:!!number&&consent};
}

export async function cancelDeepRequest(): Promise<void> {
  const access=savedAccess();
  if(access)await (await import('./worldSearch')).cancelWorldSearch(access);
}
