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

export function thematicShelves(books:Book[],now=Date.now()){
  const groups=new Map<string,Book[]>();
  for(const book of books){
    const category=bibliographicText(book.category);
    const label=/^(?:cat[aá]logo|libros|libros seleccionados)$/i.test(category)?'Más hallazgos':category||'Más hallazgos';
    groups.set(label,[...(groups.get(label)||[]),book]);
  }
  const sorted=[...groups].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'es'));
  if(sorted.length===1&&books.length>=8){
    const middle=Math.ceil(books.length/2);
    return [{label:'Hallazgos para empezar',books:books.slice(0,middle)},
      {label:'Sigue descubriendo',books:books.slice(middle)}];
  }
  const rotation=sorted.length?Math.floor(now/86400000)%sorted.length:0;
  return [...sorted.slice(rotation),...sorted.slice(0,rotation)].map(([label,items])=>({label,books:items}));
}
