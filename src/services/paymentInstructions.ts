import type { Book } from '../types';

export const WHATSAPP_NUMBER = '524771376775';
export const OXXO_DEPOSIT_NUMBER = '4152314360776135';
export const OXXO_DEPOSIT_DISPLAY = '4152 3143 6077 6135';
export const OXXO_BANK = 'BBVA · Bancomer';
export const OXXO_CARDHOLDER = 'Juan José Manrique Santos';

export function paymentAmount(book: Book): string | null {
  if (!Number.isFinite(book.price) || book.price <= 0 || book.priceIncludesShipping === false) return null;
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(book.price);
}

export function paymentTotal(books: Book[]): string | null {
  if (!books.length || books.some(book => !paymentAmount(book) || book.stock === 0)) return null;
  const cents = books.reduce((total, book) => total + Math.round(book.price * 100), 0);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(cents / 100);
}

export function estimatedArrival(book: Book): string {
  const delivery = book.delivery?.trim();
  return !delivery || /^(no disponible|por confirmar)$/i.test(delivery) ? 'Por confirmar con la librería' : delivery;
}

export function contactLink(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
