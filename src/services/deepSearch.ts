export type DeepRequest = {
  id: string; requestId: string; query: string;
  status: 'pendiente' | 'iniciando' | 'en_proceso' | 'cancelado' | 'terminado' | 'error';
  progress?: number; message?: string; cancelRequested?: boolean; resultIds?: string[];
  whatsapp?: string; whatsappConsent?: boolean; quotaAt?: string; requestCount?: number;
  failures?: Record<string, string>;
};
type Field = { stringValue?: string; booleanValue?: boolean; integerValue?: string; doubleValue?: number; timestampValue?: string; arrayValue?: { values?: Field[] } };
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

function decode(value: Field): unknown {
  if (value.arrayValue) return (value.arrayValue.values || []).map(decode);
  return value.stringValue ?? value.booleanValue ?? value.timestampValue ?? value.doubleValue ?? (value.integerValue !== undefined ? Number(value.integerValue) : undefined);
}
function encode(value: string | number | boolean): Field {
  return typeof value === 'boolean' ? { booleanValue: value } : typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value };
}
function base() { return `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`; }

export function normalizeWhatsApp(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+52${digits}`;
  if (!/^\d{10,15}$/.test(digits)) throw new Error('Escribe un WhatsApp de 10 dígitos o incluye el código de país.');
  return `+${digits}`;
}

export async function getDeepRequest(): Promise<DeepRequest | null> {
  const session = await identity();
  const response = await fetch(`${base()}/solicitudes_busqueda/${session.localId}`, { cache: 'no-store', headers: { Authorization: `Bearer ${session.idToken}` }, signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('No pudimos consultar el avance. Tu solicitud guardada seguirá pendiente.');
  const doc = await response.json();
  return { id: session.localId, ...Object.fromEntries(Object.entries(doc.fields as Record<string, Field>).map(([key, value]) => [key, decode(value)])) } as DeepRequest;
}

export async function createDeepRequest(query: string, phone: string, consent: boolean): Promise<DeepRequest> {
  query = query.trim().replace(/\s+/g, ' ');
  if (query.length < 3 || query.length > 200) throw new Error('Escribe un título de entre 3 y 200 caracteres.');
  const whatsapp = normalizeWhatsApp(phone);
  if (whatsapp && !consent) throw new Error('Autoriza el contacto por WhatsApp o deja el teléfono vacío.');
  const previous = await getDeepRequest();
  if (previous && ['pendiente', 'iniciando', 'en_proceso'].includes(previous.status)) return previous;
  const session = await identity();
  const sameWindow = previous?.quotaAt && Date.now() - Date.parse(previous.quotaAt) < 86400000;
  const fields: Record<string, Field> = Object.fromEntries(Object.entries({ ownerId: session.localId, requestId: crypto.randomUUID(), query, status: 'pendiente', whatsapp, whatsappConsent: !!whatsapp && consent, cancelRequested: false, requestCount: sameWindow ? (previous.requestCount || 1) + 1 : 1 }).map(([key, value]) => [key, encode(value)]));
  const transforms = ['createdAt', 'updatedAt', ...(!sameWindow ? ['quotaAt'] : [])].map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' }));
  if (sameWindow) fields.quotaAt = { timestampValue: previous!.quotaAt };
  const response = await fetch(`${base()}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.idToken}` }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ writes: [{ update: { name: `projects/${project}/databases/(default)/documents/solicitudes_busqueda/${session.localId}`, fields }, currentDocument: { exists: !!previous }, updateTransforms: transforms }] }) });
  if (!response.ok) throw new Error('No se pudo registrar la solicitud. Espera un minuto entre búsquedas; se permiten hasta 5 por día en este navegador.');
  try { localStorage.setItem(requestKey, 'active'); } catch { /* UI explains persistence */ }
  return (await getDeepRequest())!;
}

export async function cancelDeepRequest(): Promise<void> {
  const session = await identity();
  const response = await fetch(`${base()}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.idToken}` }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ writes: [{ update: { name: `projects/${project}/databases/(default)/documents/solicitudes_busqueda/${session.localId}`, fields: { cancelRequested: { booleanValue: true } } }, updateMask: { fieldPaths: ['cancelRequested'] }, updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: true } }] }) });
  if (!response.ok) throw new Error('No pudimos registrar la cancelación. Reintenta.');
}
