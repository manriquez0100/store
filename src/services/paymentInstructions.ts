import { formatMoney } from './money';
import { deliveryEstimate } from './delivery';
import type { Book } from '../types';
import {purchaseReadiness} from './purchaseReadiness';

export const WHATSAPP_NUMBER = '524771376775';
export const OXXO_DEPOSIT_NUMBER = '4152314360776135';
export const OXXO_DEPOSIT_DISPLAY = '4152 3143 6077 6135';
export const OXXO_BANK = 'BBVA · Bancomer';
export const OXXO_CARDHOLDER = 'Juan José Manrique Santos';

export function paymentAmount(book: Book): string | null {
  if (!purchaseReadiness(book).ready) return null;
  return formatMoney(book.price);
}

export function paymentTotal(books: Book[]): string | null {
  if (!books.length || books.some(book => !paymentAmount(book) || book.stock === 0)) return null;
  const cents = books.reduce((total, book) => total + Math.round(book.price * 100) * (book.quantity || 1), 0);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return formatMoney(cents / 100);
}

export function hasPendingShipping(books: Book[]): boolean {
  return books.some(book => !purchaseReadiness(book).shippingConfirmed);
}

export function estimatedArrival(book: Book): string {
  return deliveryEstimate(book.delivery,book.deliveryBaseDate);
}

export function contactLink(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
