import { ChristmasOffers, BookPrice,usePriceClock } from './ChristmasOffers';
import { AffiliateInvitation, AffiliateProgram } from './AffiliateProgram';
import { bookPath, routeBookId, navigateStore, readStaticBook } from './services/bookRoutes';
import { catalogSearchPath, normalizeCatalogQuery, readCatalogQuery } from './services/catalogSearchLink';
import { updatePageSeo } from './services/pageSeo';
import { useEffect, useRef, useState } from 'react';
import { getCatalogPage, getCatalogBook, getCatalogRecommendations } from './services/catalogRepository';
import type { CatalogOrder, CatalogShelf } from './services/catalogRepository';
import { OxxoTicket } from './OxxoTicket';
import { BookShareCard } from './BookShareCard';
import { CartPage } from './CartPage';
import { useGuestCart } from './useGuestCart';
import { addCartBook } from './services/guestCart';
import { refreshCheckoutBooks } from './services/checkout';
import { contactLink, estimatedArrival, WHATSAPP_NUMBER } from './services/paymentInstructions';
import { bookSource, bookSourcePriority } from './services/bookSource';
import type { Book } from './types';
import { MercadoPagoCheckout } from './MercadoPagoCheckout';
import { OrderTracking } from './OrderTracking';
import { OrderControls } from './OrderControls';
import { OurStory } from './OurStory';
import { CustomerStories } from './CustomerStories';
import { ThemeToggle } from './ThemeToggle';
import { WhatsAppIcon } from './WhatsAppIcon';
import { SiteFooter } from './SiteFooter';
import { trackCatalogEvent } from './services/catalogAnalytics';
import {trackStoreAction,trackStorePage} from './services/storeActivity';
import {WorldSearchStatus} from './WorldSearchStatus';
import {queueWorldSearch,readSearchAccess,readSavedWorldSearch} from './services/worldSearch';
import type {QueuedSearch} from './services/worldSearch';
import {HomeOffers} from './HomeOffers';
import {RollingCount} from './RollingCount';
import './searchJourney.css';
import { getStorefrontStats } from './services/storefrontStats';
import { applyPromotion } from './services/promotionPrice';
import { formatMoney } from './services/money';
const selectionSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;

const BOOKS_PER_PAGE = 20;
const PAGE_BUTTONS = 10;
const initialQuery = readCatalogQuery(location.search);

function selectedBookId() {
  return routeBookId();
}

function money(amount: number) {
  return amount > 0
    ? formatMoney(amount)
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
      {!hasImage && <><span className="cover-stamp">LBM</span><strong>{book.title}</strong>{book.author?.trim() && !/^no disponible[.?]?$/i.test(book.author.trim()) && <small>{book.author}</small>}</>}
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
    {onOpen ? <a className="cover-button" href={bookPath(book.id)} onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen();}}} aria-label={`Ver ${book.title}`}>{cover}</a> : cover}
    {images.length > 1 && <>
      <button type="button" className="gallery-arrow gallery-prev" data-analytics="gallery_previous" aria-label={`Imagen anterior de ${book.title}`} onClick={() => setIndex((current + images.length - 1) % images.length)}>{'<'}</button>
      <button type="button" className="gallery-arrow gallery-next" data-analytics="gallery_next" aria-label={`Siguiente imagen de ${book.title}`} onClick={() => setIndex((current + 1) % images.length)}>{'>'}</button>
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

function BookCard({ book, onOpen, onAdd, inCart }: { book: Book; onOpen: (id: string) => void; onAdd: (book: Book) => void; inCart: boolean }) {
  book=applyPromotion(book);
  return <article className={`book-card source-frame ${book.regularPrice?'is-gift':''}`} data-source={bookSource(book.source).id}>
    <BookGallery book={book} onOpen={() => onOpen(book.id)} />
    <div className="book-card-info"><h3><a className="book-title-link" href={bookPath(book.id)} onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen(book.id);}}}>{book.title}</a></h3>{book.author?.trim() && !/^no disponible[.?]?$/i.test(book.author.trim()) && <p>{book.author}</p>}{book.condition&&book.condition!=='No disponible'&&<small>{book.edition||book.format} · {book.condition}</small>}<small className="card-delivery">⌁ {estimatedArrival(book)}</small>{book.priceIncludesShipping === false && <small className="card-shipping-note">Precio estimado · envío por confirmar</small>}<BookPrice className="card-price" book={book}/><button type="button" className="product-add" disabled={book.stock <= 0} onClick={() => onAdd(book)} aria-label={`${inCart ? 'Ver en el carrito' : 'Agregar al carrito'}: ${book.title}`}>{book.stock <= 0 ? 'No disponible' : inCart ? 'En el carrito · Ver →' : 'Agregar al carrito'}</button>{book.regularPrice&&<span className="gift-bow" role="img" aria-label="Oferta navideña"><svg viewBox="0 0 40 36" fill="currentColor"><path d="M20 15C-3 17 0-8 16 5l4 8 4-8C40-8 43 17 20 15ZM17 18 8 34l-2-8-6 1 13-13Zm6 0 9 16 2-8 6 1-13-13Z"/></svg><span>Un libro para regalar</span></span>}</div>
  </article>;
}

