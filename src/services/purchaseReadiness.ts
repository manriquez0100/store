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

export function purchaseReadiness(book: Book): PurchaseReadiness {
  const mercadoLibre=bookSource(book.source).id==='mercadolibre';
  const estimate = deliveryEstimate(book.delivery, book.deliveryBaseDate);
  const needsDate = !/^(?:Del |En \d|El \d)/i.test(estimate);
  const arrival = mercadoLibre && needsDate ? 'Por confirmar con la librería' : estimate;
  const shippingConfirmed = shippingIncludedInPrice(book.source, book.priceIncludesShipping);
  const needsShipping = !shippingConfirmed;
  const needsCopy = book.stock <= 0 || requiresManualQuote(book.source);
  const needsPrice = !Number.isFinite(book.price) || book.price <= 0;
  if (needsCopy) return {
    ready: false, action: 'Confirmar ejemplar', arrival,
    explanation: book.stock <= 0 && !requiresManualQuote(book.source)
      ? 'No hay un ejemplar disponible confirmado. Escríbenos para buscarlo.'
      : 'Este ejemplar requiere verificar existencia, envío a México y fecha de llegada antes de cotizar.',
    shippingConfirmed,
  };
  if (needsShipping || (needsDate && !mercadoLibre) || needsPrice) {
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
    explanation: 'El envío está incluido en el precio publicado. Verificamos nuevamente el ejemplar antes de cobrar.',
    shippingConfirmed: true,
  };
}

export function confirmationMessage(book: Book): string {
  const status = purchaseReadiness(book);
  if (bookSource(book.source).id==='mercadolibre' && status.ready)
    return `Hola, quiero confirmar el envío y la fecha de llegada de «${book.title}». El precio publicado es ${formatMoney(book.price)}. ¿Me confirman disponibilidad y entrega a mi domicilio? ${location.origin}/libro/${encodeURIComponent(book.id)}/`;
  return `Hola, quiero ${status.action.toLowerCase()} para «${book.title}». La ficha muestra ${formatMoney(book.price)} como referencia. ¿Me confirman disponibilidad, total con envío a mi domicilio y fecha estimada? ${location.origin}/libro/${encodeURIComponent(book.id)}/`;
}
