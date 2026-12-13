import { WorldSearchPrompt } from './WorldSearchPrompt';
import { WorldSearchIcon } from './WorldSearchIcon';
import { useEffect, useRef, useState } from 'react';
import { cancelDeepRequest, canRecoverDeepRequest, createDeepRequest, deepSearchQuota, DEEP_SEARCH_DAILY_LIMIT, getDeepRequest, requestKey } from './services/deepSearch';
import type { DeepRequest } from './services/deepSearch';
import './deepSearch.css';

const labels = { pendiente: 'Pendiente', iniciando: 'Iniciando', en_proceso: 'En proceso', cancelado: 'Cancelado', terminado: 'Terminado', error: 'Requiere un reintento' };
const active = (row: DeepRequest | null) => !!row && ['pendiente', 'iniciando', 'en_proceso'].includes(row.status);
const places = [
  ['Ciudad de México', 'Ciudad de México', 'México'],
  ['Madrid', 'Comunidad de Madrid', 'España'],
  ['Buenos Aires', 'Ciudad Autónoma', 'Argentina'],
  ['Nueva York', 'Estado de Nueva York', 'Estados Unidos'],
  ['A Coruña', 'Galicia', 'España'],
];

export function DeepSearchProgress({ row }: { row: DeepRequest }) {
  const progress = Math.min(100, Math.max(0, Number.isFinite(row.progress) ? row.progress! : 0));
  const searching = ['iniciando', 'en_proceso'].includes(row.status) && !row.cancelRequested;
  const waiting = row.status === 'pendiente';
  const message = row.cancelRequested && active(row)
    ? 'Cancelación solicitada. Esperando la confirmación del servicio.'
    : waiting ? 'Solicitud guardada. Comenzaremos cuando nuestro servicio esté disponible.'
      : row.status === 'en_proceso' ? 'Buscando alrededor del mundo.'
        : row.message || 'Preparando tu búsqueda.';
  return <div className={`deep-search-progress${searching ? ' is-searching' : ''}`}>
    <div className="deep-progress-heading" role="status" aria-live="polite" aria-atomic="true">
      <div><span className="deep-status-label">{labels[row.status]}</span><strong>{row.query}</strong></div>
      <span className="deep-progress-number">{progress}<small>%</small><span>del recorrido revisado</span></span>
    </div>
    <div className="deep-progress-track" role="progressbar" aria-label="Avance de la búsqueda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={`${progress}% del recorrido revisado`}>
      <span className="deep-progress-fill" style={{ width: `${progress}%` }} />
    </div>
    <ol className="deep-progress-steps" aria-label="Etapas de la búsqueda">
      <li className="is-reached">Solicitud guardada</li>
      <li className={!waiting ? 'is-reached' : ''}>Exploración</li>
      <li className={row.status === 'terminado' ? 'is-reached' : ''}>Resultados</li>
    </ol>
    <p className="deep-progress-message" role="status">{message}</p>
    {searching && <div className="deep-world-journey" aria-hidden="true">
      <div className="deep-world-mark"><svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="19" /><ellipse cx="24" cy="24" rx="9" ry="19" /><path d="M5 24h38M9 13h30M9 35h30" /></svg><span /></div>
      <div className="deep-journey-content"><span className="deep-journey-caption">El mundo de los libros</span>
        <div className="deep-places-window"><div className="deep-places-reel">{[...places, places[0]].map(([city, region, country], index) => <div className="deep-place" key={`${city}-${index}`}><strong>{city}</strong><span>{region} <i>·</i> {country}</span></div>)}</div></div>
      </div>
      <span className="deep-journey-dots"><i /><i /><i /></span>
    </div>}
  </div>;
}

