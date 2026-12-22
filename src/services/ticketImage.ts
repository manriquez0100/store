import type { Book } from '../types';
import { coverProxyUrl } from './coverProxy';
import { estimatedArrival, hasPendingShipping, OXXO_BANK, OXXO_CARDHOLDER, OXXO_DEPOSIT_DISPLAY, paymentAmount, paymentTotal, WHATSAPP_NUMBER } from './paymentInstructions';

export type TicketImage = { blob: Blob; missingCovers: number };

export function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && context.measureText(`${line} ${word}`).width > width) { lines.push(line); line = ''; }
    if (context.measureText(word).width > width) {
      for (const character of word) {
        if (line && context.measureText(line + character).width > width) { lines.push(line); line = ''; }
        line += character;
      }
    } else line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export function coverCandidates(url?: string, alternatives: string[] = []): string[] {
  const candidates: string[] = [];
  for (const value of [url, ...alternatives]) {
    if (!value?.trim()) continue;
    let parsed: URL;
    try { parsed = new URL(value, document.baseURI); } catch { continue; }
    if (!['http:', 'https:'].includes(parsed.protocol)) continue;
    const original = parsed.href;
    if (/(^|\.)media-amazon\.com$|(^|\.)ssl-images-amazon\.com$/i.test(parsed.hostname)) {
      parsed.pathname = parsed.pathname.replace(/\._[^/]+_\.(jpg|jpeg|png|webp)$/i, '._SL1500_.$1');
    } else if (parsed.hostname === 'http2.mlstatic.com') {
      parsed.pathname = parsed.pathname.replace('/D_NQ_NP_', '/D_NQ_NP_2X_').replace('_2X_2X_', '_2X_').replace(/-[A-Z]\.(webp|jpg)$/i, '-F.$1');
    } else if (/(^|\.)buscalibre\.com$/i.test(parsed.hostname)) {
      parsed.pathname = parsed.pathname.replace(/\/fit-in\/\d+x\d+\//, '/fit-in/1000x1000/');
    }
    candidates.push(parsed.href, original);
  }
  return [...new Set(candidates)];
}

export async function loadCover(url?: string, alternatives: string[] = []): Promise<HTMLImageElement | null> {
  for (const candidate of coverCandidates(url, alternatives).slice(0,8)) {
    let objectUrl = '';
    try {
      // Only readable image bytes can be safely exported to PNG.
      let response:Response;
      try{response=await fetch(candidate,{mode:'cors',signal:AbortSignal.timeout(6000)});}
      catch{
        const proxy=await coverProxyUrl(candidate);if(!proxy)continue;
        response=await fetch(proxy,{signal:AbortSignal.timeout(12000)});
      }
      if (!response.ok) continue;
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) continue;
      objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.src = objectUrl;
      await img.decode();
      if (img.naturalWidth > 1 && img.naturalHeight > 1) return img;
    } catch { /* Try the original URL or another image of this same book. */ }
    finally { if (objectUrl) URL.revokeObjectURL(objectUrl); }
  }
  return null;
}

