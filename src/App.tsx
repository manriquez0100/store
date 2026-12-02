import { useEffect, useMemo, useRef, useState } from 'react';
import { getCatalogPage, getCatalogBook } from './services/catalogRepository';
import type { CatalogOrder } from './services/catalogRepository';
import { CatalogReach } from './CatalogReach';
import { OxxoTicket } from './OxxoTicket';
import { contactLink, estimatedArrival, WHATSAPP_NUMBER } from './services/paymentInstructions';
import { bookSource } from './services/bookSource';
import type { Book } from './types';

const BOOKS_PER_PAGE = 20;
const PAGE_BUTTONS = 10;
const paypalPaymentUrl = import.meta.env.VITE_PAYPAL_PAYMENT_URL ?? 'https://www.paypal.com/';

function selectedBookId() {
  return location.hash.startsWith('#/libro/') ? location.hash.slice('#/libro/'.length) || null : null;
}

function money(amount: number) {
  return amount > 0
    ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(amount)
    : 'Consultar precio';
}

function Cover({ book, large = false, imageUrl = book.imageUrl, imageAlt }: { book: Book; large?: boolean; imageUrl?: string; imageAlt?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  const hasImage = Boolean(imageUrl?.trim()) && !failed;
  return (
    <div className="branded-cover">
      <p className="cover-brand">Los libros de la buena memoria</p>
      <div className={`book-cover ${book.coverTone} ${large ? 'book-cover-large' : ''} ${hasImage ? 'has-photo' : ''}`}>
      {hasImage && <img className="book-photo" src={imageUrl} alt={imageAlt || `Portada de ${book.title}`} loading={large ? 'eager' : 'lazy'} onError={() => setFailed(true)} />}
      {!hasImage && <><span className="cover-stamp">LBM</span><strong>{book.title}</strong><small>{book.author}</small></>}
      {hasImage && <span className="cover-stamp image-stamp">LBM</span>}
      </div>
    </div>
  );
}

export function BookGallery({ book, large = false, onOpen }: { book: Book; large?: boolean; onOpen?: () => void }) {
  const images = [...new Set([book.imageUrl, ...(book.imageUrls || [])].filter((url): url is string => !!url?.trim()))];
  const [index, setIndex] = useState(0);
  const current = Math.min(index, Math.max(0, images.length - 1));
  useEffect(() => setIndex(0), [book.id]);
  const cover = <Cover book={book} large={large} imageUrl={images[current]} imageAlt={`Foto ${current + 1} de ${images.length} de ${book.title}`} />;
  return <div className={`book-gallery ${large ? 'book-gallery-large' : ''}`} role="group" aria-roledescription="carrusel" aria-label={`Imágenes de ${book.title}`}>
    {onOpen ? <button className="cover-button" onClick={onOpen} aria-label={`Ver ${book.title}`}>{cover}</button> : cover}
    {images.length > 1 && <>
      <button type="button" className="gallery-arrow gallery-prev" aria-label={`Imagen anterior de ${book.title}`} onClick={() => setIndex((current + images.length - 1) % images.length)}>{'<'}</button>
      <button type="button" className="gallery-arrow gallery-next" aria-label={`Siguiente imagen de ${book.title}`} onClick={() => setIndex((current + 1) % images.length)}>{'>'}</button>
      <span className="gallery-count" aria-live="polite" aria-atomic="true">{current + 1} / {images.length}</span>
    </>}
  </div>;
}

function Pagination({ currentPage, totalPages, onPageChange }: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const firstPage = Math.max(1, Math.min(currentPage, totalPages - PAGE_BUTTONS + 1));
  const lastPage = Math.min(firstPage + PAGE_BUTTONS - 1, totalPages);

  return <nav className="pagination" aria-label="Paginación del catálogo">
    <button type="button" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1}>← Anterior</button>
    <div className="pagination-pages">
      {firstPage > 1 && <span className="pagination-ellipsis" aria-label="Más páginas anteriores">…</span>}
      {Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index).map((page) => (
        <button type="button" key={page} className={page === currentPage ? 'is-current' : ''} onClick={() => onPageChange(page)} aria-current={page === currentPage ? 'page' : undefined} aria-label={`Página ${page}`}>
          {page}
        </button>
      ))}
      {lastPage < totalPages && <span className="pagination-ellipsis" aria-label="Más páginas siguientes">…</span>}
    </div>
    <button type="button" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages}>Siguiente →</button>
  </nav>;
}

