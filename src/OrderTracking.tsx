import {Policies} from './Trust';
import { useEffect, useRef, useState } from 'react';
import { contactLink, WHATSAPP_NUMBER } from './services/paymentInstructions';
import { mexicoToday, orderProgress } from './services/orderProgress';
import { orderTrackingLink } from './services/orderTrackingLink';
import './orderTracking.css';

type ProgressOrder={folio:string;bookTitle:string;quantity?:number;imageUrl?:string;customerName?:string;customerLabel:string;status:'preparando'|'en_envio'|'entregado';estimatedArrival:string;soldOn:string;deliveredAt?:string};
const stages=[['preparando','Preparando'],['en_envio','En envío'],['entregado','Entregado']] as const;
function date(value?:string){if(!value)return 'Por confirmar';return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric'}).format(new Date(value.length===10?value+'T12:00:00':value));}
function TrackingCover({order}:{order:ProgressOrder}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[order.imageUrl]);
  return <div className="tracking-cover">{order.imageUrl&&!failed?<img src={order.imageUrl} alt={'Portada de '+order.bookTitle} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<span role="img" aria-label={'Portada no disponible de '+order.bookTitle}>LBM<small>Tu próxima lectura</small></span>}</div>;
}
export function OrderTracking({onClose,initialFolio}:{onClose:()=>void;initialFolio?:string}){
  const dialog=useRef<HTMLDialogElement>(null),autoSearched=useRef(''),[query,setQuery]=useState(initialFolio||''),[orders,setOrders]=useState<ProgressOrder[]>([]),[searched,setSearched]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[more,setMore]=useState(false),[today,setToday]=useState(mexicoToday),[copiedFolio,setCopiedFolio]=useState(''),[copyFailed,setCopyFailed]=useState('');
  useEffect(()=>{dialog.current?.showModal();},[]);
  useEffect(()=>{const timer=setInterval(()=>setToday(mexicoToday()),60_000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{if(initialFolio&&autoSearched.current!==initialFolio){autoSearched.current=initialFolio;void lookup(initialFolio);}},[initialFolio]);
  async function lookup(term:string){
    setBusy(true);setError('');setOrders([]);setSearched(false);
    try{
      const cfgResponse=await fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!cfgResponse.ok)throw new Error('No se pudo conectar con el seguimiento.');
      const config=await cfgResponse.json(),url=new URL(config.apiBase);
      if(config.projectId!==import.meta.env.VITE_FIREBASE_PROJECT_ID||url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('El seguimiento no está disponible en este momento.');
      const r=await fetch(url.origin+'/tracking/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:term.trim()}),signal:AbortSignal.timeout(25000)});const data=await r.json();if(!r.ok)throw new Error(data.detail||'No se pudo consultar el avance.');
      setOrders(data.orders);setMore(data.more===true);setSearched(true);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function copyLink(folio:string){
    try{await navigator.clipboard.writeText(orderTrackingLink(folio,location.origin));setCopiedFolio(folio);setCopyFailed('');}
    catch{setCopiedFolio('');setCopyFailed(folio);}
  }
  return <dialog className="tracking-dialog" aria-label="Consultar avance de mi pedido" ref={dialog} onCancel={onClose}>
    <header><div><p className="eyebrow">Los libros de la buena memoria</p><h2>Tu libro está en camino a una nueva historia.</h2></div><button type="button" onClick={onClose} aria-label="Cerrar seguimiento">×</button></header>
    <div className="tracking-body"><h3>Consultar avance de mi pedido</h3><p>Escribe tu nombre completo, el título del libro que compraste o tu folio. Las fechas de llegada son estimadas.</p>
      <form onSubmit={e=>{e.preventDefault();void lookup(query);}}><label htmlFor="tracking-query">Nombre, libro comprado o folio</label><div className="tracking-search"><input id="tracking-query" required minLength={3} maxLength={300} autoComplete="off" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ej. nombre completo o título del libro"/><button disabled={busy}>{busy?'Consultando…':'Consultar avance'}</button></div></form>
      {busy&&<p role="status">Consultando el avance de tu pedido…</p>}{error&&<p role="alert" className="tracking-error">{error}</p>}
      {searched&&!orders.length&&<p role="status">No encontramos información con esos datos. Prueba con tu nombre completo, el título completo o el folio.</p>}
      <div aria-live="polite">{orders.map(order=>{const current=stages.findIndex(([id])=>id===order.status),progress=orderProgress(order,today);return <article className="tracking-result" key={order.folio}><div className="tracking-result-book"><TrackingCover order={order}/><div className="tracking-result-book-info"><div className="tracking-result-heading"><span>{order.folio}</span></div><h3>{order.bookTitle} ×{order.quantity||1}</h3><p className="tracking-customer">Cliente: <strong>{order.customerName||order.customerLabel}</strong></p><p>Ejemplares: <strong>{order.quantity||1}</strong></p></div></div>
        <ol aria-label="Avance del pedido">{stages.map(([id,label],index)=><li key={id} className={index<=current?'is-reached':''} aria-current={index===current?'step':undefined}><span aria-hidden="true">{index<current?'✓':index+1}</span>{label}</li>)}</ol>
        <div className="tracking-progress"><div className="tracking-progress-heading"><span>Avance estimado</span><strong>{Math.round(progress.percent)} %</strong></div><div className="tracking-progress-track" role="progressbar" aria-label={'Avance estimado del pedido '+order.folio} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)}><span className="tracking-progress-fill" style={{width:`${progress.percent}%`}}/></div><p className="tracking-progress-message">{progress.message}</p><small>La barra refleja el tiempo estimado y la etapa registrada; el envío se confirma por separado.</small></div>
        <p className="tracking-arrival">{order.status==='entregado'?<>Entregado{order.deliveredAt?' el '+date(order.deliveredAt):''}.</>:<>Llegada estimada a tu domicilio: <strong>{date(order.estimatedArrival)}</strong></>}</p>
        <div className="tracking-share"><label htmlFor={'tracking-link-'+order.folio}>Enlace de seguimiento de este pedido</label><div><input id={'tracking-link-'+order.folio} value={orderTrackingLink(order.folio,location.origin)} readOnly onFocus={e=>e.target.select()}/><button type="button" onClick={()=>void copyLink(order.folio)}>{copiedFolio===order.folio?'Enlace copiado':'Copiar enlace'}</button></div><small role="status">{copyFailed===order.folio?'No se pudo copiar automáticamente. Selecciona el enlace y cópialo.':'Compártelo solo con quien deba consultar este pedido; el enlace muestra el nombre y avance registrados.'}</small></div>
        {order.status==='entregado'&&<p>¿Recibiste bien tu libro? <a href={contactLink('Hola, sobre mi pedido '+order.folio+'…')} target="_blank" rel="noreferrer">Habla con nosotros</a> o, si quieres, <a href="https://www.facebook.com/100064161546206" target="_blank" rel="noreferrer">comparte tu experiencia</a>.</p>}</article>;})}</div>
      {more&&<p>Hay más coincidencias. Escribe el título completo o tu folio para encontrar tu pedido.</p>}
      <aside className="tracking-help"><h3>¿No encuentras tu información?</h3><p>Llámanos o mándanos un mensaje con tu nombre y el libro que compraste. Te ayudamos a revisar el avance.</p><div><a href={'tel:+'+WHATSAPP_NUMBER}>Llámanos</a><a href={contactLink('Hola, quisiera consultar el avance de mi pedido. '+(query.trim()?'Mis datos de búsqueda: '+query.trim()+'.':''))} target="_blank" rel="noreferrer">Mándanos un mensaje ↗</a></div></aside>
      <Policies/><p className="tracking-privacy">Mostramos el nombre registrado para identificar tu pedido. Tu domicilio, teléfono e información de pago permanecen privados.</p>
    </div>
  </dialog>;
}
