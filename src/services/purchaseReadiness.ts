import type { Book } from '../types';
import { bookSource, requiresManualQuote, shippingIncludedInPrice } from './bookSource';
import { deliveryEstimate } from './delivery';
import { formatMoney } from './money';

export type PurchaseReadiness = {
  ready: boolean;
  action: string;
  explanation: string;
  arrival: string;
  shippingConfirmed: boolean;
};

export function offersShippingCheck(book: Book): boolean {
  return ['gandhi', 'mercadolibre'].includes(bookSource(book.source).id);
}

export function purchaseReadiness(book: Book): PurchaseReadiness {
  if (book.catalogBackup) return {
    ready: false, action: 'Confirmar precio y disponibilidad', arrival: 'Por confirmar', shippingConfirmed: false,
    explanation: 'Ficha de respaldo. Confirma el precio, la disponibilidad y la fecha de llegada con la librería.',
  };
  const gandhi = bookSource(book.source).id === 'gandhi';
  const relative = book.source === 'manual' && /^\d+(?: a \d+)? (?:días hábiles|días naturales|semanas|meses)$/.test(book.delivery);
  const estimate = relative ? `En ${book.delivery} desde el registro del pedido` : deliveryEstimate(book.delivery, book.deliveryBaseDate);
  const needsDate = !/^(?:Del |En \d|El \d)/i.test(estimate);
  const arrival = offersShippingCheck(book) && needsDate ? 'Por confirmar con la librería' : estimate;
  const shippingConfirmed = shippingIncludedInPrice(book.source, book.priceIncludesShipping);
  const needsShipping = !shippingConfirmed;
  const needsCopy = !(book.stock > 0) || requiresManualQuote(book.source);
  const needsPrice = !Number.isFinite(book.price) || book.price <= 0;
  if (needsCopy) return {
    ready: false, action: 'Confirmar ejemplar', arrival,
    explanation: book.stock <= 0 && !requiresManualQuote(book.source)
      ? 'No hay un ejemplar disponible confirmado. Escríbenos para buscarlo.'
      : 'Este ejemplar requiere verificar existencia, envío a México y fecha de llegada antes de cotizar.',
    shippingConfirmed,
  };
  if ((needsShipping && !gandhi) || (needsDate && !offersShippingCheck(book)) || needsPrice) {
    const action = needsShipping && needsDate ? 'Confirmar envío y fecha'
      : needsShipping ? 'Confirmar envío' : needsDate ? 'Confirmar fecha de llegada' : 'Consultar precio';
    const pending = [needsPrice && 'el precio', needsShipping && 'el costo de envío', needsDate && 'la fecha de llegada'].filter(Boolean).join(', ');
    return {
      ready: false, action, arrival,
      explanation: needsShipping || needsPrice
        ? `Falta confirmar ${pending}. El precio mostrado es una referencia; todavía no es el total a pagar.`
        : `Falta confirmar ${pending}. El envío ya está incluido en el precio publicado; la compra se habilitará cuando tengamos una fecha estimada.`,
      shippingConfirmed,
    };
  }
  return {
    ready: true, action: 'Agregar al carrito', arrival,
    explanation: shippingConfirmed
      ? 'El envío está incluido en el precio publicado. Verificamos nuevamente el ejemplar antes de cobrar.'
      : 'El pago corresponde al libro. El costo del envío se confirma por separado. Puedes consultarlo por WhatsApp antes de pagar.',
    shippingConfirmed,
  };
}

export function confirmationMessage(book: Book): string {
  if (book.catalogBackup) return `Hola, vi «${book.title}» en el catálogo de respaldo. ¿Me confirman disponibilidad, precio con envío y fecha de llegada? ${location.origin}/libro/${encodeURIComponent(book.id)}/`;
  const status = purchaseReadiness(book);
  if (offersShippingCheck(book) && status.ready)
    return `Hola, quiero confirmar el envío y la fecha de llegada de «${book.title}». El precio publicado es ${formatMoney(book.price)}. ¿Me confirman disponibilidad y entrega a mi domicilio? ${location.origin}/libro/${encodeURIComponent(book.id)}/`;
  return `Hola, quiero ${status.action.toLowerCase()} para «${book.title}». La ficha muestra ${formatMoney(book.price)} como referencia. ¿Me confirman disponibilidad, total con envío a mi domicilio y fecha estimada? ${location.origin}/libro/${encodeURIComponent(book.id)}/`;
}
