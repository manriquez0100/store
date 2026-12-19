import {useEffect,useRef,useState} from 'react';
import {worldSearchResults} from './services/worldSearch';
import {searchTrackingLink,subscribeWorldSearch,worldSearchStatus} from './services/worldSearch';
import type {QueuedSearch,SearchAccess,WorldSearch} from './services/worldSearch';
import type {Book} from './types';
import {enableSearchPush} from './services/searchPush';
import {WorldSearchJourney} from './WorldSearchJourney';
const labels={pendiente:'Solicitud guardada',iniciando:'Preparando búsqueda',en_proceso:'Buscando en librerías del mundo',terminado:'Búsqueda concluida',revision:'Sin ejemplares confirmados',error:'Requiere atención',cancelado:'Solicitud cancelada'};
export function WorldSearchStatus({access,initial,onBooks}:{access:SearchAccess;initial?:QueuedSearch|null;onBooks?:(books:Book[],query:string)=>void}){
  const [row,setRow]=useState<WorldSearch|null>(initial||null),[error,setError]=useState(''),[phone,setPhone]=useState(''),[consent,setConsent]=useState(false),[saving,setSaving]=useState(false),[copied,setCopied]=useState(false),[pushBusy,setPushBusy]=useState(false),[pushEnabled,setPushEnabled]=useState(false);
  const bookCallback=useRef(onBooks);bookCallback.current=onBooks;const shown=useRef<string|null>(null);
  useEffect(()=>{setRow(initial||null);shown.current=null;setError('');},[access.requestId]);
  useEffect(()=>{
    let live=true,timer:ReturnType<typeof setTimeout>;
    async function poll(){
      if(document.visibilityState==='hidden'){timer=setTimeout(poll,30000);return;}
      try{
        const next=await worldSearchStatus(access);if(!live)return;setRow(next);setError('');
        const ids=next.resultIds||[],key=ids.join(',');
        if(key!==shown.current){const {books}=ids.length?await worldSearchResults(access):{books:[]};if(!live)return;shown.current=key;bookCallback.current?.(books,next.query);}
        if(['pendiente','iniciando','en_proceso','revision'].includes(next.status))timer=setTimeout(poll,next.status==='en_proceso'?8000:30000);
      }catch(cause){if(live){setError((cause as Error).message);timer=setTimeout(poll,30000);}}
    }
    void poll();return()=>{live=false;clearTimeout(timer);};
  },[access.requestId,access.token]);
  async function save(event:React.FormEvent){event.preventDefault();setSaving(true);setError('');try{setRow(await subscribeWorldSearch(access,phone,consent));setPhone('');}catch(cause){setError((cause as Error).message);}finally{setSaving(false);}}
  async function notify(){setPushBusy(true);setError('');try{await enableSearchPush(access);setPushEnabled(true);}catch(cause){setError((cause as Error).message);}finally{setPushBusy(false);}}
  async function copyLink(){try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(link);setCopied(true);}catch{setError('Selecciona el enlace para copiarlo.');}}
  const link=searchTrackingLink(access);
  return <section className="world-status" aria-label="Seguimiento privado de búsqueda" data-analytics-area="deep_search">
    <p className="eyebrow">Buscamos más allá del catálogo</p><h2>{row?labels[row.status]:'Consultando tu solicitud…'}</h2>{row&&<>
      <strong className="world-status-title">{row.query}</strong>
      {['pendiente','iniciando','en_proceso'].includes(row.status)?<p>{row.status==='pendiente'?'Recibimos tu solicitud y guardamos tu lugar en la fila.':row.status==='iniciando'?'Estamos preparando tu búsqueda.':'Hemos comenzado a buscar tu libro en todo el mundo.'} Esta operación puede tardar algunas horas. Puedes volver en cualquier momento y consultar tu avance. También puedes guardar el enlace de tu búsqueda.</p>:<p role="status">{row.status==='revision'?'Por ahora no encontramos libros con precio y envío confirmados. Guarda tu enlace para consultar si aparece una opción.':row.message||labels[row.status]}</p>}
      {row.status==='pendiente'&&<div className="world-queue" aria-live="polite"><div className="world-queue-heading"><span className="world-queue-icon" aria-hidden="true">✦</span><div><strong>{typeof row.queueAhead==='number'?(row.queueAhead>0?`${row.queueAhead} ${row.queueAhead===1?'búsqueda':'búsquedas'} antes que la tuya`:'Eres la siguiente búsqueda en la fila'):'Tu búsqueda espera un turno'}</strong><small>{typeof row.queueAhead==='number'?'Esta posición usa solicitudes reales y puede cambiar cuando se liberan los scrapers.':'Cuando un scraper esté libre, tu solicitud avanzará automáticamente.'}</small></div></div><div className="world-queue-track" aria-hidden="true"><i/><i/><i/><i/><i/></div><ol className="world-queue-steps"><li className="done">Solicitud guardada</li><li className="current">En espera de un scraper libre</li><li>Búsqueda en curso</li></ol></div>}
      <progress max={100} value={row.progress||0} aria-label="Fuentes consultadas"/><small>{row.progress||0}% de fuentes consultadas</small>
      {['iniciando','en_proceso'].includes(row.status)&&<WorldSearchJourney/>}
      {row.status==='terminado'&&row.outcome==='not_found'&&<p>Concluimos la consulta sin coincidencias. Puedes preguntarnos por otra edición o idioma.</p>}
    </>}
    <div className="world-status-link"><label>Tu enlace privado de seguimiento<input readOnly value={link} onFocus={event=>event.target.select()}/></label><button type="button" onClick={()=>void copyLink()}>{copied?'Enlace copiado':'Copiar enlace'}</button></div>
    <p className="world-privacy">Guárdalo para volver desde cualquier dispositivo. Quien tenga este enlace puede consultar esta búsqueda; no muestra tu teléfono ni otros datos de contacto.</p>
    <div className="world-push"><button type="button" disabled={pushBusy||pushEnabled} onClick={()=>void notify()}>{pushEnabled?'🔔 Aviso activado':pushBusy?'Activando aviso…':'🔔 Avisarme cuando termine la búsqueda'}</button><small>Con tu permiso, recibirás un aviso de esta búsqueda en este dispositivo. En iPhone, agrega la tienda a la pantalla de inicio.</small></div>
    {row?.contactRegistered?<p role="status">WhatsApp registrado para avisarte sobre esta consulta. No se usará para promociones.</p>:<details><summary>Recibir un aviso por WhatsApp (opcional)</summary><form onSubmit={save} className="world-contact"><label>Tu WhatsApp<input type="tel" autoComplete="tel" value={phone} onChange={event=>setPhone(event.target.value)} required maxLength={20}/></label><label className="world-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)} required/>Autorizo un aviso sobre el resultado de esta búsqueda. No autorizo promociones.</label><button disabled={saving}>{saving?'Guardando…':'Registrar WhatsApp'}</button></form></details>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
