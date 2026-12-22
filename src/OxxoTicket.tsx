import {Edition,Support} from './Trust';
import { browserDownload } from './services/cardDownload';
import { useEffect, useRef, useState } from 'react';
import { withDeliveryBase } from './services/delivery';
import type { Book } from './types';
import { contactLink, estimatedArrival, hasPendingShipping, OXXO_BANK, OXXO_CARDHOLDER, OXXO_DEPOSIT_DISPLAY, OXXO_DEPOSIT_NUMBER, paymentAmount, paymentTotal } from './services/paymentInstructions';
import { bookSource } from './services/bookSource';
import { createTicketImage } from './services/ticketImage';
import type { TicketImage } from './services/ticketImage';

export function TicketBookImage({ book }: { book: Book }) {
  const [failed, setFailed] = useState(false);
  return book.imageUrl && !failed ? <img src={book.imageUrl} alt={`Portada de ${book.title}`} onError={() => setFailed(true)} /> : <div className="ticket-cover-fallback" aria-hidden="true">LBM</div>;
}

export function OxxoTicket({ book, books: selectedBooks, onClose }: { book?: Book; books?: Book[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState('');
  const [exporting, setExporting] = useState('');
  const [imageStatus, setImageStatus] = useState('');
  const imageTask = useRef<{ key: string; promise: Promise<TicketImage> } | null>(null);
  const [books] = useState(()=>(selectedBooks ?? (book ? [book] : [])).map(item=>withDeliveryBase(item)));
  const amount = paymentTotal(books);
  const summary = books.map((item, index) => `${index + 1}. «${item.title}» ×${item.quantity||1} — ${paymentAmount(item)?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(item.price*(item.quantity||1)):'Total con envío por confirmar'}`).join('\n');
  const message = amount
    ? `Hola, quiero confirmar mi pedido y compartir mi comprobante de OXXO:\n${summary}\nTotal: ${amount}.`
    : `Hola, quiero confirmar disponibilidad, total con envío y llegada antes de pagar en OXXO:\n${summary}`;

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  async function copyNumber() {
    try { await navigator.clipboard.writeText(OXXO_DEPOSIT_NUMBER); setCopied('Número copiado'); }
    catch { setCopied('Selecciona el número para copiarlo.'); }
  }

  function getImage() {
    const key = JSON.stringify(books);
    if (!imageTask.current || imageTask.current.key !== key) {
      const promise = createTicketImage(books);
      imageTask.current = { key, promise };
      promise.catch(() => { if (imageTask.current?.promise === promise) imageTask.current = null; });
    }
    return imageTask.current.promise;
  }

  async function exportImage(action: 'copy' | 'download') {
    if (exporting) return;
    setExporting(action); setImageStatus('Preparando la imagen del ticket…');
    try {
      if (action === 'copy') {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          setImageStatus('Este navegador no permite copiar imágenes. Usa «Descargar PNG» y adjunta la imagen en Messenger.');
          return;
        }
        // Start clipboard.write inside the click gesture; Safari can then await the PNG.
        const pending = getImage();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending.then(result => result.blob) })]);
        const result = await pending;
        setImageStatus(`Imagen copiada. Pégala en Messenger con Ctrl+V.${result.missingCovers ? ' Algunas portadas no pudieron cargarse; los datos del ticket están completos.' : ''}`);
      } else {
        const result = await getImage();
        browserDownload(result.blob,`ticket-libreria-${Date.now()}.png`);
        setImageStatus(`Imagen descargada. Puedes adjuntarla en Messenger.${result.missingCovers ? ' Algunas portadas no pudieron cargarse; los datos del ticket están completos.' : ''}`);
      }
    } catch {
      setImageStatus(action === 'copy' ? 'No se pudo copiar la imagen. Permite el acceso al portapapeles o usa «Descargar PNG».' : 'No se pudo generar la imagen. Reintenta en unos momentos.');
    } finally { setExporting(''); }
  }

  return <dialog ref={dialog} className="oxxo-dialog" data-analytics-area="ticket" aria-labelledby="ticket-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="ticket-sheet source-frame" data-source={bookSource(books.length === 1 ? books[0].source : '').id}>
      <button type="button" className="ticket-close" aria-label="Cerrar instrucciones de pago" onClick={onClose}>×</button>
      <header className="ticket-header"><div className="ticket-brand-line"><img className="oxxo-mark" src="/images/oxxo-original.png" alt="OXXO" width={128} height={65} /><p>Los libros de<br />la buena memoria</p></div><h2 id="ticket-title">Tu ticket de pago</h2><span className="ticket-kicker">OXXO o transferencia · MXN</span></header>
      <p className="ticket-item-count">{books.reduce((n,item)=>n+(item.quantity||1),0)} ejemplares · {books.length} {books.length===1?'título':'títulos'}</p>
      <div className="ticket-items">{books.map(item => <div className="ticket-line" key={item.id}>
        <TicketBookImage book={item} />
        <div className="ticket-line-info"><h3>{item.title} ×{item.quantity||1}</h3><Edition book={item}/><small>Llegada: {estimatedArrival(item)}</small></div>
        <div className="ticket-line-price"><small>Subtotal</small><strong>{paymentAmount(item)?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(item.price*(item.quantity||1)):'Por confirmar'}</strong></div>
      </div>)}</div>
      <dl className="ticket-totals"><div className="ticket-total"><dt>{amount ? 'Total a depositar' : 'Total con envío'}</dt><dd>{amount || 'Por confirmar'}</dd></div></dl>
      {amount ? <>
        <p className="ticket-before-pay">Antes de depositar, revisa la edición, el estado y la cantidad. {hasPendingShipping(books) ? 'Hay gastos de envío por confirmar. Puedes consultarlos por WhatsApp antes de depositar.' : 'El envío está incluido.'} Si necesitas una edición específica, confírmala con nosotros.</p>
        <Support/><section className="deposit-card" aria-label="Datos bancarios para el depósito">
          <div className="deposit-card-top"><strong>{OXXO_BANK}</strong><span>Depósito en efectivo</span></div>
          <span className="deposit-chip" aria-hidden="true" />
          <p>Número para depósito</p><strong className="deposit-number">{OXXO_DEPOSIT_DISPLAY}</strong>
          <div className="deposit-cardholder"><span>Tarjetahabiente</span><strong>{OXXO_CARDHOLDER}</strong></div>
          <p className="deposit-authorized"><strong>Esta es la única cuenta autorizada para recibir pagos.</strong> Evita fraudes: no deposites a otras cuentas ni entregues dinero a colaboradores.</p>
          <div className="deposit-card-bottom"><span>Los libros de la buena memoria</span><button type="button" onClick={copyNumber}>Copiar número</button></div>
        </section>
        <p className="ticket-copy-status" role="status">{copied}</p>
        <p className="ticket-instructions">Paga en OXXO o por transferencia a la cuenta autorizada y envíanos tu comprobante por WhatsApp para continuar con tu envío.</p>
        <p className="ticket-commission">OXXO puede cobrar una comisión adicional en caja. Consúltala antes de pagar.</p>
      </> : <p className="ticket-pending">Primero te confirmaremos el precio total y el envío. Así podrás hacer tu depósito con el importe correcto.</p>}
      <div className="ticket-security"><span aria-hidden="true">✓</span><p><strong>Tus datos bancarios se quedan contigo.</strong> No te pedimos tu tarjeta, NIP, CVV ni contraseñas.</p></div>
      <a className="ticket-whatsapp" href={contactLink(message)} target="_blank" rel="noreferrer">{amount ? 'Confirmar pedido / enviar comprobante' : 'Confirmar total por WhatsApp'} <span>↗</span></a>
      <div className="ticket-image-tools"><button type="button" disabled={!!exporting} data-analytics="ticket_copy" onClick={() => exportImage('copy')}>{exporting === 'copy' ? 'Copiando imagen…' : 'Copiar ticket como imagen'}</button><button type="button" disabled={!!exporting} data-analytics="ticket_download" onClick={() => exportImage('download')}>{exporting === 'download' ? 'Preparando PNG…' : 'Descargar PNG'}</button></div>
      <p className="ticket-image-status" role="status">{imageStatus}</p>
      <div className="ticket-tools"><button type="button" onClick={() => window.print()}>Guardar o imprimir ticket</button><button type="button" onClick={onClose}>Volver</button></div>
      <p className="ticket-footnote">Esta ficha contiene instrucciones de depósito. No acredita un pago ni confirma una reserva.</p>
    </div>
  </dialog>;
}
