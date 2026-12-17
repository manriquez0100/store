import type { Book } from '../types';
import { promotionDetails, supplierOfferDetails } from './promotionPrice';

export function bibliographicText(text?: string) {
  const clean = text?.trim();
  if (!clean || /^(?:(?:autor|editorial|formato) )?no disponible[.?]?$/i.test(clean)) return '';
  return clean;
}

// Work only with the current page. Never re-order a submitted search.
export function homeShelves(books: Book[], now = Date.now()) {
  const priority = (book: Book) =>
    Number(!book.imageUrl) * 4 + Number(/[�Ã]/.test(book.title) || book.title.length > 110) * 2
    + Number(!bibliographicText(book.author));
  const ranked = [...books].sort((a, b) => priority(a) - priority(b));
  const offers = ranked.filter(book => promotionDetails(book, now) || supplierOfferDetails(book, now))
    .slice(0, Math.min(4, Math.floor(ranked.length / 2)));
  const reserved = new Set(offers.map(book => book.id));
  return { picks: ranked.filter(book => !reserved.has(book.id)).slice(0, 16), offers };
}
