import { useEffect, useRef, useState } from 'react';
import { cancelDeepRequest, canRecoverDeepRequest, createDeepRequest, getDeepRequest, requestKey } from './services/deepSearch';
import type { DeepRequest } from './services/deepSearch';
import './deepSearch.css';

const labels = { pendiente: 'Pendiente', iniciando: 'Iniciando', en_proceso: 'En proceso', cancelado: 'Cancelado', terminado: 'Terminado', error: 'Requiere un reintento' };
const active = (row: DeepRequest | null) => !!row && ['pendiente', 'iniciando', 'en_proceso'].includes(row.status);

export function DeepSearchPanel({ query, onResults }: { query: string; onResults: (query: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(query);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [row, setRow] = useState<DeepRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [storageWarning, setStorageWarning] = useState(false);
  const onResultsRef = useRef(onResults); onResultsRef.current = onResults;
  useEffect(() => { if (!open) setTitle(query); }, [query, open]);
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (document.visibilityState === 'hidden') { timer = setTimeout(poll, 20000); return; }
      try {
        const next = await getDeepRequest();
        if (!live) return;
        setRow(next); setError('');
        if (!next) { try { localStorage.removeItem(requestKey); } catch { /* storage unavailable */ } }
        if (active(next)) timer = setTimeout(poll, next?.status === 'pendiente' ? 30000 : 15000);
      } catch (cause) { if (live) { setError((cause as Error).message); timer = setTimeout(poll, 30000); } }
    }
    let saved = false;
    try { saved = !!localStorage.getItem(requestKey); } catch { setStorageWarning(true); }
    if (saved || row) poll();
    return () => { live = false; clearTimeout(timer); };
  }, [row?.requestId, row?.cancelRequested]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const next = await createDeepRequest(title, phone, consent);
      setRow(next); setOpen(false); setPhone(''); setConsent(false);
      setStorageWarning(!canRecoverDeepRequest());
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="deep-search" aria-label="Búsqueda a profundidad">
    <div className="deep-search-intro"><div><p className="eyebrow">Buscamos más allá del catálogo</p><h3>Los libros difíciles merecen otra búsqueda.</h3><p>Rastreamos librerías de México y del mundo. Puede tardar varios minutos y comenzará cuando nuestro servicio esté disponible.</p></div><button type="button" className="primary-link" onClick={() => { setOpen(!open); setTitle(query || row?.query || ''); }} aria-expanded={open}>{active(row) ? 'Ver mi búsqueda' : 'Búsqueda a profundidad'} <span aria-hidden="true">↗</span></button></div>
    {open && !active(row) && <form className="deep-search-form" onSubmit={submit}>
      <label>Título, autor o edición que buscas<input value={title} onChange={e => setTitle(e.target.value)} minLength={3} maxLength={200} required autoComplete="off" /></label>
      <label>WhatsApp opcional<input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={24} placeholder="10 dígitos o código de país" autoComplete="tel" /></label>
      <label className="deep-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />Autorizo que la librería me contacte por WhatsApp únicamente sobre esta búsqueda. Mi número no será público.</label>
      <p>El aviso por WhatsApp lo prepara personalmente la librería. No es inmediato ni se envía automáticamente.</p>
      <button className="primary-link" disabled={busy}>{busy ? 'Guardando solicitud…' : 'Solicitar búsqueda'}</button>
    </form>}
    {row && <div className="deep-search-state" role="status"><div><strong>{labels[row.status]} · {row.query}</strong><span>{Math.min(100, Math.max(0, row.progress || 0))}% de las librerías revisadas</span></div>{active(row) && <progress value={row.progress || 0} max={100} aria-label="Librerías revisadas" />}<p>{row.status === 'pendiente' ? 'Solicitud guardada. Comenzaremos cuando nuestro servicio esté disponible.' : row.status === 'en_proceso' ? 'Buscando alrededor del mundo.' : row.message || 'Preparando tu búsqueda.'}</p>{Object.keys((row as DeepRequest & { failures?: object }).failures || {}).length > 0 && <p>Algunas librerías no pudieron consultarse. Los resultados pueden ser parciales.</p>}{active(row) && <button type="button" disabled={busy || row.cancelRequested} onClick={async () => { setBusy(true); setError(''); try { await cancelDeepRequest(); setRow(current => current ? { ...current, cancelRequested: true } : current); } catch (cause) { setError((cause as Error).message); } finally { setBusy(false); } }}>{row.cancelRequested ? 'Cancelación solicitada' : 'Cancelar búsqueda'}</button>}{row.status === 'terminado' && <button type="button" className="primary-link" onClick={() => onResultsRef.current(row.query)}>Ver resultados actualizados →</button>}
      <small>{storageWarning ? 'El navegador no permite guardar tu sesión. Mantén esta página abierta para conservar el acceso al avance.' : 'Puedes cerrar la página y volver desde este mismo navegador: conservaremos tu solicitud mientras no borres sus datos.'}{row.whatsappConsent ? ' También autorizaste un aviso manual por WhatsApp.' : ''}</small>
    </div>}
    {error && <p className="deep-error" role="alert">{error}</p>}
  </section>;
}
