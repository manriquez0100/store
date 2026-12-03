import { useEffect, useRef, useState } from 'react';
import type { Book } from './types';
import { contactLink, estimatedArrival, OXXO_BANK, OXXO_CARDHOLDER, OXXO_DEPOSIT_DISPLAY, OXXO_DEPOSIT_NUMBER, paymentAmount } from './services/paymentInstructions';
import { bookSource } from './services/bookSource';

export function OxxoTicket({ book, onClose }: { book: Book; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const amount = paymentAmount(book);
  const message = amount
    ? `Hola, quiero confirmar mi pedido de «${book.title}», por ${amount}, y compartir mi comprobante de OXXO.`
    : `Hola, quiero confirmar disponibilidad, total con envío y llegada de «${book.title}» antes de pagar en OXXO.`;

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

  return <dialog ref={dialog} className="oxxo-dialog" aria-labelledby="ticket-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="ticket-sheet source-frame" data-source={bookSource(book.source).id}>
      <button type="button" className="ticket-close" aria-label="Cerrar instrucciones de pago" onClick={onClose}>×</button>
      <header className="ticket-header"><div className="ticket-brand-line"><span className="oxxo-mark">OXXO</span><p>Los libros de<br />la buena memoria</p></div><h2 id="ticket-title">Tu ticket de pago</h2><span className="ticket-kicker">Depósito en efectivo · MXN</span></header>
      <div className="ticket-book">
        {book.imageUrl && !imageFailed ? <img src={book.imageUrl} alt={`Portada de ${book.title}`} onError={() => setImageFailed(true)} /> : <div className="ticket-cover-fallback" aria-hidden="true">LBM</div>}
        <div><p>El libro que encontramos para ti</p><h3>{book.title}</h3><span>{book.author}</span></div>
      </div>
      <dl className="ticket-totals"><div className="ticket-total"><dt>{amount ? 'Total a depositar' : 'Total con envío'}</dt><dd>{amount || 'Por confirmar'}</dd></div><div><dt>Llegada estimada</dt><dd>{estimatedArrival(book)}</dd></div></dl>
      {amount ? <>
        <p className="ticket-before-pay">Antes de pagar, confirma disponibilidad y entrega con nosotros.</p>
        <section className="deposit-card" aria-label="Datos bancarios para el depósito">
          <div className="deposit-card-top"><strong>{OXXO_BANK}</strong><span>Depósito en efectivo</span></div>
          <span className="deposit-chip" aria-hidden="true" />
          <p>Número para depósito</p><strong className="deposit-number">{OXXO_DEPOSIT_DISPLAY}</strong>
          <div className="deposit-cardholder"><span>Tarjetahabiente</span><strong>{OXXO_CARDHOLDER}</strong></div>
          <p className="deposit-authorized"><strong>Esta es la única cuenta autorizada para recibir pagos.</strong> Evita fraudes: no deposites a otras cuentas ni entregues dinero a colaboradores.</p>
          <div className="deposit-card-bottom"><span>Los libros de la buena memoria</span><button type="button" onClick={copyNumber}>Copiar número</button></div>
        </section>
        <p className="ticket-copy-status" role="status">{copied}</p>
        <p className="ticket-instructions">Deposita en OXXO y envíanos la foto del comprobante por WhatsApp para continuar con tu envío.</p>
        <p className="ticket-commission">OXXO puede cobrar una comisión adicional en caja. Consúltala antes de pagar.</p>
      </> : <p className="ticket-pending">Primero te confirmaremos el precio total y el envío. Así podrás hacer tu depósito con el importe correcto.</p>}
      <div className="ticket-security"><span aria-hidden="true">✓</span><p><strong>Tus datos bancarios se quedan contigo.</strong> No te pedimos tu tarjeta, NIP, CVV ni contraseñas.</p></div>
      <a className="ticket-whatsapp" href={contactLink(message)} target="_blank" rel="noreferrer">{amount ? 'Confirmar pedido / enviar comprobante' : 'Confirmar total por WhatsApp'} <span>↗</span></a>
      <div className="ticket-tools"><button type="button" onClick={() => window.print()}>Guardar o imprimir ticket</button><button type="button" onClick={onClose}>Volver al libro</button></div>
      <p className="ticket-footnote">Esta ficha contiene instrucciones de depósito. No acredita un pago ni confirma una reserva.</p>
    </div>
  </dialog>;
}
