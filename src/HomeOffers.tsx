import type {ReactNode} from 'react';
import type {Book} from './types';
import {usePriceClock} from './ChristmasOffers';
import {christmasActive,promotionDetails,supplierOfferDetails} from './services/promotionPrice';
export function HomeOffers({books,renderBook}:{books:Book[];renderBook:(book:Book)=>ReactNode}){
  const now=usePriceClock(),offers=books.filter(book=>promotionDetails(book,now)||supplierOfferDetails(book,now)).slice(0,4);
  return <section className="home-offers" id="ofertas" aria-label="Ofertas de libros">
    <div className="catalog-top">
      <h2>Ofertas</h2>
      {christmasActive(now) && <a href="/ofertas-navidenas/">Ver ofertas navideñas →</a>}
    </div>
    {offers.length ? <div className="book-grid">{offers.map(renderBook)}</div> :
      <p>Esta selección no tiene ofertas adicionales. <a href="/#catalogo">Explora el catálogo completo →</a></p>}
  </section>;
}