function StoreHeader({ query, onChange, onSearch, onHome, onHow, onBack, cartCount, onCart, onTracking, onAffiliates }: {
  query: string; onChange: (value: string) => void; onSearch: () => void;
  onHome: () => void; onHow: () => void; onBack?: () => void;
  cartCount: number; onCart: () => void; onTracking: () => void;
  onAffiliates: () => void;
}) {
  return <header className="site-header store-header">
    <div className="header-row"><button className="brand" onClick={onHome} aria-label="Ir al inicio"><span>LBM</span><b>Los libros de<br />la buena memoria</b></button>
      <nav><a className="header-cta" aria-label="Hablemos por WhatsApp" href={contactLink('Hola, quisiera ayuda para encontrar un libro.')} target="_blank" rel="noreferrer"><WhatsAppIcon/>WhatsApp ↗</a><ThemeToggle/><button className="header-cart" onClick={onCart} aria-label={`Ver carrito: ${cartCount} libros`}>Carrito <b key={cartCount}>{cartCount}</b></button></nav>
    </div>
    <form className="catalog-search" role="search" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <label htmlFor="book-search" className="search-question">¿Qué libro llevas años buscando?</label><span className="search-symbol" aria-hidden="true">⌕</span>
      <input id="book-search" value={query} onChange={event => onChange(event.target.value)} placeholder="Escribe el título, el autor o lo que recuerdes" autoComplete="off" />
      {query && <button type="button" className="clear-search" aria-label="Borrar búsqueda" onClick={() => onChange('')}>×</button>}
      <div className="search-actions"><button type="submit" className="search-submit">Buscar mi libro <span aria-hidden="true">→</span></button></div>
    </form>
    <div className="search-secondary"><a href="/catalogo/">Prefiero explorar el catálogo →</a>{onBack&&<button onClick={onBack}>← Volver a resultados</button>}</div>
  </header>;
}

function ServiceIntro() {
  const [stats,setStats]=useState<{titlesFound:number|null;booksReviewed:number|null}>({titlesFound:null,booksReviewed:null});
  useEffect(()=>{let live=true;const update=()=>{if(document.visibilityState!=='hidden')void getStorefrontStats().then(value=>{if(live)setStats(value);}).catch(()=>{if(live)setStats({titlesFound:null,booksReviewed:null});});};update();const timer=setInterval(update,65000);return()=>{live=false;clearInterval(timer);};},[]);
  return <section className="journey-intro" aria-label="Especialistas en búsqueda y entrega"><p>Buscamos y llevamos a tu hogar el libro que no has encontrado.</p><div className="journey-counts" aria-live="polite">{stats.titlesFound!==null&&stats.titlesFound>0&&<span><b>{stats.titlesFound.toLocaleString('es-MX')}+</b> títulos encontrados</span>}{stats.booksReviewed!==null&&stats.booksReviewed>0&&<span>Más de <RollingCount value={stats.booksReviewed}/> libros revisados en nuestras búsquedas</span>}</div><p className="journey-payments">Depósito en OXXO · Transferencia · Mercado Pago</p></section>;
}

