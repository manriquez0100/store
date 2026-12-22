import type {Book} from './types';
import type {Purchase} from './services/mercadoPago';
import {contactLink, WHATSAPP_NUMBER, estimatedArrival} from './services/paymentInstructions';
import {bibliographicText as clean} from './services/readingShelf';
import {formatMoney} from './services/money';
import {shippingIncludedInPrice} from './services/bookSource';
import './trust.css';

const commitment='Si la paquetería confirma que el paquete se extravió y que ya no es posible entregarlo, te devolveremos el importe total pagado.';
export function Contact({message='Hola, tengo una duda sobre mi compra.'}:{message?:string}){
  return <div className="care-links">
    <a href={contactLink(message)} target="_blank" rel="noreferrer">WhatsApp ↗</a>
    <a href={'tel:+'+WHATSAPP_NUMBER}>477 137 6775</a>
    <a href="https://m.me/367726907539324" target="_blank" rel="noreferrer">Messenger ↗</a>
  </div>;
}

export function Policies(){
  return <div className="care-policies">
    <details><summary>Compra, envío y reembolsos</summary>
      <p>La búsqueda no te obliga a comprar. Revisa edición, estado, cantidad, entrega y total antes de pagar. El pago es anticipado. Si eliges OXXO o transferencia, guarda el comprobante y envíanos una foto por WhatsApp para validar el pago. Si el ejemplar deja de estar disponible, te avisaremos y devolveremos el importe pagado por él. Solo aceptaremos una sustitución con tu autorización.</p>
      <p>Los plazos son estimados. Si tu pedido se retrasa, comparte el folio o la guía por WhatsApp o correo. Abriremos una aclaración con la paquetería y te informaremos de su respuesta. Un retraso por sí solo no confirma un extravío.</p>
      <p><strong>{commitment}</strong> Iniciaremos el reembolso en un máximo de 15 días naturales a partir de la confirmación por escrito de la paquetería. Te enviaremos el comprobante. El tiempo de acreditación depende de tu banco o medio de pago.</p>
      <p>Para Mercado Pago gestionaremos la devolución desde la compra. Para OXXO o transferencia, verificaremos tu comprobante y acordaremos contigo el medio de devolución. Si recibes otro libro o llega dañado, contáctanos con tu folio y, si puedes, fotos para revisar el caso.</p>
    </details>
    <details><summary>Privacidad y prevención de fraude</summary>
      <p>Los libros de la buena memoria, librería independiente en León, Guanajuato, usa tu nombre, teléfono, correo y domicilio para gestionar el pedido, coordinar el envío y atenderte. No vendemos tus datos.</p>
      <p>Compartimos con proveedores y paqueterías los datos necesarios para entregar. Mercado Pago recibe los datos necesarios para procesar el pago. Si activas la detección de dirección, BigDataCloud recibe tu ubicación aproximada.</p>
      <p>Registramos búsquedas, visitas y clics para mejorar la tienda. Guardamos el carrito en tu navegador. Los avisos opcionales de búsqueda se usan solo para esa consulta. El seguimiento por nombre, título o folio puede mostrar tu nombre, libro, cantidad, fechas y estado a quien encuentre la coincidencia.</p>
      <p>Nunca te pediremos contraseñas, NIP ni códigos bancarios. Para consultar, corregir o solicitar la eliminación de tus datos, escribe a <a href="mailto:Manriquez010@outlook.com">Manriquez010@outlook.com</a>.</p>
    </details>
  </div>;
}

const steps=[
  ['Nos dices qué buscas','Revisamos el catálogo. Si no hay coincidencias, registramos la búsqueda mundial y te damos un enlace privado para seguirla.'],
  ['Revisas el ejemplar','Compara la ficha, imágenes, estado y precio. Si buscas una edición concreta, pide que la verifiquemos antes de pagar.'],
  ['Confirmamos tu compra','Paga en Mercado Pago o envíanos el comprobante de OXXO o transferencia. Tras verificar el pago, te confirmamos el pedido y la llegada estimada.'],
  ['Preparamos el pedido','Gestionamos el ejemplar y actualizamos el avance. Puedes consultarlo con tu nombre, título o folio.'],
  ['Seguimos el envío','Al despacharlo, te compartimos la paquetería y la guía cuando estén disponibles.'],
  ['Recibes tu libro','Cuéntanos si llegó bien. Si algo no coincide, te ayudamos a resolverlo. Compartir tu opinión es voluntario.']
];
export function Journey({track}:{track:()=>void}){
  return <section className="care-journey" id="como-comprar">
    <p className="eyebrow">De la primera búsqueda a tu puerta</p><h2>Comprar con confianza</h2>
    <ol>{steps.map(([title,body])=><li key={title}><strong>{title}</strong><p>{body}</p></li>)}</ol>
    <aside><strong>Nuestro compromiso de entrega</strong><p>{commitment}</p><button type="button" onClick={track}>Consultar mi pedido →</button></aside>
    <Policies/><Contact/>
  </section>;
}

export function Support({message}:{message?:string}){
  return <section className="care-support">
    <strong>Atención personalizada</strong>
    <p>No estás solo después de comprar. Te atendemos antes, durante y después de recibir tu libro. Podrás consultar el avance y te compartiremos la guía cuando esté disponible.</p>
    <Contact message={message}/><p>{commitment}</p><Policies/>
  </section>;
}

export function Edition({book}:{book:Book}){
  const info=[clean(book.author),clean(book.publisher),clean(book.edition),clean(book.year),clean(book.format),clean(book.condition),clean(book.isbn)&&'ISBN '+book.isbn].filter(Boolean);
  return <small className="care-edition">{[...info,...(clean(book.edition)?[]:['Edición por confirmar'])].join(' · ')}</small>;
}

export function Review({books}:{books:Book[]}){
  const total=books.length?formatMoney(books.reduce((sum,b)=>sum+Math.round(b.price*100)*(b.quantity||1),0)/100):null;
  return <section className="care-review"><h3>Resumen de tu pedido</h3>
    {books.map(b=><div className="care-item" key={b.id}>
      {b.imageUrl&&<img src={b.imageUrl} alt="" referrerPolicy="no-referrer"/>}
      <div><strong>{b.title} ×{b.quantity||1}</strong><Edition book={b}/><small>Llegada estimada · {estimatedArrival(b)}</small></div>
      <b>{formatMoney(b.price*(b.quantity||1))}</b>
    </div>)}
    <p>Envío {books.some(b=>!shippingIncludedInPrice(b.source,b.priceIncludesShipping))?'por confirmar por separado. Puedes consultarlo por WhatsApp':total?'incluido en el total de Mercado Pago':'por confirmar'} · <strong>Total {total||'por confirmar'} MXN</strong></p>
    <label className="care-check"><input type="checkbox" required/>Revisé los ejemplares y cantidades. Si necesito una edición específica, ya la confirmé con la librería.</label>
  </section>;
}

export function Receipt({order}:{order:Purchase}){
  const receipt=['Los libros de la buena memoria · León, Guanajuato','Confirmación de compra · Mercado Pago','Pedido '+order.id,
    ...order.items.map(i=>i.title+' ×'+(i.quantity||1)+' · '+formatMoney(i.unitCents*(i.quantity||1)/100)+' MXN · '+i.delivery),
    'Total pagado '+formatMoney(order.totalCents/100)+' MXN','Atención 477 137 6775 · Manriquez010@outlook.com'].join('\n');
  return <a className="care-receipt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(receipt)} download={'compra-'+order.id+'.txt'}>Descargar confirmación de compra</a>;
}