export async function createTicketImage(books: Book[]): Promise<TicketImage> {
  if (!books.length) throw new Error('Agrega un libro antes de exportar el ticket.');
  const oxxoLogo = await loadCover(new URL('/images/oxxo-original.png', document.baseURI).href);
  const covers: (HTMLImageElement | null)[] = [];
  for (let i = 0; i < books.length; i += 4) covers.push(...await Promise.all(books.slice(i, i + 4).map(book => loadCover(book.imageUrl, book.imageUrls))));
  const canvas = document.createElement('canvas');
  const renderer = canvas.getContext('2d');
  if (!renderer) throw new Error('No se pudo generar la imagen en este navegador.');
  const context: CanvasRenderingContext2D = renderer;
  const width = 560, inset = 28, contentWidth = width - inset * 2;
  const amount = paymentTotal(books);
  type Operation = () => void;
  const operations: Operation[] = [];
  let y = 28;
  function text(value: string, x: number, top: number, font: string, color: string, maxWidth: number, lineHeight: number) {
    context.font = font;
    const lines = wrap(context, value, maxWidth);
    operations.push(() => {
      context.font = font; context.fillStyle = color; context.textBaseline = 'top';
      lines.forEach((line, i) => context.fillText(line, x, top + i * lineHeight));
    });
    return lines.length * lineHeight;
  }
  function box(x: number, top: number, w: number, h: number, color: string, radius = 0) {
    operations.push(() => { context.fillStyle = color; context.beginPath(); context.roundRect(x, top, w, h, radius); context.fill(); });
  }
  function divider(top: number) { box(inset, top, contentWidth, 1, '#c7ceb4'); }
  if (oxxoLogo) operations.push(() => context.drawImage(oxxoLogo, width - inset - 72, 28, 72, 72 * oxxoLogo.naturalHeight / oxxoLogo.naturalWidth));
  text('LOS LIBROS DE LA BUENA MEMORIA', inset, y, 'bold 13px Arial', '#30452a', contentWidth - 84, 18); y += 29;
  text('Tu ticket de pago', inset, y, '30px Georgia', '#263b22', contentWidth, 36); y += 42;
  text(`OXXO o transferencia · MXN · ${books.reduce((n,book)=>n+(book.quantity||1),0)} ejemplares`, inset, y, '11px Arial', '#465b3d', contentWidth, 16); y += 28;
  divider(y); y += 16;
  books.forEach((book, index) => {
    const top = y, imageX = inset, infoX = inset + 62;
    const titleHeight = text(`${book.title} ×${book.quantity||1}`, infoX, top, '18px Georgia', '#263b22', 304, 23);
    const authorHeight = text(book.author, infoX, top + titleHeight + 5, '11px Arial', '#465b3d', 304, 15);
    const deliveryHeight = text(`Llegada: ${estimatedArrival(book)}`, infoX, top + titleHeight + authorHeight + 11, '10px Arial', '#465b3d', 304, 14);
    text('Subtotal', 410, top, '10px Arial', '#465b3d', 122, 14);
    const priceHeight = text(paymentAmount(book)?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(book.price*(book.quantity||1)):'Por confirmar', 410, top + 20, 'bold 12px Arial', '#000000', 122, 16);
    box(imageX, top, 48, 68, '#e8e5d8', 2);
    const image = covers[index];
    if (image) operations.push(() => {
      const scale = Math.min(48 / image.naturalWidth, 68 / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.drawImage(image, imageX + (48 - w) / 2, top + (68 - h) / 2, w, h);
    });
    else text('LBM', imageX + 8, top + 25, '12px Georgia', '#465b3d', 35, 16);
    y += Math.max(68, titleHeight + authorHeight + deliveryHeight + 11, priceHeight + 20) + 16;
    divider(y); y += 16;
  });
  text(amount ? 'Total a depositar' : 'Total con envío', inset, y + 6, 'bold 13px Arial', '#334a2a', 220, 18);
  y += Math.max(40, text(amount || 'Por confirmar', 270, y, '30px Georgia', '#000000', 262, 36)) + 14;
  if (amount) {
    if (hasPendingShipping(books)) y += text('Gastos de envío por confirmar. Puedes consultarlos por WhatsApp antes de depositar.', inset, y, 'bold 12px Arial', '#704922', contentWidth, 18) + 12;
    else y += text('Si lo deseas, puedes confirmar disponibilidad y entrega antes de pagar.', inset, y, '11px Arial', '#465b3d', contentWidth, 16) + 17;
    const top = y;
    // Reserve the bank panel before its text so every row renders on top.
    const panelIndex = operations.length;
    let cardY = top + 18;
    text(OXXO_BANK, inset + 18, cardY, 'bold 15px Arial', '#ffffff', contentWidth - 36, 20); cardY += 34;
    text('NÚMERO PARA DEPÓSITO', inset + 18, cardY, '10px Arial', '#bed4e8', contentWidth - 36, 15); cardY += 21;
    text(OXXO_DEPOSIT_DISPLAY, inset + 18, cardY, 'bold 25px monospace', '#ffffff', contentWidth - 36, 32); cardY += 42;
    text('TARJETAHABIENTE', inset + 18, cardY, '10px Arial', '#bed4e8', contentWidth - 36, 15); cardY += 20;
    cardY += text(OXXO_CARDHOLDER, inset + 18, cardY, 'bold 14px Arial', '#ffffff', contentWidth - 36, 19) + 15;
    cardY += text('Esta es la única cuenta autorizada para recibir pagos.', inset + 18, cardY, 'bold 12px Arial', '#ffffff', contentWidth - 36, 17) + 5;
    cardY += text('Evita fraudes: no deposites a otras cuentas ni entregues dinero a colaboradores.', inset + 18, cardY, '11px Arial', '#e3eff8', contentWidth - 36, 16) + 18;
    operations.splice(panelIndex, 0, () => { context.fillStyle = '#103b6b'; context.beginPath(); context.roundRect(inset, top, contentWidth, cardY - top, 12); context.fill(); });
    y = cardY + 16;
    y += text('Puedes pagar en OXXO o por transferencia a esta cuenta autorizada. Envíanos tu comprobante por WhatsApp para continuar con tu envío.', inset, y, '12px Arial', '#465b3d', contentWidth, 18) + 8;
    y += text('OXXO puede cobrar una comisión adicional en caja.', inset, y, '10px Arial', '#465b3d', contentWidth, 15) + 14;
  } else y += text('Primero te confirmaremos el precio total y el envío. No deposites hasta tener el importe confirmado.', inset, y, '12px Arial', '#75613a', contentWidth, 18) + 16;
  y += text(`WhatsApp de la librería: +${WHATSAPP_NUMBER}`, inset, y, 'bold 13px Arial', '#2e4928', contentWidth, 19) + 10;
  y += text('No te pedimos tu tarjeta, NIP, CVV ni contraseñas.', inset, y, '10px Arial', '#465b3d', contentWidth, 15) + 12;
  y += text('Instrucciones de depósito. No acredita un pago ni confirma una reserva.', inset, y, '10px Arial', '#465b3d', contentWidth, 15) + 24;
  // Bound canvas dimensions/area on mobile while preserving the complete ticket.
  const scale = Math.min(2, 16000 / y, Math.sqrt(12_000_000 / (width * y)));
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(y * scale);
  context.scale(scale, scale); context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high'; context.fillStyle = '#fcf8eb'; context.fillRect(0, 0, width, y);
  operations.forEach(operation => operation());
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('No se pudo crear el PNG.')), 'image/png'));
  return { blob, missingCovers: covers.filter((cover, index) => !cover && !!books[index].imageUrl).length };
}
