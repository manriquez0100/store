import type {ReactNode} from 'react';
import type {Book} from './types';
import {usePriceClock} from './ChristmasOffers';
import {christmasActive,promotionDetails,supplierOfferDetails} from './services/promotionPrice';
export function HomeOffers({books,renderBook}:{books:Book[];renderBook:(book:Book)=>ReactNode}){
  const now=usePriceClock(),offers=books.filter(book=>promotionDetails(book,now)||supplierOfferDetails(book,now)).slice(0,4);
  return <section className="home-offers" id="ofertas" aria-label="Ofertas de libros"><div className="catalog-top"><div><p className="eyebrow">Otra forma de encontrar tu próxima lectura</p><h2>Ofertas</h2></div>{christmasActive()&&<a href="/ofertas-navidenas/">Ver ofertas navideñas →</a>}</div><p>Promociones vigentes con precio regular, precio de oferta y fecha de finalización en cada ficha.</p>{offers.length?<div className="book-grid">{offers.map(renderBook)}</div>:<p>Consulta las promociones disponibles en el catálogo. Cada oferta conserva su vigencia y condiciones.</p>}</section>;
}