export function DeepSearchPanel({ query, onResults, openRequest, onOpened, initialRequest, onStarted }: { query: string; onResults: (row: DeepRequest) => void; openRequest?:{id:string;query:string}|null;onOpened?:()=>void;initialRequest?:DeepRequest|null;onStarted?:(row:DeepRequest)=>void }) {
  const section=useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(query);
  const [confirming,setConfirming]=useState(false);
  const [row, setRow] = useState<DeepRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [readError,setReadError]=useState('');
  const [storageWarning, setStorageWarning] = useState(false);
  const onResultsRef = useRef(onResults); onResultsRef.current = onResults;
  const shownResults = useRef('');
  useEffect(() => {
    if(!row?.requestId)return;
    const key=row.requestId+':'+(row.resultIds||[]).join(',')+':'+row.status;
    if(shownResults.current===key)return;
    shownResults.current=key;
    if(row.resultIds?.length||row.status==='terminado')onResultsRef.current(row);
  }, [row?.status, row?.requestId, row?.resultIds?.join(',')]);
  useEffect(()=>{if(initialRequest)setRow(initialRequest);},[initialRequest?.requestId]);
  useEffect(()=>{
    if(!openRequest)return;
    setTitle(openRequest.query.slice(0,200));setOpen(!active(row));
    const frame=requestAnimationFrame(()=>{
      const element=section.current;if(!element)return;
      element.style.scrollMarginTop=`${(document.querySelector('.store-header')?.getBoundingClientRect().height||0)+12}px`;
      element.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
      (element.querySelector<HTMLInputElement>('input')||element).focus({preventScroll:true});onOpened?.();
    });
    return()=>cancelAnimationFrame(frame);
  },[openRequest?.id]);
  useEffect(() => { if (!open) setTitle(query); }, [query, open]);
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (document.visibilityState === 'hidden') { timer = setTimeout(poll, 20000); return; }
      try {
        const next = await getDeepRequest();
        if (!live) return;
        setRow(next); setReadError('');
        if (!next) { try { localStorage.removeItem(requestKey); } catch { /* storage unavailable */ } }
        if (active(next)) timer = setTimeout(poll, next?.status === 'pendiente' ? 30000 : 5000);
      } catch (cause) { if (live) { setReadError((cause as Error).message); timer = setTimeout(poll, 30000); } }
    }
    let saved = false;
    try { saved = !!localStorage.getItem(requestKey); } catch { setStorageWarning(true); }
    if (saved || row) poll();
    return () => { live = false; clearTimeout(timer); };
  }, [row?.requestId, row?.cancelRequested]);
  async function submit(phone:string,consent:boolean) {
    setBusy(true); setError('');
    try {
      const next = await createDeepRequest(title, phone, consent);
      onStarted?.(next);
      setRow(next); setOpen(false); setConfirming(false);
      setStorageWarning(!canRecoverDeepRequest());
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <section ref={section} id="world-search-panel" tabIndex={-1} className="deep-search" aria-label="Búsqueda en librerías del mundo">
    <div className="deep-search-intro" data-analytics-area="deep_search"><div><p className="eyebrow">Buscamos más allá del catálogo</p><h3>Los libros difíciles merecen otra búsqueda.</h3><p>Rastreamos librerías de México y del mundo. Puede tardar varios minutos y comenzará cuando nuestro servicio esté disponible.</p></div><button type="button" className="primary-link" data-analytics="deep_search_open" onClick={() => { setOpen(!open); setTitle(query || row?.query || ''); }} aria-expanded={open}><WorldSearchIcon/>{active(row) ? 'Ver mi búsqueda' : 'Buscar en librerías del mundo'} <span aria-hidden="true">↗</span></button></div>
    {open && !active(row) && <form className="deep-search-form" onSubmit={event=>{event.preventDefault();setError('');setConfirming(true);}}>
      <label>Título, autor o edición que buscas<input value={title} onChange={e => setTitle(e.target.value)} minLength={3} maxLength={200} required autoComplete="off" /></label>
      <button className="primary-link" disabled={busy}>{busy ? 'Guardando solicitud…' : 'Solicitar búsqueda'}</button>
    </form>}
    {row && <div className="deep-search-state"><DeepSearchProgress row={row} />{Object.keys(row.failures || {}).length > 0 && <p>Algunas librerías no pudieron consultarse. Los resultados pueden ser parciales.</p>}{active(row) && <button type="button" data-analytics="deep_search_cancel" disabled={busy || row.cancelRequested} onClick={async () => { setBusy(true); setError(''); try { await cancelDeepRequest(); setRow(current => current ? { ...current, cancelRequested: true } : current); } catch (cause) { setError((cause as Error).message); } finally { setBusy(false); } }}>{row.cancelRequested ? 'Cancelación solicitada' : 'Cancelar búsqueda'}</button>}{row.status === 'terminado' && <p>Los resultados de esta búsqueda se cargan automáticamente en el catálogo.</p>}
      <small>{storageWarning ? 'El navegador no permite guardar tu sesión. Mantén esta página abierta para conservar el acceso al avance.' : 'Puedes cerrar la página y volver desde este mismo navegador: conservaremos tu solicitud mientras no borres sus datos.'}{row.whatsappConsent ? ' Te avisaremos personalmente por WhatsApp cuando retomemos la búsqueda y al terminar.' : ''}</small>
    </div>}
    {row&&!active(row)&&<p className={deepSearchQuota(row).remaining?'deep-quota':'deep-error'} role="status">{deepSearchQuota(row).remaining?`Te quedan ${deepSearchQuota(row).remaining} de ${DEEP_SEARCH_DAILY_LIMIT} búsquedas en esta ventana de 24 horas.`:`Agotaste las ${DEEP_SEARCH_DAILY_LIMIT} búsquedas. Podrás volver a buscar el ${new Date(deepSearchQuota(row).resetAt!).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}, hora del centro de México.`}</p>}
    {confirming&&<WorldSearchPrompt query={title} busy={busy} error={error} onClose={()=>setConfirming(false)} onConfirm={(phone,consent)=>void submit(phone,consent)}/>}
    {(error||readError) && <p className="deep-error" role="alert">{error||readError}</p>}
  </section>;
}