function StoreHeader({ query, onChange, onSearch, onHome, onHow, onBack }: {
  query: string; onChange: (value: string) => void; onSearch: () => void;
  onHome: () => void; onHow: () => void; onBack?: () => void;
}) {
  return <header className="site-header store-header">
    <div className="header-row"><button className="brand" onClick={onHome} aria-label="Ir al inicio"><span>LBM</span><b>Los libros de<br />la buena memoria</b></button>
      <nav>{onBack && <button className="back-link" onClick={onBack}>← Volver a resultados</button>}<button className="header-how" onClick={onHow}>Cómo funciona</button><a className="header-cta" href={contactLink('Hola, quisiera ayuda para encontrar un libro.')} target="_blank" rel="noreferrer">Hablemos por WhatsApp ↗</a></nav>
    </div>
    <form className="catalog-search" role="search" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <label htmlFor="book-search" className="sr-only">Busca un título, autor o tema</label><span className="search-symbol" aria-hidden="true">⌕</span>
      <input id="book-search" value={query} onChange={event => onChange(event.target.value)} placeholder="¿Qué libro llevas tiempo buscando? Título, autor o tema…" autoComplete="off" />
      {query && <button type="button" className="clear-search" aria-label="Borrar búsqueda" onClick={() => onChange('')}>×</button>}
      <button type="submit" className="search-submit">Buscar <span aria-hidden="true">→</span></button>
    </form>
    <p className="search-reassurance"><span className="search-world">Libros de todo el mundo · </span><strong>Paga en OXXO sin ingresar tus datos bancarios</strong></p>
  </header>;
}

function ServiceIntro({ onHow }: { onHow: () => void }) {
  return <section className="hero service-hero">
    <div className="hero-copy"><p className="eyebrow">Fundada en 2021 · Librería independiente en México</p><h1>Los libros de<br /><em>la buena memoria.</em></h1><p className="service-promise"><strong>Especialistas en libros raros, descatalogados y difíciles de encontrar.</strong> Buscamos en librerías de todo el mundo y llevamos ese libro hasta tu puerta.</p>
      <div className="service-proof"><span><b>750+</b> títulos encontrados</span><span><b>Desde 2021</b> conectando lectores y libros</span></div>
      <button className="hero-how" onClick={onHow}>Así encontramos tu próximo libro <span>↗</span></button>
    </div>
    <aside className="hero-payment"><div className="hero-payment-top"><span className="oxxo-mark">OXXO</span><span>A tu ritmo.<br />Con tranquilidad.</span></div><p className="eyebrow">Tu libro también se puede pagar en efectivo</p><h2>Los datos de tu tarjeta<br /><em>se quedan contigo.</em></h2><p>Haz tu depósito en OXXO, envíanos la foto del comprobante por WhatsApp y te acompañamos hasta la entrega.</p><div className="payment-points"><span>✓ Sin ingresar datos bancarios en la web</span><span>✓ Atención de persona a persona</span><span>✓ Total y entrega estimada antes de pagar</span></div></aside>
  </section>;
}

function HowItWorks() {
  return <section className="how-it-works" id="como-funciona">
    <div className="how-heading"><p className="eyebrow">No somos una librería de un solo estante</p><h2>Buscamos más lejos<br /><em>para acercarte tu libro.</em></h2><p>Fundada en 2021, nuestra librería ha encontrado más de 750 títulos. Los agotados, los raros y los que ya dabas por perdidos también merecen una búsqueda.</p></div>
    <div className="how-steps"><article><span>01</span><h3>Cuéntanos cuál buscas</h3><p>Escribe el título o el autor. Si no aparece en el catálogo, escríbenos: hacemos búsquedas personalizadas.</p></article><article><span>02</span><h3>Lo rastreamos por el mundo</h3><p>Consultamos distintas librerías y te confirmamos el ejemplar, su precio y la llegada estimada.</p></article><article><span>03</span><h3>Paga como te dé tranquilidad</h3><p>Puedes depositar en OXXO sin ingresar datos bancarios en esta página. Después seguimos tu pedido por WhatsApp.</p></article></div>
    <div className="oxxo-explainer" id="pago-oxxo"><span className="oxxo-mark">OXXO</span><div><h3>Un depósito, un comprobante y seguimos en contacto.</h3><p>En cada libro encontrarás «Pagar en OXXO»: abre tu ticket con el importe, la llegada estimada y los datos para depositar. No pedimos NIP, CVV ni contraseñas.</p></div><a href={contactLink('Hola, quisiera conocer cómo funciona la búsqueda de libros y el pago en OXXO.')} target="_blank" rel="noreferrer">Resolvemos tus dudas ↗</a></div>
  </section>;
}

