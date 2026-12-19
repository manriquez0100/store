import { formatMoney } from './money';
import type { Book } from '../types';
import { estimatedArrival, WHATSAPP_NUMBER } from './paymentInstructions';
import { loadCover, wrap } from './ticketImage';
import { bookSource, requiresManualQuote, shippingIncludedInPrice } from './bookSource';
import { applyPromotion, supplierOfferDetails, supplierOfferDeadline, promotionDetails } from './promotionPrice';

export function shortSummary(description?: string): string {
  const text = (description ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
  if (!text || /^(?:descripci[oó]n no disponible|no disponible|sin (?:resumen|descripci[oó]n))[.!]?$/i.test(text)) return '';
  if (text.length <= 220) return text;
  const excerpt = text.slice(0, 217).replace(/\s+\S*$/, '').trimEnd();
  return `${excerpt || text.slice(0, 217)}…`;
}

export async function createBookCardImage(book: Book): Promise<{ blob: Blob; missingCover: boolean }> {
  const cover = await loadCover(book.imageUrl, book.imageUrls);
  if (!cover) throw new Error('No pudimos cargar la portada para exportarla. Reintenta en unos segundos o prueba otra imagen del libro.');
  const now=Date.now();
  book=applyPromotion(book,now);
  const supplier=supplierOfferDetails(book,now),seasonal=promotionDetails(book,now);
  const canvas = document.createElement('canvas');
  const renderer = canvas.getContext('2d');
  if (!renderer) throw new Error('Este navegador no permite generar la tarjeta.');
  const context: CanvasRenderingContext2D = renderer;
  const width = 540, inset = 30, contentWidth = width - inset * 2;
  const operations: (() => void)[] = [];
  const source = bookSource(book.source).id;
  const tones: Record<string, string> = { amazon: '#fff1b8', buscalibre: '#ffe0c9', abebooks: '#dfeeda', tobeiradeoza: '#ebdef8', mercadolibre: '#dcecf9', gandhi: '#f8dddd', porrua: '#eee3d6', libreroenandanzas: '#d8efea' };
  function box(x: number, y: number, w: number, h: number, color: string) {
    operations.push(() => { context.fillStyle = color; context.fillRect(x, y, w, h); });
  }
  function text(value: string, top: number, font: string, color: string, lineHeight: number) {
    context.font = font;
    const lines = wrap(context, value, contentWidth);
    operations.push(() => {
      context.font = font; context.fillStyle = color; context.textBaseline = 'top';
      lines.forEach((line, i) => context.fillText(line, inset, top + i * lineHeight));
    });
    return lines.length * lineHeight;
  }
  box(0, 0, width, 59, '#293e23');
  text('LOS LIBROS DE LA BUENA MEMORIA', 23, 'bold 13px Arial', '#f6f2df', 18);
  box(inset, 80, contentWidth, 365, tones[source] ?? '#e7e9d9');
  if (cover) operations.push(() => {
    const ratio = Math.min(400 / cover.naturalWidth, 335 / cover.naturalHeight);
    const w = cover.naturalWidth * ratio, h = cover.naturalHeight * ratio;
    context.drawImage(cover, (width - w) / 2, 95 + (335 - h) / 2, w, h);
  });
  let y = 467;
  y += text(book.title, y, '29px Georgia', '#263b22', 34) + 9;
  y += text(book.author, y, '13px Arial', '#465b3d', 18) + 18;
  box(inset, y, contentWidth, 1, '#c5cead'); y += 18;
  const price = Number.isFinite(book.price) && book.price > 0
    ? formatMoney(book.price)
    : 'Consultar precio';
  y += text(!shippingIncludedInPrice(book.source,book.priceIncludesShipping) || requiresManualQuote(book.source) ? 'REFERENCIA ESTIMADA · MXN' : 'PRECIO · MXN', y, '10px Arial', '#465b3d', 15) + 5;
  if (seasonal || supplier) {
    y += text(seasonal ? `OFERTA NAVIDEÑA · ${seasonal.percent}% de descuento` : `${supplier!.percent||'<1'}% DE DESCUENTO`, y, 'bold 14px Arial', '#b42332', 20) + 6;
    const reference = seasonal ? book.regularPrice! : supplier!.reference;
    const label = seasonal || book.retailOfferExpiresAt ? 'Precio regular' : 'Precio de referencia';
    y += text(label, y, '11px Arial', '#465b3d', 16) + 3;
    const crossed=formatMoney(reference),lineY=y+8;
    context.font='14px Arial';const lineWidth=context.measureText(crossed).width;
    operations.push(()=>{context.fillStyle='#687061';context.fillRect(inset,lineY,lineWidth,1);});
    y += text(crossed, y, '14px Arial', '#465b3d', 20) + 6;
  }
  y += text(price, y, '32px Georgia', '#000000', 38) + 10;
  if(supplier)y += text(supplierOfferDeadline(book,now), y, 'bold 11px Arial', '#b42332', 17) + 12;
  y += text(`Llegada estimada: ${estimatedArrival(book)}`, y, '12px Arial', '#465b3d', 18) + 16;
  const summary = shortSummary(book.description);
  if (summary) {
    y += text('SOBRE ESTE LIBRO', y, 'bold 10px Arial', '#465b3d', 15) + 7;
    y += text(summary, y, '13px Arial', '#465b3d', 20) + 17;
  }
  box(inset, y, contentWidth, 1, '#c5cead'); y += 17;
  y += text(`Escríbenos por WhatsApp: +${WHATSAPP_NUMBER}`, y, 'bold 12px Arial', '#344c2a', 17) + 7;
  y += text(!shippingIncludedInPrice(book.source,book.priceIncludesShipping) || requiresManualQuote(book.source) ? 'Confirma disponibilidad y precio total con envío antes de pagar.' : 'Confirma disponibilidad y entrega con la librería.', y, '10px Arial', '#465b3d', 15) + 25;
  const scale = Math.min(3, 16000 / y, Math.sqrt(12_000_000 / (width * y)));
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(y * scale);
  context.scale(scale, scale); context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high'; context.fillStyle = '#fcf8eb'; context.fillRect(0, 0, width, y);
  operations.forEach(draw => draw());
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('No se pudo generar el PNG.')), 'image/png'));
  return { blob, missingCover: !cover };
}