function CatalogLoading() {
  return <div className="catalog-loading"><p role="status">Buscando ese libro para ti…</p><div className="book-grid skeleton-grid" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <div className="skeleton-card" key={i}><div className="skeleton-cover" /><span /><span /><span /></div>)}</div></div>;
}

const shelves: { id: CatalogShelf; label: string; number: string; description: string }[] = [
  { id: 'specialist', label: 'Libros con historia', number: 'I', description: 'Un fondo de librerías especializadas y ejemplares para mirar con calma.' },
  { id: 'first-editions', label: 'Primeras ediciones', number: 'II', description: 'Ejemplares que indican primera edición en sus datos bibliográficos.' },
  { id: 'all', label: 'Todo el catálogo', number: 'III', description: 'Literatura, historia y nuevos descubrimientos para cada lector.' },
];

function SpecialistShelves({ selected, onSelect }: { selected: CatalogShelf; onSelect: (shelf: CatalogShelf) => void }) {
  return <section data-reveal className="specialist-shelves" aria-labelledby="shelves-title">
    <div className="shelves-heading"><div><p className="eyebrow">El gabinete de los hallazgos</p><h2 id="shelves-title">Hay libros que merecen<br /><em>una segunda búsqueda.</em></h2></div><p>Una edición que recuerdas. Un título fuera de circulación. Un ejemplar para tu colección. Empieza por uno de nuestros estantes.</p></div>
    <div className="shelf-choices" role="group" aria-label="Estantes de la librería">{shelves.map(shelf => <button type="button" key={shelf.id} aria-pressed={selected === shelf.id} className={selected === shelf.id ? 'is-selected' : ''} onClick={() => onSelect(shelf.id)}><span className="shelf-number">{shelf.number}</span><span><strong>{shelf.label}</strong><small>{shelf.description}</small></span><span className="shelf-arrow" aria-hidden="true">↗</span></button>)}</div>
    <p className="shelves-note">Cada ejemplar tiene su historia. Confirmamos contigo la edición, el estado y la disponibilidad antes de la compra.</p>
  </section>;
}

function HowItWorks() {
  return <section data-reveal className="how-it-works" id="como-funciona">
    <div className="how-heading"><p className="eyebrow">No somos una librería de un solo estante</p><h2>Buscamos más lejos<br /><em>para acercarte tu libro.</em></h2><p>Fundada en 2021, nuestra librería ha encontrado más de 750 títulos. Los agotados, los raros y los que ya dabas por perdidos también merecen una búsqueda.</p></div>
      <div className="how-steps"><article><span>01</span><h3>Cuéntanos cuál buscas</h3><p>Escribe el título, el autor o la edición. Consulta el catálogo o solicita una búsqueda en librerías del mundo.</p></article><article><span>02</span><h3>Lo rastreamos por el mundo</h3><p>Consultamos distintas librerías y te mostramos las opciones encontradas, su precio y llegada estimada.</p></article><article><span>03</span><h3>Lo llevamos hasta tu hogar</h3><p>El pago se realiza por adelantado, en OXXO, por transferencia o con Mercado Pago. Coordinamos la entrega y puedes consultar el avance de tu pedido.</p></article></div>
    <div className="oxxo-explainer" id="pago-oxxo"><img className="oxxo-mark" src="/images/oxxo-original.png" alt="OXXO" width={128} height={65} /><div><h3>Un depósito, un comprobante y seguimos en contacto.</h3><p>En cada libro encontrarás «Pagar en OXXO»: abre tu ticket con el importe, la llegada estimada y los datos para depositar. No pedimos NIP, CVV ni contraseñas.</p></div><a href={contactLink('Hola, quisiera conocer cómo funciona la búsqueda de libros y el pago en OXXO.')} target="_blank" rel="noreferrer">Resolvemos tus dudas ↗</a></div>
  </section>;
}

