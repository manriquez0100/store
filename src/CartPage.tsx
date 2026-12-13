import { BookPrice,usePriceClock } from './ChristmasOffers';
import {applyPromotion} from './services/promotionPrice';
import { bibliographicText } from './services/readingShelf';
import type { Book } from './types';
import { TicketBookImage } from './OxxoTicket';
import { estimatedArrival, paymentAmount, paymentTotal } from './services/paymentInstructions';

export function CartPage({ onMercadoPago, books, onRemove, onBrowse, onOpen, onCheckout, checking, error, problems, storageWarning }: {
  onMercadoPago?: () => void; books: Book[]; onRemove: (id: string) => void; onBrowse: () => void; onOpen: (id: string) => void;
  onCheckout: () => void; checking: boolean; error: string; problems: Record<string, string>; storageWarning: string;
}) {
  const now=usePriceClock();
  books=books.map(book=>applyPromotion(book,now));
  const total = paymentTotal(books);
  return <section className="guest-cart" aria-labelledby="cart-title">
    <div className="cart-heading"><div><p className="eyebrow">Tu selección · Sin registro</p><h1 id="cart-title">Tu carrito de libros</h1><p>{books.length} {books.length === 1 ? 'libro seleccionado' : 'libros seleccionados'}</p></div><button className="text-button" onClick={onBrowse}>← Seguir buscando</button></div>
    {storageWarning && <p className="cart-notice" role="status">{storageWarning}</p>}
    {!books.length ? <div className="empty-cart"><span aria-hidden="true">◇</span><h2>Aquí empieza tu próxima lectura.</h2><p>Agrega los libros que te interesan y elige cómo pagar al terminar.</p><button className="cart-pay" onClick={onBrowse}>Explorar libros →</button></div> : <div className="cart-layout">
      <div className="cart-lines">{books.map(book => <article className="cart-line" key={book.id}>
        <button className="cart-image" onClick={() => onOpen(book.id)} aria-label={`Ver ${book.title}`}><TicketBookImage book={book} /></button>
        <div className="cart-line-info"><button className="cart-title" onClick={() => onOpen(book.id)}>{book.title}</button>{bibliographicText(book.author)&&<p>{book.author}</p>}<small>Llegada estimada: {estimatedArrival(book)}</small><small>1 ejemplar · Disponibilidad por confirmar</small>{problems[book.id] && <p className="cart-problem">{problems[book.id]}</p>}<button className="remove-book" disabled={checking} onClick={() => onRemove(book.id)} aria-label={`Quitar ${book.title} del carrito`}>Quitar del carrito</button></div>
        <div className="cart-line-subtotal"><small>Subtotal</small>{book.regularPrice?<BookPrice book={book}/>:<strong>{paymentAmount(book) || 'Por confirmar'}</strong>}</div>
      </article>)}</div>
      <aside className="cart-summary"><p className="eyebrow">Pago seguro · Sin registro</p><h2>Resumen del pedido</h2><div className="cart-summary-total"><span>{total ? 'Subtotal de referencia' : 'Total con envío'}</span><strong>{total || 'Por confirmar'}</strong></div><p>Revisamos los precios antes de pagar. Puedes depositar en OXXO o hacer una transferencia sin ingresar datos de tarjeta. Si eliges Mercado Pago, terminarás el pago en su sitio.</p><button className="cart-pay" disabled={checking} onClick={onCheckout}>{checking ? 'Confirmando libros…' : 'OXXO o transferencia →'}</button>{onMercadoPago && <button type="button" className="mp-cart" disabled={checking} onClick={onMercadoPago}>Pagar con Mercado Pago →</button>}{error && <p className="cart-problem" role="alert">{error}</p>}<p className="cart-local-note">Carrito de invitado, guardado en este navegador. Agregar un libro no reserva el ejemplar.</p></aside>
    </div>}
  </section>;
}
