import {Edition,Support} from './Trust';
import {usePriceClock} from './ChristmasOffers';
import {applyPromotion} from './services/promotionPrice';

import type { Book } from './types';
import { TicketBookImage } from './OxxoTicket';
import { estimatedArrival, paymentAmount, paymentTotal } from './services/paymentInstructions';

export function CartPage({ onMercadoPago, books, onRemove, onQuantity, onBrowse, onOpen, onCheckout, checking, error, problems, storageWarning }: {
  onMercadoPago?: () => void; books: Book[]; onRemove: (id: string) => void; onQuantity:(id:string,delta:number)=>void; onBrowse: () => void; onOpen: (id: string) => void;
  onCheckout: () => void; checking: boolean; error: string; problems: Record<string, string>; storageWarning: string;
}) {
  const now=usePriceClock();
  books=books.map(book=>applyPromotion(book,now));
  const total = paymentTotal(books);
  return <section className="guest-cart" aria-labelledby="cart-title">
    <div className="cart-heading"><div><p className="eyebrow">Tu selección · Sin registro</p><h1 id="cart-title">Tu carrito de libros</h1><p>{books.reduce((n,book)=>n+(book.quantity||1),0)} ejemplares en {books.length} {books.length === 1 ? 'título' : 'títulos'}</p></div><button className="text-button" onClick={onBrowse}>← Seguir buscando</button></div>
    {storageWarning && <p className="cart-notice" role="status">{storageWarning}</p>}
    {!books.length ? <div className="empty-cart"><span aria-hidden="true">◇</span><h2>Aquí empieza tu próxima lectura.</h2><p>Agrega los libros que te interesan y elige cómo pagar al terminar.</p><button className="cart-pay" onClick={onBrowse}>Explorar libros →</button></div> : <div className="cart-layout">
      <div className="cart-lines">{books.map(book => <article className="cart-line" key={book.id}>
        <button className="cart-image" onClick={() => onOpen(book.id)} aria-label={`Ver ${book.title}`}><TicketBookImage book={book} /></button>
        <div className="cart-line-info"><button className="cart-title" onClick={() => onOpen(book.id)}>{book.title}</button><Edition book={book}/><small>Llegada estimada: {estimatedArrival(book)}</small><div className="cart-quantity"><button type="button" disabled={checking||(book.quantity||1)<=1} onClick={()=>onQuantity(book.id,-1)} aria-label={`Reducir ejemplares de ${book.title}`}>−</button><strong>{book.quantity||1} {(book.quantity||1)===1?'ejemplar':'ejemplares'}</strong><button type="button" disabled={checking||(book.quantity||1)>=20} onClick={()=>onQuantity(book.id,1)} aria-label={`Agregar otro ejemplar de ${book.title}`}>+</button></div><small>Disponibilidad por confirmar</small>{problems[book.id] && <p className="cart-problem">{problems[book.id]}</p>}<button className="remove-book" disabled={checking} onClick={() => onRemove(book.id)} aria-label={`Quitar ${book.title} del carrito`}>Quitar del carrito</button></div>
        <div className="cart-line-subtotal"><small>Subtotal · {book.quantity||1} × {paymentAmount(book)||'Por confirmar'}</small><strong>{paymentAmount(book)?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(book.price*(book.quantity||1)):'Por confirmar'}</strong></div>
      </article>)}</div>
      <aside className="cart-summary"><p className="eyebrow">Pago seguro · Sin registro</p><h2>Resumen del pedido</h2><div className="cart-summary-total"><span>{total ? 'Total con envío' : 'Total por confirmar'}</span><strong>{total || 'Por confirmar'}</strong></div><p>Revisamos los precios antes de pagar. Puedes depositar en OXXO o hacer una transferencia sin ingresar datos de tarjeta. Si eliges Mercado Pago, terminarás el pago en su sitio.</p>{!total&&<p className="cart-problem">Algún ejemplar requiere confirmar disponibilidad o envío. Consúltanos o quítalo del carrito para continuar.</p>}<Support/><button className="cart-pay" disabled={checking||!total} onClick={onCheckout}>{checking ? 'Confirmando libros…' : 'OXXO o transferencia →'}</button>{onMercadoPago && <button type="button" className="mp-cart" disabled={checking||!total} onClick={onMercadoPago}>Pagar con Mercado Pago →</button>}{error && <p className="cart-problem" role="alert">{error}</p>}<p className="cart-local-note">Carrito de invitado, guardado en este navegador. Agregar un libro no reserva el ejemplar.</p></aside>
    </div>}
  </section>;
}