function App() {
  const [affiliateOpen,setAffiliateOpen]=useState(false);
  const { cart, setCart, storageWarning } = useGuestCart();
  const [trackingOpen,setTrackingOpen]=useState(false);
  const [worldRequest,setWorldRequest]=useState<QueuedSearch|null>(()=>readSavedWorldSearch(initialQuery));
  const [worldBusy,setWorldBusy]=useState(false),[worldError,setWorldError]=useState('');
  const [privateSearch,setPrivateSearch]=useState(location.pathname==='/mi-busqueda/');
  const [trackingBooks,setTrackingBooks]=useState<Book[]>([]);
  const searchIntent=useRef<{query:string;handled:boolean}|null>(null);
  const [mpBooks, setMpBooks] = useState<Book[] | null>(() => new URLSearchParams(location.search).has('pedido') ? [] : null);
  const [christmasPage,setChristmasPage]=useState(location.pathname==='/ofertas-navidenas/');
  const [cartOpen, setCartOpen] = useState(location.hash === '#/carrito');
  const [ticketBooks, setTicketBooks] = useState<Book[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [cartProblems, setCartProblems] = useState<Record<string, string>>({});
  const checkoutEpoch = useRef(0);
  const [cartNotice, setCartNotice] = useState('');
  useEffect(() => {
    if (!cartNotice) return;
    const timer = setTimeout(() => setCartNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [cartNotice]);
  const [books, setBooks] = useState<Book[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [selectedId, setSelectedId] = useState<string | null>(selectedBookId);
  const [selectionVersion, setSelectionVersion] = useState(selectionSeed);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState<CatalogOrder>('relevance');
  const [shelf, setShelf] = useState<CatalogShelf>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [total, setTotal] = useState(0);
  const [detailBook, setDetailBook] = useState<Book | null>(readStaticBook);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [shareFeedback, setShareFeedback] = useState<{ query: string; copied: boolean } | null>(null);
  const currentQuery=useRef(appliedQuery);currentQuery.current=appliedQuery;
  const [refreshVersion, setRefreshVersion] = useState(0);
  const lastRefresh = useRef(0);

  function refreshCatalog() {
    if(!appliedQuery.trim()){setSelectionVersion(selectionSeed());setPage(1);}
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
  }

  useEffect(() => {
    const onHashChange = () => {
      const bookId = selectedBookId();
      const isCart = location.hash === '#/carrito';
      setChristmasPage(location.pathname === '/ofertas-navidenas/');
      setPrivateSearch(location.pathname === '/mi-busqueda/');
      setSelectedId(bookId);
      setCartOpen(isCart);
      if (location.pathname === '/' && !bookId && !isCart) {
        const next = readCatalogQuery(location.search);
        if (next !== currentQuery.current) {
          setQuery(next);
          setAppliedQuery(next);
          setPage(1);
          setShareFeedback(null);

        }
      }
    };
    addEventListener('hashchange', onHashChange);
    addEventListener('popstate', onHashChange);
    return () => { removeEventListener('hashchange', onHashChange); removeEventListener('popstate', onHashChange); };
  }, []);

  useEffect(() => {
    if (selectedId || cartOpen || christmasPage || privateSearch) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    const force = refreshVersion !== lastRefresh.current;
    lastRefresh.current = refreshVersion;
    getCatalogPage(page, appliedQuery, selectionVersion, force, appliedQuery.trim() ? order : 'relevance', appliedQuery.trim() ? 'all' : shelf).then(result => {
      if (cancelled) return;
      if(appliedQuery.trim())trackStoreAction(result.total?'search_results':'search_empty',{resultCount:result.total,count:result.books.length});
      setBooks(result.books);setTotal(result.total);
      const intent=searchIntent.current;
      if(appliedQuery.trim()&&intent?.query===appliedQuery&&!intent.handled){
        intent.handled=true;
        if(result.total===0)void startQueuedSearch(appliedQuery);
        requestAnimationFrame(()=>document.getElementById('catalog-results')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}));
      }
      if (result.page !== page) setPage(result.page);
    }).catch((cause: Error) => { if (!cancelled) setError(cause.message); })
      .finally(() => { if (!cancelled) { setLoading(false); setRefreshing(false); } });
    return () => { cancelled = true; };
  }, [page, appliedQuery, selectionVersion, refreshVersion, selectedId, order, shelf, cartOpen, christmasPage, privateSearch]);

  useEffect(() => {
    checkoutEpoch.current++;
    setTicketBooks(null); setCheckoutError(''); setChecking(false);
  }, [selectedId, cartOpen]);

  async function checkout(selection: Book[]) {
    if (!selection.length || checking) return;
    trackStoreAction('checkout_open',{method:'oxxo_transfer',count:selection.length});
    const epoch = ++checkoutEpoch.current;
    setChecking(true); setCheckoutError('');
    try {
      const result = await refreshCheckoutBooks(selection);
      if (epoch !== checkoutEpoch.current) return;
      const fresh = new Map(result.books.map(book => [book.id, book]));
      setCart(previous => previous.map(book => fresh.get(book.id) ?? book));
      setBooks(previous => previous.map(book => fresh.get(book.id) ?? book));
      setDetailBook(previous => previous ? fresh.get(previous.id) ?? previous : previous);
      setCartProblems(result.problems);
      if (Object.keys(result.problems).length) setCheckoutError('No pudimos confirmar todos los ejemplares. Revisa los avisos o vuelve a intentarlo.');
      else {setTicketBooks(result.books);trackStoreAction('oxxo_ticket_open',{method:'oxxo_transfer',count:result.books.length});}
    } catch { if (epoch === checkoutEpoch.current) setCheckoutError('No se pudo confirmar el pedido. Reintenta en unos momentos.'); }
    finally { if (epoch === checkoutEpoch.current) setChecking(false); }
  }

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
  const lastTrackedBook=useRef<string|null>(null);
  useEffect(()=>{
    if(!selectedId){lastTrackedBook.current=null;return;}
    if(selectedBook&&lastTrackedBook.current!==selectedId){lastTrackedBook.current=selectedId;trackCatalogEvent({kind:'view',bookId:selectedId});trackStoreAction('book_open',{bookId:selectedId,bookTitle:selectedBook.title});}
  },[selectedId,selectedBook]);
  useEffect(() => { if (!selectedId || selectedBook) updatePageSeo(selectedBook, cartOpen); }, [selectedId, selectedBook, cartOpen, christmasPage, privateSearch]);
  useEffect(()=>{if(trackStorePage()&&cartOpen)trackStoreAction('cart_view',{count:cart.length});},[selectedId,cartOpen,christmasPage,appliedQuery]);
  const totalPages = Math.ceil(total / BOOKS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageBooks = books;
  const openBook = (id: string) => { navigateStore(bookPath(id)); setCartOpen(false); setSelectedId(id); scrollTo({ top: 0, behavior: 'instant' }); };
  const openCart = () => { navigateStore('/#/carrito'); setSelectedId(null); setCartOpen(true); scrollTo({ top: 0, behavior: 'instant' }); };
  const addToCart = (book: Book) => { if(!cart.some(item=>item.id===book.id))trackStoreAction('cart_add',{bookId:book.id,bookTitle:book.title}); setCartNotice(cart.some(item => item.id === book.id) ? 'Este libro ya está en tu carrito.' : 'Libro agregado a tu carrito.'); setCart(previous => addCartBook(previous, applyPromotion(book))); setCartProblems({}); openCart(); };
  const removeFromCart = (id: string) => { trackStoreAction('cart_remove',{bookId:id,bookTitle:cart.find(book=>book.id===id)?.title}); setCart(previous => previous.filter(book => book.id !== id)); setCheckoutError(''); setCartProblems(previous => { const next = { ...previous }; delete next[id]; return next; }); };
  const goHome = () => { navigateStore('/'); setSelectedId(null); setCartOpen(false); setQuery(''); setAppliedQuery(''); setShelf('all'); setSelectionVersion(selectionSeed()); setPage(1); scrollTo({ top: 0, behavior: 'instant' }); };
  const beginSearch = (value: string) => { setQuery(value); };
  const applyCatalogSearch = (value: string) => {
    const next = normalizeCatalogQuery(value);
    const path = catalogSearchPath(next);
    if (path !== location.pathname + location.search + location.hash) navigateStore(path);
    setQuery(next);
    setAppliedQuery(next);
    setPage(1);
    setShareFeedback(null);
  };
  const submitSearch = () => {
    const searched=normalizeCatalogQuery(query);
    if(searched){trackCatalogEvent({kind:'search',query:searched,origin:'catalog'});trackStoreAction('catalog_search',{query:searched});}
    searchIntent.current={query:searched,handled:false};setWorldRequest(null);setWorldError('');
    applyCatalogSearch(query);
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const shareSearch = async () => {
    const value = appliedQuery;
    setShareFeedback({ query: value, copied: false });
    try {
      await navigator.clipboard.writeText(new URL(catalogSearchPath(value), location.origin).href);
      setShareFeedback({ query: value, copied: true });
    } catch {
      setShareFeedback({ query: value, copied: false });
    }
  };
  const backToResults = () => { navigateStore(catalogSearchPath(appliedQuery)); setSelectedId(null); setCartOpen(false); scrollTo({ top: 0, behavior: 'instant' }); };
  const showHow = () => { goHome(); requestAnimationFrame(() => document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' })); };
  const searching = Boolean(appliedQuery.trim());
  const pendingSearch = loading;
  function openMercadoPago(selection:Book[]){trackStoreAction('checkout_open',{method:'mercadopago',count:selection.length});setMpBooks(selection);}
  async function startQueuedSearch(value:string){
    setWorldBusy(true);setWorldError('');
    try{const row=await queueWorldSearch(value);if(currentQuery.current===value)setWorldRequest(row);}
    catch(cause){if(currentQuery.current===value)setWorldError((cause as Error).message);}
    finally{if(currentQuery.current===value)setWorldBusy(false);}
  }
  function receiveWorldBooks(incoming:Book[]){
    if(!worldRequest||worldRequest.query!==currentQuery.current)return;
    setBooks(previous=>[...new Map([...previous,...incoming].map(book=>[book.id,book])).values()].sort((a,b)=>bookSourcePriority(a.source)-bookSourcePriority(b.source)).slice(0,20));setTotal(incoming.length);
  }
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.remove('reveal-pending'); observer.unobserve(entry.target); } });
    }, { threshold: .08, rootMargin: '0px 0px 60px 0px' });
    elements.forEach(element => { if (element.getBoundingClientRect().top > innerHeight) { element.classList.add('reveal-pending'); observer.observe(element); } });
    return () => { observer.disconnect(); elements.forEach(element => element.classList.remove('reveal-pending')); };
  }, [selectedId, cartOpen, searching, loading]);
  const shelfTitle = shelves.find(item => item.id === shelf)!.label;
  const selectShelf = (next: CatalogShelf) => {
    trackStoreAction('shelf_change');setShelf(next); setPage(1);
    requestAnimationFrame(() => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const header=<StoreHeader query={query} onChange={beginSearch} onSearch={submitSearch} onHome={goHome} onHow={showHow} onBack={selectedId||cartOpen?backToResults:undefined} cartCount={cart.length} onCart={openCart} onTracking={()=>setTrackingOpen(true)} onAffiliates={()=>setAffiliateOpen(true)}/>;
  const renderCard=(book:Book)=><BookCard key={book.id} book={book} onOpen={openBook} onAdd={addToCart} inCart={cart.some(item=>item.id===book.id)}/>;
  if(privateSearch){const access=readSearchAccess();return <main className="store-page search-journey">{header}{access?<><WorldSearchStatus access={access} onBooks={setTrackingBooks}/><div className="book-grid private-search-books">{trackingBooks.map(renderCard)}</div></>:<section className="world-status"><h1>Revisa tu enlace de seguimiento</h1><p>Abre el enlace privado completo que recibiste al registrar la búsqueda.</p></section>}<SiteFooter onAffiliates={()=>setAffiliateOpen(true)}/>{affiliateOpen&&<AffiliateProgram onClose={()=>setAffiliateOpen(false)}/>}</main>;}
  return <main className={`store-page search-journey ${searching?'is-searching':''}`}>
    {header}
    {cartOpen?<CartPage onMercadoPago={()=>openMercadoPago(cart)} books={cart} onRemove={removeFromCart} onBrowse={backToResults} onOpen={openBook} onCheckout={()=>checkout(cart)} checking={checking} error={checkoutError} problems={cartProblems} storageWarning={storageWarning}/>:christmasPage?<ChristmasOffers renderBook={renderCard}/>:selectedId?selectedBook?<BookDetail key={selectedBook.id} book={selectedBook} onMercadoPago={()=>openMercadoPago([selectedBook])} onAdd={addToCart} onBuy={()=>checkout([selectedBook])} checking={checking} checkoutError={checkoutError} onOpen={openBook} catalogBooks={books} cart={cart}/>:<section className="detail-state"><p role="status">{error||'Buscando la ficha del libro…'}</p><button onClick={backToResults}>Volver al catálogo</button></section>:<>
      <ServiceIntro/>
      <section className="catalog journey-catalog" id="catalog-results" aria-label="Resultados del catálogo" tabIndex={-1} aria-busy={pendingSearch}>
        <div className="catalog-top"><h2>{searching?'Los libros que encontramos':'Una selección para empezar'}</h2>{searching&&<button className="text-button" onClick={()=>void shareSearch()}>Copiar enlace de búsqueda</button>}</div>
        {searching&&shareFeedback?.query===appliedQuery&&<p role="status">{shareFeedback.copied?'Enlace copiado.':'Puedes compartir la dirección de esta página.'}</p>}
        {searching&&<OrderControls value={order} onChange={value=>{trackStoreAction('sort_change',{sort:value});setOrder(value);setPage(1);}}/>}
        {pendingSearch&&<CatalogLoading/>}{error&&<p role="alert" className="status error">{error} Reintenta con «Buscar mi libro». No registramos una búsqueda mundial cuando falla el catálogo.</p>}
        {worldBusy&&<p role="status">Guardando tu solicitud para buscar en librerías de México y otros países…</p>}
        {worldError&&<div role="alert"><p>{worldError}</p><button onClick={()=>void startQueuedSearch(appliedQuery)} disabled={worldBusy}>Reintentar registro</button></div>}
        {worldRequest&&<WorldSearchStatus key={worldRequest.requestId} access={worldRequest} initial={worldRequest} onBooks={receiveWorldBooks}/>}
        {!pendingSearch&&!error&&<>{searching&&<Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next=>{trackStoreAction('pagination',{count:next});setPage(next);}}/>}<div className="book-grid">{(searching?pageBooks:pageBooks.slice(0,8)).map(renderCard)}</div>{searching&&<Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next=>setPage(next)}/>}</>}
      </section>
      <HomeOffers books={books} renderBook={renderCard}/>
      <OurStory/>
      <AffiliateInvitation onOpen={()=>setAffiliateOpen(true)}/>
      <section className="order-tracking-invite"><div><h2>¿Ya esperas la llegada de tu libro?</h2><p>Consulta su avance con tu nombre, título o folio.</p></div><button data-analytics="order_tracking_open" onClick={()=>setTrackingOpen(true)}>Consultar avance de mi pedido →</button></section>
      <CustomerStories/>
    </>}
    <SiteFooter onAffiliates={()=>setAffiliateOpen(true)}/>
    {affiliateOpen&&<AffiliateProgram onClose={()=>setAffiliateOpen(false)}/>}
    {cartNotice&&<div className="cart-feedback" role="status">{cartNotice}</div>}
    {mpBooks&&<MercadoPagoCheckout books={mpBooks} onClose={()=>{setMpBooks(null);const url=new URL(location.href);url.searchParams.delete('pedido');history.replaceState(null,'',url.pathname+url.search+url.hash);}}/>}
    {trackingOpen&&<OrderTracking onClose={()=>setTrackingOpen(false)}/>}
    {ticketBooks&&<OxxoTicket books={ticketBooks} onClose={()=>setTicketBooks(null)}/>}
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

