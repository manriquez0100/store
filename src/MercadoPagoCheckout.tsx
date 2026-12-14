import {Review,Receipt,Support,Contact} from './Trust';
import {trackStoreAction} from './services/storeActivity';
import { deliveryEstimate, mexicoDate } from './services/delivery';
import { formatMoney } from './services/money';
import { useEffect, useRef, useState } from 'react';
import type { Book } from './types';
import { checkoutUrl, clearPurchase, orderMatchesSelection, purchaseKey, purchaseStatus, requestPurchase } from './services/mercadoPago';
import type { Delivery, Purchase } from './services/mercadoPago';
import './mercadoPago.css';
import './affiliates.css';
import { lookupAffiliate } from './services/affiliates';
import {usePriceClock} from './ChristmasOffers';
import {applyPromotion} from './services/promotionPrice';
import type { Affiliate } from './services/affiliates';

const empty:Delivery={name:'',email:'',phone:'',street:'',number:'',interior:'',neighborhood:'',city:'',state:'',postalCode:'',references:'',country:'MX',consent:false};
export function MercadoPagoCheckout({books,onClose}:{books:Book[];onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [customer,setCustomer]=useState(empty);
  const [orderId,setOrderId]=useState(()=>books.length?'':new URLSearchParams(location.search).get('pedido')||'');
  const now=usePriceClock();if(!orderId)books=books.map(book=>applyPromotion(book,now));
  const [order,setOrder]=useState<Purchase|null>(null);
  const [recovering,setRecovering]=useState(false);
  const [message,setMessage]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const [located,setLocated]=useState(false);
  const [affiliateCode,setAffiliateCode]=useState('');
  const [affiliate,setAffiliate]=useState<Affiliate|null>(null);
  const [affiliateBusy,setAffiliateBusy]=useState(false);
  const [affiliateError,setAffiliateError]=useState('');
  async function validateAffiliate(){
    setAffiliateBusy(true);setAffiliate(null);setAffiliateError('');
    try{setAffiliate(await lookupAffiliate(affiliateCode));}
    catch(cause){setAffiliateError((cause as Error).message);}
    finally{setAffiliateBusy(false);}
  }
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{ref.current?.showModal();},[]);
  useEffect(()=>{
    if(!orderId)return;
    let live=true;let timer:ReturnType<typeof setTimeout>;
    async function poll(){try{const state=await purchaseStatus(orderId);if(!live)return;setOrder(state.order);setMessage(state.message||(state.order?'':'Preparando tu pago…'));setError('');if(state.status!=='error'&&(!state.order||!['approved','rejected','refunded','cancelled','charged_back','partially_refunded'].includes(state.order.paymentStatus)))timer=setTimeout(poll,15000);}catch(cause){if(live){setError((cause as Error).message);timer=setTimeout(poll,30000);}}}
    poll();return()=>{live=false;clearTimeout(timer);};
  },[orderId,refresh]);
  const change=(key:keyof Delivery,value:string|boolean)=>setCustomer(c=>({...c,[key]:value}));
  async function detect(){
    if(!navigator.geolocation){setError('Este navegador no permite detectar ubicación. Escribe tu dirección.');return;}
    setBusy(true);setError('');
    navigator.geolocation.getCurrentPosition(async position=>{
      try{
        // Only this user-triggered location is sent; never IP-based lookup or tracking.
        const params=new URLSearchParams({latitude:String(position.coords.latitude),longitude:String(position.coords.longitude),localityLanguage:'es'});
        const r=await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?'+params,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error();const d=await r.json();
        if(d.countryCode!=='MX')throw new Error('Por ahora enviamos únicamente dentro de México.');
        setCustomer(c=>({...c,city:c.city||d.city||d.locality||'',state:c.state||d.principalSubdivision||'',postalCode:c.postalCode||(/^\d{5}$/.test(d.postcode||'')?d.postcode:'')}));setLocated(true);
      }catch{setError('No pudimos completar la dirección. Escribe los datos manualmente.');}finally{setBusy(false);}
    },()=>{setError('No se obtuvo permiso o ubicación. Puedes escribir tu dirección.');setBusy(false);},{enableHighAccuracy:false,timeout:15000,maximumAge:60000});
  }
  async function submit(event:React.FormEvent){event.preventDefault();if(affiliateCode&&affiliate?.code!==affiliateCode){setAffiliateError('Valida tu código antes de preparar el pago, o quítalo para continuar sin código.');return;}setBusy(true);setError('');try{setOrder(null);setMessage('');setRecovering(false);const id=await requestPurchase(books,customer,affiliate?.code||'');setOrderId(id);trackStoreAction('checkout_requested',{orderId:id,method:'mercadopago',count:books.reduce((n,b)=>n+(b.quantity||1),0)});}catch(cause){trackStoreAction('checkout_error',{method:'mercadopago',reason:'unknown'});setError((cause as Error).message);}finally{setBusy(false);}}
  function recover(){try{const id=localStorage.getItem(purchaseKey);if(id){setOrder(null);setMessage('');setRecovering(true);setOrderId(id);}else setError('No hay un pedido guardado en este navegador.');}catch{setError('El navegador no permite recuperar pedidos.');}}
  const selectionMatches=!order||!books.length||recovering||orderMatchesSelection(order,books);
  const url=selectionMatches?checkoutUrl(order?.checkoutUrl):null;const approved=order?.paymentStatus==='approved';
  const readyOrders=useRef(new Set<string>());
  useEffect(()=>{if(orderId&&url&&order?.paymentStatus==='pending'&&Date.parse(order.expiresAt||'')>Date.now()&&!readyOrders.current.has(orderId)){readyOrders.current.add(orderId);trackStoreAction('checkout_ready',{orderId,method:'mercadopago'});}},[orderId,url,order]);
  return <dialog data-analytics-area="payment" className="mp-dialog" ref={ref} aria-label="Pago con Mercado Pago" onCancel={onClose}><div className="care-sticky"><header className="mp-dialog-header"><div><p className="eyebrow">Los libros de la buena memoria</p><h2>Finalizar compra</h2><p className="mp-header-note">Pago seguro con Mercado Pago</p></div><button type="button" onClick={onClose} aria-label="Cerrar pago">×</button></header>
    <Contact message="Hola, quisiera ayuda con mi pedido de Mercado Pago."/></div>
    {orderId?<section className="mp-order" role="status"><h3>{approved?'Pago confirmado':order?.paymentStatus==='rejected'?'Pago rechazado':'Tu pedido está en proceso'}</h3><p className="mp-order-reference">Pedido: <span>{orderId}</span></p><button type="button" onClick={() => setRefresh(v => v + 1)}>Actualizar estado del pedido</button>{order?.mode==='test'&&<strong className="mp-test">MODO DE PRUEBA · No es una compra real</strong>}<p>{message}</p>{!selectionMatches&&<p className="mp-error" role="alert">El pedido recuperado no corresponde a los libros seleccionados. Pulsa «Revisar otro pedido» para preparar la compra correcta.</p>}{order&&<><ul>{order.items.map(i=><li key={i.id}>{i.title} ×{i.quantity||1} · {formatMoney(i.unitCents*(i.quantity||1)/100)}<small>Llegada estimada: {deliveryEstimate(i.delivery,i.deliveryBaseDate||mexicoDate(new Date(order.createdAt||Date.now())))}</small></li>)}</ul><strong>Total confirmado: {formatMoney(order.totalCents/100)} MXN</strong><p>Estado del pago: {order.paymentStatus}. Envío: {({new:'Pedido recibido',preparing:'Preparando',shipped:'En camino',delivered:'Entregado'} as Record<string,string>)[order.fulfillmentStatus]||'Por confirmar'}.</p>{order.affiliate&&<p className="mp-affiliate-support">Con esta compra estás apoyando a <strong>{order.affiliate.name}</strong> · Código {order.affiliate.code}.</p>}{order.tracking&&<p>{order.carrier} · Guía {order.tracking}</p>}{!approved&&url&&Date.parse(order.expiresAt||'')>Date.now()&&order.paymentStatus==='pending'&&<a className="mp-pay" data-analytics="mp_continue" data-analytics-order={orderId} href={url}>Continuar en Mercado Pago →</a>}{approved&&order.mode==='live'&&<Receipt order={order}/>}
    {approved&&<p>Gracias. Prepararemos el envío y te contactaremos al teléfono registrado. Los libros pueden llegar en fechas diferentes.</p>}</>}<p>No tomamos como confirmación los parámetros de regreso de Mercado Pago: verificamos el pago con su servicio. Si la confirmación tarda, puedes volver desde este navegador.</p>{!approved&&<button type="button" onClick={()=>{clearPurchase();setOrderId('');setOrder(null);setMessage('');setError('');setRecovering(false);history.replaceState(null,'',location.pathname+location.hash);}}>Revisar otro pedido</button>}<Support/></section>:<form onSubmit={submit} className="mp-form"><Review books={books}/><p>Revisa la entrega y el importe. Preparar el pedido todavía no genera un cobro. Mercado Pago procesa tus datos de pago en su plataforma. Nunca te pediremos contraseñas, NIP ni códigos bancarios.</p><button type="button" onClick={recover}>Recuperar mi último pedido</button>
    <p className="mp-section-heading">Datos de contacto y entrega</p><div className="mp-fields">{([['name','Nombre completo','name'],['email','Correo electrónico','email'],['phone','Teléfono / WhatsApp','tel'],['street','Calle','address-line1'],['number','Número exterior','off'],['interior','Interior (opcional)','address-line2'],['neighborhood','Colonia','address-level3'],['city','Ciudad / municipio','address-level2'],['state','Estado','address-level1'],['postalCode','Código postal','postal-code'],['references','Referencias (opcional)','off']] as const).map(([key,label,auto])=><label key={key} className={`mp-field mp-field-${key}`}>{label}<input value={customer[key]} onChange={e=>change(key,e.target.value)} type={key==='email'?'email':key==='phone'?'tel':'text'} autoComplete={auto} minLength={key==='name'?3:undefined} maxLength={key==='postalCode'?5:key==='phone'?20:key==='interior'?80:200} pattern={key==='postalCode'?'[0-9]{5}':undefined} required={!['interior','references'].includes(key)}/></label>)}</div>
    <button type="button" disabled={busy} data-analytics="address_detect" onClick={detect}>Detectar mi dirección aproximada</button><p className="mp-small">Con tu permiso compartiremos tu ubicación con BigDataCloud para completar ciudad y estado, y código postal cuando esté disponible. No detecta tu número de casa: revisa y completa calle, colonia y números. <a href="https://www.bigdatacloud.com/privacy-policy" target="_blank" rel="noreferrer">Privacidad del proveedor</a></p>{located&&<p>Ubicación aproximada detectada. Revisa todos los datos antes de continuar.</p>}
    <section className="mp-affiliate" aria-label="Código de afiliado">
      <label htmlFor="mp-affiliate-code">Inserta tu código promocional (opcional)</label>
      <div className="mp-affiliate-controls"><input id="mp-affiliate-code" value={affiliateCode} disabled={busy||affiliateBusy} onChange={e=>{setAffiliateCode(e.target.value.toUpperCase());setAffiliate(null);setAffiliateError('');}} maxLength={5} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="LIBRO" aria-describedby="mp-affiliate-info"/><button type="button" disabled={busy||affiliateBusy||!affiliateCode} onClick={validateAffiliate}>{affiliateBusy?'Validando…':'Validar código'}</button>{affiliateCode&&<button type="button" disabled={busy||affiliateBusy} onClick={()=>{setAffiliateCode('');setAffiliate(null);setAffiliateError('');}}>Quitar código</button>}</div>
      <small id="mp-affiliate-info">Apoya a quien te recomendó la librería. El código no modifica el total de tu compra.</small>
      {affiliate&&<p className="mp-affiliate-support" role="status">Con esta compra estás apoyando a <strong>{affiliate.name}</strong>, tu creador de contenido. Registraremos su recomendación al confirmar tu pago.</p>}
      {affiliateError&&<p className="mp-affiliate-error" role="alert">{affiliateError}</p>}
    </section>
    <Support/><label className="mp-consent"><input type="checkbox" required checked={customer.consent} onChange={e=>change('consent',e.target.checked)}/>Confirmo mi dirección y autorizo usar mis datos únicamente para gestionar esta compra, el pago y la entrega.</label><button className="mp-pay" disabled={busy||affiliateBusy||!books.length}>{busy?'Preparando pedido…':'Preparar pago con Mercado Pago →'}</button><p className="mp-small">Hasta 20 ejemplares por pedido. El precio publicado es el total de tu compra. Los medios de pago disponibles los determina Mercado Pago.</p></form>}{error&&<p className="mp-error" role="alert">{error}</p>}
  </dialog>;
}
