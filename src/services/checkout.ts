import { getCatalogBook } from './catalogRepository';
import { withDeliveryBase } from './delivery';
import type { Book } from '../types';
import {requiresManualQuote} from './bookSource';

export async function refreshCheckoutBooks(selection: Book[], load: (id: string) => Promise<Book> = id => getCatalogBook(id, true)) {
  const ids = [...new Set(selection.map(book => book.id))];
  const books: Book[] = [];
  const problems: Record<string, string> = {};
  // Keep reads bounded in flight. No catalog scan or write is required.
  for (let start = 0; start < ids.length; start += 4) {
    const batch = ids.slice(start, start + 4);
    const settled = await Promise.allSettled(batch.map(load));
    settled.forEach((result, index) => {
      const id = batch[index];
      if (result.status === 'rejected') problems[id] = 'No se pudo confirmar este libro. Reintenta o consulta con la librería.';
      else {
        books.push(withDeliveryBase({...result.value,deliveryBaseDate:selection.find(book=>book.id===id)?.deliveryBaseDate||result.value.deliveryBaseDate}));
        if (result.value.stock <= 0) problems[id] = 'Este ejemplar ya no está disponible. Quítalo para continuar.';
        else if(requiresManualQuote(result.value.source)) problems[id]='Confirma disponibilidad y precio de envío con la librería antes de pagar.';
      }
    });
  }
  return { books, problems };
}