function BookDetail({ book, onMercadoPago, onAdd, onBuy, checking, checkoutError, onOpen, catalogBooks, cart }: {
  book: Book; onMercadoPago: () => void; onAdd: (book: Book) => void; onBuy: () => void; checking: boolean; checkoutError: string;
  onOpen: (id: string) => void; catalogBooks: Book[]; cart: Book[];
}) {
  const priceNow=usePriceClock();book=applyPromotion(book,priceNow);
  const [recommendations, setRecommendations] = useState<Book[]>([]);
  useEffect(() => {
    let cancelled = false;
    const candidates = catalogBooks.filter(item => item.id !== book.id && item.stock > 0);
    if (candidates.length) setRecommendations(candidates.slice().sort(() => Math.random() - .5).slice(0, 4));
    else getCatalogRecommendations(book.id).then(items => { if (!cancelled) setRecommendations(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, [book.id]);
  const whatsappMessage = encodeURIComponent(`Hola, quiero comprar “${book.title}” por ${money(book.price)}.`);
  return <>
    <section className="detail-layout source-frame" data-source={bookSource(book.source).id}>
      <div className="detail-cover"><BookGallery book={book} large /><BookShareCard book={book} /></div>
      <article className="detail-copy">
        <p className="eyebrow">{book.category}</p>
        <h1>{book.title}</h1>
        {book.author?.trim() && !/^no disponible[.?]?$/i.test(book.author.trim()) && <h2>{book.author}</h2>}
        {['abebooks', 'tobeiradeoza'].includes(bookSource(book.source).id) && <AbeBooksOffer book={book} />}
        <p className="description">{book.description}</p>
        <dl>
          <div><dt>Editorial</dt><dd>{book.publisher}</dd></div>
          <div><dt>Páginas</dt><dd>{book.pages > 0 ? `${book.pages} páginas` : 'No disponible'}</dd></div>
          <div><dt>Formato</dt><dd>{book.format}</dd></div>
          {book.edition&&<div><dt>Edición</dt><dd>{book.edition}</dd></div>}
          {book.condition&&book.condition!=='No disponible'&&<div><dt>Condición</dt><dd>{book.condition}</dd></div>}
          <div><dt>ISBN</dt><dd>{book.isbn || 'No disponible'}</dd></div>
        </dl>
      </article>
      <aside className="purchase-card"><p className="eyebrow">El siguiente capítulo empieza aquí</p><p className="stock">● {book.stock > 0 ? `${book.stock} disponible${book.stock === 1 ? '' : 's'}` : 'Consulta existencias'}</p><BookPrice className="price" book={book}/><p className="delivery">⌁ Llegada estimada: {estimatedArrival(book)}</p><button type="button" className="product-add detail-add" disabled={checking || book.stock <= 0} onClick={() => onAdd(book)}>{cart.some(item => item.id === book.id) ? 'Ver en el carrito →' : 'Agregar al carrito'}</button><button type="button" className="oxxo-button purchase-oxxo" disabled={checking || book.stock <= 0} onClick={onBuy}>{checking ? 'Confirmando…' : <>Comprar en <b>OXXO</b> <span>→</span></>}</button>{checkoutError && <p className="cart-problem" role="alert">{checkoutError}</p>}<button type="button" className="mp-cart" disabled={book.stock <= 0} onClick={onMercadoPago}>Pagar con Mercado Pago →</button><p className="payment-note payment-security">Paga en OXXO o por transferencia, sin ingresar datos bancarios en esta página. Abre tu ticket y te acompañamos por WhatsApp.</p><a className="purchase-whatsapp" href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappMessage}`} target="_blank" rel="noreferrer">Consultar este ejemplar ↗</a></aside>
    </section>
    <section className="purchase-steps"><p className="eyebrow">Con atención de principio a fin</p><div><p><b>01</b> Confirma el ejemplar y la entrega con nosotros.</p><p><b>02</b> Deposita en OXXO y envíanos tu comprobante.</p><p><b>03</b> Coordinamos el envío contigo por WhatsApp.</p></div></section>
    {recommendations.length > 0 && <section className="book-recommendations" aria-labelledby="recommendations-title"><div className="recommendations-heading"><div><p className="eyebrow">Más libros por descubrir</p><h2 id="recommendations-title">Ofertas top para ti</h2></div><p>Más historias para tu próxima lectura.</p></div><div className="book-grid">{recommendations.map(item => <BookCard key={item.id} book={item} onOpen={onOpen} onAdd={onAdd} inCart={cart.some(selected => selected.id === item.id)} />)}</div></section>}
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
