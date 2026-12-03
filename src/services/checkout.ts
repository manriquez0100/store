import { getCatalogBook } from './catalogRepository';
import type { Book } from '../types';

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
        books.push(result.value);
        if (result.value.stock <= 0) problems[id] = 'Este ejemplar ya no está disponible. Quítalo para continuar.';
      }
    });
  }
  return { books, problems };
}
