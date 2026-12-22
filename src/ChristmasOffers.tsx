import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { Book } from './types';
import { getChristmasPage } from './services/catalogRepository';
import { applyPromotion, christmasActive, promotionDetails, supplierOfferDetails, supplierOfferDeadline } from './services/promotionPrice';
import { formatMoney } from './services/money';
import './christmas.css';
// One clock for all visible price labels. No Firestore reads for countdowns.
let priceClock=Date.now(),priceTimer:ReturnType<typeof setInterval>|undefined;
const priceListeners=new Set<()=>void>();
function subscribePriceClock(listener:()=>void){
  priceListeners.add(listener);
  if(!priceTimer){priceClock=Date.now();priceTimer=setInterval(()=>{priceClock=Date.now();priceListeners.forEach(fn=>fn());},1000);}
  return()=>{priceListeners.delete(listener);if(!priceListeners.size){clearInterval(priceTimer);priceTimer=undefined;}};
}
export function BookPrice({book,className=''}:{book:Book;className?:string}){
  const now=usePriceClock();
  const current=applyPromotion(book,now),deal=promotionDetails(book,now),supplier=supplierOfferDetails(book,now);
  return <span className={`book-price ${deal?'has-discount':''} ${supplier?'has-supplier-offer':''} ${className}`}>
    {deal&&<span className="deal-label"><b>{deal.percent?`-${deal.percent}%`:'Oferta'}</b><span>Oferta navideña</span></span>}
    {supplier&&!deal&&<span className="supplier-discount-badge">{supplier.percent||'<1'}%<small>dcto.</small></span>}
    <strong>{book.catalogBackup && !current.price ? 'Precio por confirmar' : formatMoney(current.price)}</strong>
    {deal&&<><span className="deal-reference">Antes: <del aria-label="Precio regular">{formatMoney(current.regularPrice!)}</del></span><small className="deal-saving">Ahorras {formatMoney(deal.saving)}</small></>}
    {supplier&&<><span className="supplier-reference">{book.retailOfferExpiresAt?'Precio regular:':'Precio de referencia:'} <del>{formatMoney(supplier.reference)}</del></span><small className="supplier-deadline">{supplierOfferDeadline(book,now)}</small><small className="supplier-deadline">{supplier.countdown}.</small></>}
  </span>;
}
export function usePriceClock(){return useSyncExternalStore(subscribePriceClock,()=>priceClock,()=>priceClock);}
export function ChristmasBanner(){
  const [active,setActive]=useState(christmasActive());
  useEffect(()=>{const timer=setInterval(()=>setActive(christmasActive()),60000);return()=>clearInterval(timer);},[]);
  return active?<a className="christmas-banner" href="/ofertas-navidenas/"><span aria-hidden="true">✦</span><strong>Ofertas navideñas</strong><span>Termina el 20 de diciembre</span><span>Encuentra tu próximo regalo →</span></a>:null;
}
export function ChristmasOffers({renderBook}:{renderBook:(book:Book)=>ReactNode}){
  const [books,setBooks]=useState<Book[]>([]),[next,setNext]=useState(''),[after,setAfter]=useState(''),[previous,setPrevious]=useState<string[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
  const [active,setActive]=useState(christmasActive());
  useEffect(()=>{const t=setInterval(()=>setActive(christmasActive()),1000);return()=>clearInterval(t);},[]);
  useEffect(()=>{if(!active){setBusy(false);return;}let live=true;setBusy(true);setError('');getChristmasPage(after).then(r=>{if(live){setBooks(r.books);setNext(r.next);}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[after,active]);
  return <section className="catalog christmas-catalog" aria-labelledby="christmas-title"><p className="eyebrow">Un libro, un regalo, una nueva historia</p><h1 id="christmas-title">Ofertas navideñas</h1><p>Promoción válida hasta el 20 de diciembre de 2026, a las 23:59, hora de Ciudad de México. La fecha de llegada se indica en cada libro.</p><a href="/">← Volver al catálogo</a>{!active?<p role="status">Esta promoción ha terminado.</p>:<>{busy&&<p role="status">Cargando ofertas…</p>}{error&&<p role="alert">{error}</p>}{!busy&&!error&&!books.length&&<p>Por ahora no hay ofertas disponibles en esta página. Pronto podrás encontrar aquí nuevos regalos.</p>}<div className="book-grid">{!busy&&!error&&books.map(renderBook)}</div><nav className="christmas-pages" aria-label="Páginas de ofertas"><button disabled={busy||!previous.length} onClick={()=>{const p=[...previous],last=p.pop()!;setPrevious(p);setAfter(last);}}>Anterior</button><span>20 libros por página</span><button disabled={busy||!next} onClick={()=>{setPrevious(p=>[...p,after]);setAfter(next);}}>Siguiente</button></nav></>}</section>;
}
