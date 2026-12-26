import {useEffect,useRef,useState} from 'react';
import {worldSearchResults} from './services/worldSearch';
import {searchTrackingLink,subscribeWorldSearch,takeSearchNotice,worldSearchStatus,cachedStatus,watchSearches} from './services/worldSearch';
import type {QueuedSearch,SearchAccess,WorldSearch} from './services/worldSearch';
import type {Book} from './types';
import {enableSearchPush} from './services/searchPush';
import {WorldSearchJourney} from './WorldSearchJourney';
import {getCatalogRecommendations} from './services/catalogRepository';
import {bookPath} from './services/bookRoutes';
import {contactLink} from './services/paymentInstructions';
import {WhatsAppIcon} from './WhatsAppIcon';
import {WorldSearchList} from './WorldSearchList';
const labels={pendiente:'Solicitud guardada',iniciando:'Preparando búsqueda',en_proceso:'Buscando en librerías del mundo',terminado:'Búsqueda concluida',revision:'Sin ejemplares confirmados',error:'Requiere atención',cancelado:'Solicitud cancelada'};
export function WorldSearchStatus({access,initial,onBooks}:{access:SearchAccess;initial?:QueuedSearch|null;onBooks?:(books:Book[],query:string)=>void}){
  const [row,setRow]=useState<WorldSearch|null>(()=>cachedStatus(access)||initial||null),[error,setError]=useState(''),[phone,setPhone]=useState(''),[consent,setConsent]=useState(false),[saving,setSaving]=useState(false),[copied,setCopied]=useState(false),[pushBusy,setPushBusy]=useState(false),[pushEnabled,setPushEnabled]=useState(false),[noticeOpen,setNoticeOpen]=useState(false),[recommendations,setRecommendations]=useState<Book[]>([]);
  const noticeDialog=useRef<HTMLDialogElement>(null);
  const bookCallback=useRef(onBooks);bookCallback.current=onBooks;const shown=useRef<string|null>(null);
  const watcher=useRef<ReturnType<typeof watchSearches>|null>(null);
  const [refreshing,setRefreshing]=useState(false);
  const [resultError,setResultError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{if(takeSearchNotice(access.requestId))setNoticeOpen(true);},[access.requestId]);
  useEffect(()=>{if(!noticeOpen)return;const dialog=noticeDialog.current,previous=document.activeElement as HTMLElement|null;dialog?.showModal();return()=>{dialog?.close();previous?.focus();};},[noticeOpen]);
  const waiting=!!row&&['pendiente','iniciando','en_proceso'].includes(row.status);
  useEffect(()=>{if(!waiting)return;let live=true;getCatalogRecommendations('').then(books=>{if(live)setRecommendations(books);}).catch(()=>{});return()=>{live=false;};},[waiting,access.requestId]);
  useEffect(()=>{
    const watch=watchSearches({current:access,onRow:next=>{setRow(next);setError('');},onError:cause=>setError(cause.message)});
    watcher.current=watch;
    return watch.stop;
  },[access.requestId,access.token]);
  const resultKey=row?.resultIds?.join(',');
  useEffect(()=>{
    if(!row||resultKey===undefined||shown.current===resultKey)return;
    let live=true;
    const query=row.query;
    async function load(){
      try{
        const {books}=resultKey?await worldSearchResults(access):{books:[]};
        if(!live)return;
        shown.current=resultKey!;setResultError('');bookCallback.current?.(books,query);
      }catch(cause){if(live)setResultError((cause as Error).message);}
    }
    function start(){
      if(document.visibilityState==='hidden')return;
      document.removeEventListener('visibilitychange',start);
      void load();
    }
    document.addEventListener('visibilitychange',start);
    start();
    return()=>{live=false;document.removeEventListener('visibilitychange',start);};
  },[access.requestId,access.token,resultKey,attempt,row?.query]);
  async function refresh(){
    setRefreshing(true);
    try{setRow(await worldSearchStatus(access));setError('');setAttempt(n=>n+1);}
    catch(cause){setError((cause as Error).message);}
    finally{setRefreshing(false);watcher.current?.schedule();}
  }
  async function save(event:React.FormEvent){event.preventDefault();setSaving(true);setError('');try{setRow(await subscribeWorldSearch(access,phone,consent));watcher.current?.schedule();setPhone('');setNoticeOpen(false);}catch(cause){setError((cause as Error).message);}finally{setSaving(false);}}
  async function notify(){setPushBusy(true);setError('');try{await enableSearchPush(access);setPushEnabled(true);setNoticeOpen(false);}catch(cause){setError((cause as Error).message);}finally{setPushBusy(false);}}
  async function copyLink(){try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(link);setCopied(true);}catch{setError('Selecciona el enlace para copiarlo.');}}
  const link=searchTrackingLink(access);
  return <section className="world-status" aria-label="Seguimiento privado de búsqueda" data-analytics-area="deep_search">
    <p className="eyebrow">Buscamos más allá del catálogo</p><h2>{row?labels[row.status]:'Consultando tu solicitud…'}</h2>{row&&<>
      <strong className="world-status-title">{row.query}</strong>
      {['pendiente','iniciando','en_proceso'].includes(row.status)?<p>{row.status==='pendiente'?'Recibimos tu solicitud y la guardamos en la cola.':row.status==='iniciando'?'Estamos preparando tu búsqueda.':'Hemos comenzado a buscar tu libro en todo el mundo.'} Esta operación puede tardar algunas horas. Puedes volver en cualquier momento y consultar tu avance. También puedes guardar el enlace de tu búsqueda.</p>:<p role="status">{row.status==='revision'?'Por ahora no encontramos libros con precio y envío confirmados. Guarda tu enlace para consultar si aparece una opción.':row.message||labels[row.status]}</p>}
      {row.status==='pendiente'&&<div className="world-queue" aria-live="polite"><div className="world-queue-intro"><div><div className="world-queue-heading"><span className="world-queue-icon" aria-hidden="true">✦</span><div><strong>{typeof row.queueAhead==='number'?(row.queueAhead>0?`${row.queueAhead} ${row.queueAhead===1?'búsqueda':'búsquedas'} delante de la tuya`:'0 búsquedas delante de la tuya · Tu búsqueda es la siguiente en la cola'):'Calculando cuántas búsquedas hay delante de la tuya…'}</strong><small>{typeof row.queueAhead==='number'?'Atendemos primero las solicitudes más antiguas. Tu posición avanzará cuando terminen las anteriores.':'Conservamos tu solicitud y te mostraremos el avance aquí.'}</small></div></div><p className="world-queue-librarian">En unos momentos uno de nuestros bibliotecarios atenderá tu petición.</p><p className="world-queue-reminder">Activa las notificaciones aquí o déjanos tu WhatsApp y, en cuanto tengamos respuesta, te avisaremos.</p><button type="button" onClick={()=>setNoticeOpen(true)}>Elegir cómo recibir el aviso</button></div><img src="/images/bibliotecaria-busqueda.webp" width="1200" height="800" alt="Bibliotecaria buscando un libro entre estantes y en una computadora" loading="lazy"/></div><div className="world-queue-track" aria-hidden="true"><i/><i/><i/><i/><i/></div><ol className="world-queue-steps"><li className="done">Solicitud guardada</li><li className="current">En unos momentos uno de nuestros bibliotecarios atenderá tu petición</li><li>Búsqueda en curso</li></ol></div>}
      <progress max={100} value={row.progress||0} aria-label="Fuentes consultadas"/><small>{row.progress||0}% de fuentes consultadas</small>
      {['iniciando','en_proceso'].includes(row.status)&&<WorldSearchJourney/>}
      {row.status==='terminado'&&row.outcome==='not_found'&&<p>Concluimos la consulta sin coincidencias. Puedes preguntarnos por otra edición o idioma.</p>}
    </>}
    {waiting&&<section className="world-waiting-books" aria-labelledby="world-waiting-books-title"><div><p className="eyebrow">Para seguir explorando</p><h3 id="world-waiting-books-title">Mientras esperas, te recomendamos algo…</h3><p>Estos libros del catálogo pueden acompañarte mientras atendemos tu solicitud.</p></div>{recommendations.length>0&&<div className="world-waiting-grid">{recommendations.map(book=><a key={book.id} href={bookPath(book.id)} className="world-waiting-book"><span className="world-waiting-cover">LBM{book.imageUrl&&<img src={book.imageUrl} alt={`Portada de ${book.title}`} loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>}</span><strong>{book.title}</strong><small>{book.author}</small><span>Ver libro ↗</span></a>)}</div>}<a className="world-waiting-catalog" href="/#catalogo">Explorar todo el catálogo →</a></section>}
    {row&&['terminado','revision'].includes(row.status)&&<div className="world-search-help"><div><strong>¿No encontraste lo que buscabas?</strong><p>Cuéntanos qué edición, idioma o detalle necesitas y seguimos buscando contigo.</p></div><a href={contactLink(`Hola, busqué «${row.query}» en su librería y quisiera ayuda para encontrar el ejemplar que necesito.`)} target="_blank" rel="noreferrer"><WhatsAppIcon/> Mándanos un WhatsApp ↗</a></div>}
    <div className="world-search-list-actions"><button type="button" disabled={refreshing} onClick={()=>void refresh()}>{refreshing?'Actualizando…':'Actualizar esta búsqueda'}</button></div>
    {resultError&&<p role="alert">{resultError} <button type="button" onClick={()=>setAttempt(n=>n+1)}>Reintentar resultados</button></p>}
    <div className="world-status-link"><label>Tu enlace privado de seguimiento<input readOnly value={link} onFocus={event=>event.target.select()}/></label><button type="button" onClick={()=>void copyLink()}>{copied?'Enlace copiado':'Copiar enlace'}</button></div>
    <p className="world-privacy">Guárdalo para volver desde cualquier dispositivo. Quien tenga este enlace puede consultar esta búsqueda; no muestra tu teléfono ni otros datos de contacto.</p>
    <div className="world-push"><button type="button" disabled={pushBusy||pushEnabled} onClick={()=>void notify()}>{pushEnabled?'🔔 Aviso activado':pushBusy?'Activando aviso…':'🔔 Avisarme cuando termine la búsqueda'}</button><small>Con tu permiso, recibirás un aviso de esta búsqueda en este dispositivo. En iPhone, agrega la tienda a la pantalla de inicio.</small></div>
    {row?.contactRegistered?<p role="status">WhatsApp registrado para avisarte sobre esta consulta. No se usará para promociones.</p>:<details><summary>Recibir un aviso por WhatsApp (opcional)</summary><form onSubmit={save} className="world-contact"><label>Tu WhatsApp<input type="tel" autoComplete="tel" value={phone} onChange={event=>setPhone(event.target.value)} required maxLength={20}/></label><label className="world-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)} required/>Autorizo un aviso sobre el resultado de esta búsqueda. No autorizo promociones.</label><button disabled={saving}>{saving?'Guardando…':'Registrar WhatsApp'}</button></form></details>}
    {error&&!noticeOpen&&<p role="alert">{error}</p>}
    <WorldSearchList current={access} currentRow={row}/>
    {noticeOpen&&<dialog ref={noticeDialog} className="world-notice-dialog" aria-labelledby="world-notice-title" onCancel={event=>{event.preventDefault();setNoticeOpen(false);}} onClick={event=>{if(event.target===event.currentTarget)setNoticeOpen(false);}}><p className="eyebrow">Sigue tu búsqueda</p><h2 id="world-notice-title">Te avisamos cuando encontremos una respuesta</h2><p>Te recomendamos activar las notificaciones en este dispositivo. También puedes dejar tu WhatsApp para que la librería te avise cuando termine la búsqueda.</p><div className="world-notice-options"><div><h3>Notificación en este dispositivo</h3><p>Recibe un aviso relacionado con esta búsqueda cuando esté lista.</p><button type="button" disabled={pushBusy||pushEnabled} onClick={()=>void notify()}>{pushEnabled?'Aviso activado':pushBusy?'Activando…':'Activar notificaciones'}</button></div><div><h3>Mensaje por WhatsApp</h3>{row?.contactRegistered?<p>Ya registraste tu WhatsApp para esta consulta.</p>:<form className="world-contact" onSubmit={save}><label>Tu WhatsApp<input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={event=>setPhone(event.target.value)} required maxLength={20} placeholder="10 dígitos o código de país"/></label><label className="world-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)} required/>Autorizo un aviso sobre esta búsqueda. No recibiré promociones.</label><button type="submit" disabled={saving}>{saving?'Guardando…':'Registrar WhatsApp'}</button></form>}</div></div><p className="world-notice-private">También puedes guardar tu enlace privado de seguimiento. Los avisos son opcionales.</p>{error&&<p role="alert">{error}</p>}<button type="button" className="world-notice-later" onClick={()=>setNoticeOpen(false)}>Ahora no</button></dialog>}
  </section>;
}