function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(selectedBookId);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState<CatalogOrder>('relevance');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<string[]>([]);
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [appliedQuery, setAppliedQuery] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const lastRefresh = useRef(0);

  function refreshCatalog() {
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
  }

  useEffect(() => {
    const onHashChange = () => setSelectedId(selectedBookId());
    addEventListener('hashchange', onHashChange);
    return () => removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { setAppliedQuery(query); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (selectedId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    const force = refreshVersion !== lastRefresh.current;
    lastRefresh.current = refreshVersion;
    getCatalogPage(page, appliedQuery, selectionVersion, force, appliedQuery.trim() ? order : 'relevance').then(result => {
      if (cancelled) return;
      setBooks(result.books); setTotal(result.total); setCatalogTotal(result.catalogTotal);
      setCategories(result.categories);
      if (result.page !== page) setPage(result.page);
    }).catch((cause: Error) => { if (!cancelled) setError(cause.message); })
      .finally(() => { if (!cancelled) { setLoading(false); setRefreshing(false); } });
    return () => { cancelled = true; };
  }, [page, appliedQuery, selectionVersion, refreshVersion, selectedId, order]);

  useEffect(() => {
    if (!selectedId) { setDetailBook(null); return; }
    let cancelled = false;
    setLoading(true); setError('');
    getCatalogBook(selectedId).then(book => { if (!cancelled) setDetailBook(book); })
      .catch((cause: Error) => { if (!cancelled) setError(cause.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId]);

  const selectedBook = books.find((book) => book.id === selectedId) ?? (detailBook?.id === selectedId ? detailBook : null);
  const totalPages = Math.ceil(total / BOOKS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageBooks = books;
  const themes = useMemo(() => {
    return [
      { label: 'Todos los libros', search: '' },
      ...categories.map((category) => ({ label: category, search: category })),
    ];
  }, [categories]);
  const normalizedQuery = query.trim().toLocaleLowerCase('es-MX');
  const openBook = (id: string) => { location.hash = `/libro/${id}`; scrollTo({ top: 0, behavior: 'smooth' }); };
  const goHome = () => { location.hash = ''; setSelectedId(null); setQuery(''); setAppliedQuery(''); setPage(1); scrollTo({ top: 0, behavior: 'instant' }); };
  const beginSearch = (value: string) => {
    setQuery(value);
    if (selectedId) { location.hash = ''; setSelectedId(null); }
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const submitSearch = () => { if (selectedId) { location.hash = ''; setSelectedId(null); } setAppliedQuery(query); setPage(1); refreshCatalog(); scrollTo({ top: 0, behavior: 'instant' }); };
  const backToResults = () => { location.hash = ''; setSelectedId(null); scrollTo({ top: 0, behavior: 'instant' }); };
  const showHow = () => { goHome(); requestAnimationFrame(() => document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' })); };
  const searching = Boolean(query.trim());
  const pendingSearch = loading || query !== appliedQuery;

  return <main className={`store-page ${searching ? 'is-searching' : ''}`}>
    <StoreHeader query={query} onChange={beginSearch} onSearch={submitSearch} onHome={goHome} onHow={showHow} onBack={selectedId ? backToResults : undefined} />
    {selectedId ? selectedBook ? <BookDetail key={selectedBook.id} book={selectedBook} /> : <section className="detail-state"><p role="status">{error || 'Buscando la ficha del libro…'}</p><button className="back-link" onClick={backToResults}>← Volver al catálogo</button></section> : <>
    {!searching && <ServiceIntro onHow={showHow} />}
    <section className="catalog" id="catalogo">
      <div className="catalog-layout">
        <aside className="theme-panel" aria-label="Temas del catálogo">
          <p className="eyebrow">Explora por tema</p>
          <div className="theme-list">
            {themes.map((theme) => {
              const active = normalizedQuery === theme.search.toLocaleLowerCase('es-MX');
              return <button className={`theme-button ${active ? 'is-active' : ''}`} key={theme.search || 'all'} onClick={() => { beginSearch(theme.search); setAppliedQuery(theme.search); setPage(1); }}>{theme.label}<span>→</span></button>;
            })}
          </div>
        </aside>
        <div className="catalog-content" aria-busy={pendingSearch}>
          <div className="catalog-top"><div><p className="eyebrow">{searching ? 'Tu búsqueda, aquí mismo' : 'La estantería'}</p><h2>{searching ? 'Los libros que encontramos' : 'Encuentra tu próximo libro'}</h2></div><a className="catalog-help" href={contactLink(`Hola, busco un ejemplar de «${query || 'un libro difícil de encontrar'}». ¿Me ayudan a encontrarlo?`)} target="_blank" rel="noreferrer">¿No aparece? Lo buscamos para ti ↗</a></div>
          <div className="catalog-meta"><span>{pendingSearch ? 'Consultando títulos…' : `${total} ${total === 1 ? 'título' : 'títulos'} disponibles · ${BOOKS_PER_PAGE} por página`}</span>{!query && <button className="refresh-selection" onClick={() => { setSelectionVersion((version) => version + 1); setPage(1); }}>↻ Ver otra selección</button>}<span>Envíos a todo México · Pago en OXXO</span></div>
          {pendingSearch && <p className="status" role="status">Buscando ese libro para ti…</p>}
          <div className="catalog-controls">
          {searching && <label className="price-order" htmlFor="catalog-order">Ordenar por
            <select id="catalog-order" value={order} onChange={event => { setOrder(event.target.value as CatalogOrder); setPage(1); }}>
              <option value="relevance">Relevancia</option>
              <option value="price-asc">Precio: menor a mayor</option>
              <option value="price-desc">Precio: mayor a menor</option>
            </select>
          </label>}
          <button className="refresh-selection" disabled={loading || refreshing} onClick={refreshCatalog}>
            {refreshing ? 'Actualizando catálogo…' : 'Actualizar catálogo'}
          </button>
          </div>
          {error && <p className="status error">{error}</p>}
          {!pendingSearch && !error && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next => { setPage(next); scrollTo({ top: 0, behavior: 'instant' }); }} />}
          {!pendingSearch && !error && <div className="book-grid">{pageBooks.map((book) => <article className="book-card source-frame" data-source={bookSource(book.source).id} key={book.id}><BookGallery book={book} onOpen={() => openBook(book.id)} /><div className="book-card-info">{book.badge && <span className="tag">{book.badge}</span>}<p>{book.author}</p><h3>{book.title}</h3>{book.priceIncludesShipping === false && <small className="card-shipping-note">Precio estimado · envío por confirmar</small>}<div><strong>{money(book.price)}</strong><button onClick={() => openBook(book.id)} aria-label={`Ver ${book.title}`}>Ver libro <span>→</span></button></div></div></article>)}</div>}
          {!pendingSearch && !error && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next => { setPage(next); scrollTo({ top: 0, behavior: 'instant' }); }} />}
          {!pendingSearch && !error && total === 0 && <div className="empty-search"><h3>Que no esté aquí no significa que no exista.</h3><p>Los libros raros y descatalogados son nuestra especialidad. Cuéntanos cuál buscas y revisaremos otras librerías alrededor del mundo.</p><a className="primary-link" href={contactLink(`Hola, no encontré «${query}» en el catálogo. ¿Podrían ayudarme a buscarlo?`)} target="_blank" rel="noreferrer">Pedir una búsqueda personalizada ↗</a></div>}
        </div>
      </div>
    </section>
    {!searching && <><HowItWorks /><div className="catalog-world"><CatalogReach total={catalogTotal === null ? null : catalogTotal * 100} /></div></>}
    </>}
    <section className="trust-strip"><span>✦ Libros raros y descatalogados</span><span>✦ Paga en OXXO sin ingresar datos bancarios</span><span>✦ Atención por WhatsApp</span></section>
    <footer>LBM <span>·</span> Libros que vuelven a encontrarte</footer>
  </main>;
}

function SellerReputation({ book }: { book: Book }) {
  const legacy = book.sellerReputation?.match(/([0-5](?:[.,]\d+)?)\s*(?:-star|stars?|estrellas?)/i);
  const rating = book.sellerRating ?? (legacy ? Number(legacy[1].replace(',', '.')) : undefined);
  if (rating === undefined || !Number.isFinite(rating) || rating < 0 || rating > 5) {
    return <span>{book.sellerReputation || 'No disponible'}</span>;
  }
  return <span className="seller-reputation" aria-label={`Reputación del vendedor: ${rating} de 5 estrellas`}>
    <span className="seller-stars" aria-hidden="true">
      <span>★★★★★</span>
      <span className="seller-stars-filled" style={{ width: `${rating / 5 * 100}%` }}>★★★★★</span>
    </span>
    <span>{rating}/5</span>
  </span>;
}

function BookDetail({ book }: { book: Book }) {
  const [showTicket, setShowTicket] = useState(false);
  const whatsappMessage = encodeURIComponent(`Hola, quiero comprar “${book.title}” por ${money(book.price)}.`);
  return <>
    <section className="detail-layout source-frame" data-source={bookSource(book.source).id}>
      <div className="detail-cover"><BookGallery book={book} large /></div>
      <article className="detail-copy">
        <p className="eyebrow">{book.category}</p>
        <h1>{book.title}</h1>
        <h2>{book.author}</h2>
        {['abebooks', 'tobeiradeoza'].includes(bookSource(book.source).id) && <AbeBooksOffer book={book} />}
        <p className="description">{book.description}</p>
        <dl>
          <div><dt>Editorial</dt><dd>{book.publisher}</dd></div>
          <div><dt>Páginas</dt><dd>{book.pages > 0 ? `${book.pages} páginas` : 'No disponible'}</dd></div>
          <div><dt>Formato</dt><dd>{book.format}</dd></div>
          <div><dt>ISBN</dt><dd>{book.isbn || 'No disponible'}</dd></div>
        </dl>
      </article>
      <aside className="purchase-card"><p className="eyebrow">El siguiente capítulo empieza aquí</p><p className="stock">● {book.stock > 0 ? `${book.stock} disponible${book.stock === 1 ? '' : 's'}` : 'Consulta existencias'}</p><strong className="price">{money(book.price)}</strong><p className="delivery">⌁ Llegada estimada: {estimatedArrival(book)}</p><button type="button" className="oxxo-button purchase-oxxo" onClick={() => setShowTicket(true)}>Pagar en <b>OXXO</b> <span>→</span></button><p className="payment-note payment-security">Paga en efectivo, sin ingresar datos bancarios en esta página. Abre tu ticket y te acompañamos por WhatsApp.</p><a className="purchase-whatsapp" href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappMessage}`} target="_blank" rel="noreferrer">Consultar este ejemplar ↗</a><div className="divider"><span>También puedes</span></div><a className="paypal-button" href={paypalPaymentUrl} target="_blank" rel="noreferrer">Pagar con <b>PayPal</b></a></aside>
    </section>
    <section className="purchase-steps"><p className="eyebrow">Con atención de principio a fin</p><div><p><b>01</b> Confirma el ejemplar y la entrega con nosotros.</p><p><b>02</b> Deposita en OXXO y envíanos tu comprobante.</p><p><b>03</b> Coordinamos el envío contigo por WhatsApp.</p></div></section>
    {showTicket && <OxxoTicket book={book} onClose={() => setShowTicket(false)} />}
  </>;
}

export default App;

function AbeBooksOffer({ book }: { book: Book }) {
  const country = book.originCountry === 'Spain' ? 'España' : book.originCountry;
  return <section className="abebooks-offer" aria-label="Procedencia y vendedor">
    <h3>Procedencia y vendedor</h3>
    <dl className="abebooks-offer-data">
      <div><dt>País de origen</dt><dd>{country || 'Por confirmar'}</dd></div>
      <div><dt>Librería vendedora</dt><dd>{book.sellerName || 'Por confirmar'}</dd></div>
      <div><dt>Reputación del vendedor</dt><dd><SellerReputation book={book} /></dd></div>
    </dl>
    <p className="international-price-note">{bookSource(book.source).id === 'tobeiradeoza' ? 'Importe estimado convertido de euros a pesos mexicanos. La disponibilidad de envío a México, su costo y la llegada deben confirmarse antes de pagar.' : 'El precio puede ser más alto debido al país de origen del libro y los costos de envío internacional a México.'}</p>
    {book.priceIncludesShipping === true && <p className="offer-shipping-status">El precio incluye envío a México.</p>}
    {book.priceIncludesShipping === false && <p className="offer-shipping-status">Envío a México pendiente de cotizar.</p>}
    <details>
      <summary>Ubicación y detalles del envío</summary>
      <p>{book.sellerLocation || 'Ubicación por confirmar'}</p>
      <p>{book.delivery}</p>
      <p>{book.shippingNotes || 'Pendiente de confirmar con el vendedor.'}</p>
    </details>
  </section>;
}
