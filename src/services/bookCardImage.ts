import type { Book } from '../types';
import { estimatedArrival, WHATSAPP_NUMBER } from './paymentInstructions';
import { loadCover, wrap } from './ticketImage';
import { bookSource } from './bookSource';

export function shortSummary(description?: string): string {
  const text = (description ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
  if (!text || /^(?:descripci[oó]n no disponible|no disponible|sin (?:resumen|descripci[oó]n))[.!]?$/i.test(text)) return '';
  if (text.length <= 220) return text;
  const excerpt = text.slice(0, 217).replace(/\s+\S*$/, '').trimEnd();
  return `${excerpt || text.slice(0, 217)}…`;
}

export async function createBookCardImage(book: Book): Promise<{ blob: Blob; missingCover: boolean }> {
  await document.fonts.ready;
  const cover = await loadCover(book.imageUrl);
  const canvas = document.createElement('canvas');
  const renderer = canvas.getContext('2d');
  if (!renderer) throw new Error('Este navegador no permite generar la tarjeta.');
  const context: CanvasRenderingContext2D = renderer;
  const width = 540, inset = 30, contentWidth = width - inset * 2;
  const operations: (() => void)[] = [];
  const source = bookSource(book.source).id;
  const tones: Record<string, string> = { amazon: '#fff1b8', buscalibre: '#ffe0c9', abebooks: '#dfeeda', tobeiradeoza: '#ebdef8', mercadolibre: '#dcecf9', gandhi: '#f8dddd', libreroenandanzas: '#d8efea' };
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
  box(inset, 80, contentWidth, 275, tones[source] ?? '#e7e9d9');
  if (cover) operations.push(() => {
    const ratio = Math.min(400 / cover.naturalWidth, 245 / cover.naturalHeight);
    const w = cover.naturalWidth * ratio, h = cover.naturalHeight * ratio;
    context.drawImage(cover, (width - w) / 2, 95 + (245 - h) / 2, w, h);
  });
  else {
    box(190, 106, 160, 224, '#344d2b');
    operations.push(() => { context.font = '38px Georgia'; context.fillStyle = '#e1e8bb'; context.fillText('LBM', 222, 230); });
  }
  let y = 377;
  y += text(book.title, y, '29px Georgia', '#263b22', 34) + 9;
  y += text(book.author, y, '13px Arial', '#6b7d54', 18) + 18;
  box(inset, y, contentWidth, 1, '#c5cead'); y += 18;
  const price = Number.isFinite(book.price) && book.price > 0
    ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(book.price)
    : 'Consultar precio';
  y += text(book.priceIncludesShipping === false ? 'PRECIO ESTIMADO · MXN' : 'PRECIO · MXN', y, '10px Arial', '#75855e', 15) + 5;
  y += text(price, y, '32px Georgia', '#754126', 38) + 10;
  y += text(`Llegada estimada: ${estimatedArrival(book)}`, y, '12px Arial', '#5d7348', 18) + 16;
  const summary = shortSummary(book.description);
  if (summary) {
    y += text('SOBRE ESTE LIBRO', y, 'bold 10px Arial', '#6e8055', 15) + 7;
    y += text(summary, y, '13px Arial', '#526747', 20) + 17;
  }
  box(inset, y, contentWidth, 1, '#c5cead'); y += 17;
  y += text(`Escríbenos por WhatsApp: +${WHATSAPP_NUMBER}`, y, 'bold 12px Arial', '#344c2a', 17) + 7;
  y += text(book.priceIncludesShipping === false ? 'Envío a México y precio total por confirmar con la librería.' : 'Confirma disponibilidad y entrega con la librería.', y, '10px Arial', '#78876a', 15) + 25;
  const scale = Math.min(2, 16000 / y, Math.sqrt(12_000_000 / (width * y)));
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(y * scale);
  context.scale(scale, scale); context.fillStyle = '#fcf8eb'; context.fillRect(0, 0, width, y);
  operations.forEach(draw => draw());
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('No se pudo generar el PNG.')), 'image/png'));
  return { blob, missingCover: !cover };
}
