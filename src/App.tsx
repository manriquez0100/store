import { ChristmasBanner, ChristmasOffers, BookPrice,usePriceClock } from './ChristmasOffers';
import { AffiliateInvitation, AffiliateProgram } from './AffiliateProgram';
import { shouldInviteAffiliate } from './services/affiliates';
import { bookPath, routeBookId, navigateStore, readStaticBook } from './services/bookRoutes';
import { catalogSearchPath, normalizeCatalogQuery, readCatalogQuery } from './services/catalogSearchLink';
import { updatePageSeo } from './services/pageSeo';
import { WorldSearchIcon } from './WorldSearchIcon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCatalogPage, getCatalogBook, getCatalogRecommendations } from './services/catalogRepository';
import type { CatalogOrder, CatalogShelf } from './services/catalogRepository';
import { CatalogReach } from './CatalogReach';
import { OxxoTicket } from './OxxoTicket';
import { BookShareCard } from './BookShareCard';
import { CartPage } from './CartPage';
import { useGuestCart } from './useGuestCart';
import { addCartBook } from './services/guestCart';
import { refreshCheckoutBooks } from './services/checkout';
import { contactLink, estimatedArrival, WHATSAPP_NUMBER } from './services/paymentInstructions';
import { bookSource, bookSourcePriority } from './services/bookSource';
import type { Book } from './types';
import { DeepSearchPanel } from './DeepSearchPanel';
import { MercadoPagoCheckout } from './MercadoPagoCheckout';
import { OrderTracking } from './OrderTracking';
import { OrderControls } from './OrderControls';
import { OurStory } from './OurStory';
import { CustomerStories } from './CustomerStories';
import { ThemeToggle } from './ThemeToggle';
import { WhatsAppIcon } from './WhatsAppIcon';
import { SiteFooter } from './SiteFooter';
import { trackCatalogEvent } from './services/catalogAnalytics';
import { WorldSearchPrompt } from './WorldSearchPrompt';
import { getStorefrontStats } from './services/storefrontStats';
import { applyPromotion } from './services/promotionPrice';
import { createDeepRequest } from './services/deepSearch';
import type { DeepRequest } from './services/deepSearch';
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

function BookCard({ book, onOpen, onAdd, inCart }: { book: Book; onOpen: (id: string) => void; onAdd: (book: Book) => void; inCart: boolean }) {
  book=applyPromotion(book);
  return <article className={`book-card source-frame ${book.regularPrice?'is-gift':''}`} data-source={bookSource(book.source).id}>
    <BookGallery book={book} onOpen={() => onOpen(book.id)} />
    <div className="book-card-info"><h3><a className="book-title-link" href={bookPath(book.id)} onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen(book.id);}}}>{book.title}</a></h3>{book.author?.trim() && !/^no disponible[.?]?$/i.test(book.author.trim()) && <p>{book.author}</p>}<small className="card-delivery">⌁ {estimatedArrival(book)}</small>{book.priceIncludesShipping === false && <small className="card-shipping-note">Precio estimado · envío por confirmar</small>}<BookPrice className="card-price" book={book}/><button type="button" className="product-add" disabled={book.stock <= 0} onClick={() => onAdd(book)} aria-label={`${inCart ? 'Ver en el carrito' : 'Agregar al carrito'}: ${book.title}`}>{book.stock <= 0 ? 'No disponible' : inCart ? 'En el carrito · Ver →' : 'Agregar al carrito'}</button>{book.regularPrice&&<span className="gift-bow" role="img" aria-label="Oferta navideña"><svg viewBox="0 0 40 36" fill="currentColor"><path d="M20 15C-3 17 0-8 16 5l4 8 4-8C40-8 43 17 20 15ZM17 18 8 34l-2-8-6 1 13-13Zm6 0 9 16 2-8 6 1-13-13Z"/></svg><span>Un libro para regalar</span></span>}</div>
  </article>;
}

function StoreHeader({ query, onChange, onSearch, onWorldSearch, onHome, onHow, onBack, cartCount, onCart, onTracking, onAffiliates }: {
  query: string; onChange: (value: string) => void; onSearch: () => void;
  onHome: () => void; onHow: () => void; onBack?: () => void;
  cartCount: number; onCart: () => void; onTracking: () => void;
  onWorldSearch: () => void;
  onAffiliates: () => void;
}) {
  return <header className="site-header store-header">
    <div className="header-row"><button className="brand" onClick={onHome} aria-label="Ir al inicio"><span>LBM</span><b>Los libros de<br />la buena memoria</b></button>
      <nav>{onBack && <button className="back-link" onClick={onBack}>← Volver a resultados</button>}<button className="header-how" onClick={()=>{onHome();requestAnimationFrame(()=>document.getElementById('nuestra-historia')?.scrollIntoView({behavior:'smooth'}));}}>Nuestra historia</button><button className="header-how" onClick={onHow}>Cómo funciona</button><a className="header-cta" aria-label="Hablemos por WhatsApp" href={contactLink('Hola, quisiera ayuda para encontrar un libro.')} target="_blank" rel="noreferrer"><WhatsAppIcon />Hablemos por WhatsApp ↗</a><button className="header-how" type="button" onClick={onAffiliates}>Afíliate y gana dinero recomendando libros</button><ThemeToggle /><button className="header-cart" onClick={onCart} aria-label={`Ver carrito: ${cartCount} ${cartCount === 1 ? 'libro' : 'libros'}`}>Carrito <b key={cartCount}>{cartCount}</b></button></nav>
    </div>
    <form className="catalog-search" role="search" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <label htmlFor="book-search" className="sr-only">Busca un título, autor o tema</label><span className="search-symbol" aria-hidden="true">⌕</span>
      <input id="book-search" value={query} onChange={event => onChange(event.target.value)} placeholder="¿Qué libro llevas tiempo buscando? Título, autor o tema…" autoComplete="off" />
      {query && <button type="button" className="clear-search" aria-label="Borrar búsqueda" onClick={() => onChange('')}>×</button>}
      <div className="search-actions"><button type="submit" className="search-submit">Buscar en el catálogo <span aria-hidden="true">→</span></button><button type="button" className="world-search-submit" onClick={onWorldSearch} aria-controls="world-search-panel"><WorldSearchIcon/>Buscar en librerías del mundo <span aria-hidden="true">↗</span></button></div>
    </form>
    <p className="search-reassurance"><span className="search-world">Libros de todo el mundo · </span><strong>OXXO o transferencia · Sin ingresar tus datos bancarios</strong><button type="button" className="header-tracking" onClick={onTracking}>Consultar avance de mi pedido →</button></p>
  </header>;
}

function ServiceIntro({ onHow, catalogTotal }: { onHow: () => void; catalogTotal: number | null }) {
  const [titlesFound,setTitlesFound]=useState<number|null>(null);
  useEffect(()=>{let live=true;getStorefrontStats().then(value=>{if(live)setTitlesFound(value.titlesFound);}).catch(()=>{/* Keep the documented historical minimum while offline. */});return()=>{live=false;};},[]);
  return <section className="hero service-hero" aria-label="Una librería para los libros difíciles de encontrar">
    <div className="hero-copy"><div className="shopping-confidence"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m12 2 8 3v6c0 5-8 11-8 11S4 16 4 11V5l8-3Z"/><path d="m8 11 3 3 5-6"/></svg><div><strong>Le quitamos lo difícil a comprar libros en línea.</strong><p>Paga en OXXO o por transferencia sin ingresar los datos de tu tarjeta en nuestra tienda. También puedes elegir Mercado Pago.</p></div></div><p className="eyebrow"><span className="editorial-star" aria-hidden="true">✳</span> Especialistas en búsqueda y entrega · Desde 2021</p>
      <h1>Los libros de <em>la buena memoria.</em></h1>
      <p className="service-promise"><strong>Buscamos y llevamos a tu hogar el libro que no has encontrado.</strong>Nos especializamos en buscar libros raros, descatalogados o ese título que no has conseguido. Exploramos librerías de distintas partes del mundo para encontrarlo y llevarlo hasta tu domicilio.</p>
      <div className="service-proof"><span className="service-found" aria-live="polite"><b>{titlesFound===null?'750+':titlesFound.toLocaleString('es-MX')}</b> títulos encontrados</span><CatalogReach total={catalogTotal === null ? null : catalogTotal * 103} /></div>
      <button className="hero-how" onClick={onHow}>Así buscamos y entregamos tu libro <span>↗</span></button>
    </div>
  </section>;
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
  const [affiliateOpen,setAffiliateOpen]=useState(()=>shouldInviteAffiliate(location));
  useEffect(()=>{
    const onReturn=(event:PageTransitionEvent)=>{
      if(event.persisted&&shouldInviteAffiliate(location))setAffiliateOpen(true);
    };
    addEventListener('pageshow',onReturn);
    return()=>removeEventListener('pageshow',onReturn);
  },[]);
  const { cart, setCart, storageWarning } = useGuestCart();
  const [trackingOpen,setTrackingOpen]=useState(false);
  const [worldOpen,setWorldOpen]=useState<{id:string;query:string}|null>(null);
  const [worldPrompt,setWorldPrompt]=useState('');
  const [worldBusy,setWorldBusy]=useState(false);
  const [worldError,setWorldError]=useState('');
  const [worldRequest,setWorldRequest]=useState<DeepRequest|null>(null);
  const promptedQueries=useRef(new Set<string>());
  const streamBooks=useRef<{requestId:string;query:string;books:Map<string,Book>;pending:Set<string>}>({requestId:'',query:'',books:new Map(),pending:new Set()});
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
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [selectedId, setSelectedId] = useState<string | null>(selectedBookId);
  const [selectionVersion, setSelectionVersion] = useState(selectionSeed);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState<CatalogOrder>('relevance');
  const [shelf, setShelf] = useState<CatalogShelf>('specialist');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<string[]>([]);
  const [detailBook, setDetailBook] = useState<Book | null>(readStaticBook);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [shareFeedback, setShareFeedback] = useState<{ query: string; copied: boolean } | null>(null);
  const currentQuery=useRef(appliedQuery);currentQuery.current=appliedQuery;
  const [refreshVersion, setRefreshVersion] = useState(0);
  const lastRefresh = useRef(0);
  const deepResultsQuery = useRef<string | null>(null);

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
      setSelectedId(bookId);
      setCartOpen(isCart);
      if (location.pathname === '/' && !bookId && !isCart) {
        const next = readCatalogQuery(location.search);
        if (next !== currentQuery.current) {
          setQuery(next);
          setAppliedQuery(next);
          setPage(1);
          setShareFeedback(null);
          setWorldPrompt('');
        }
      }
    };
    addEventListener('hashchange', onHashChange);
    addEventListener('popstate', onHashChange);
    return () => { removeEventListener('hashchange', onHashChange); removeEventListener('popstate', onHashChange); };
  }, []);

  useEffect(() => {
    if (selectedId || cartOpen || christmasPage) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    const force = refreshVersion !== lastRefresh.current;
    lastRefresh.current = refreshVersion;
    getCatalogPage(page, appliedQuery, selectionVersion, force, appliedQuery.trim() ? order : 'relevance', appliedQuery.trim() ? 'all' : shelf).then(result => {
      if (cancelled) return;
      const stream=streamBooks.current;
      const additions=page===1&&stream.query===appliedQuery?[...stream.books.values()]:[];
      setBooks([...new Map([...result.books,...additions].map(book=>[book.id,book])).values()].sort((a,b)=>appliedQuery.trim()?(order==='relevance'?bookSourcePriority(a.source)-bookSourcePriority(b.source):order==='price-asc'?a.price-b.price:b.price-a.price):0).slice(0,20)); setTotal(Math.max(result.total,additions.length)); setCatalogTotal(result.catalogTotal);
      setCategories(result.categories);
      if (result.page !== page) setPage(result.page);
    }).catch((cause: Error) => { if (!cancelled) setError(cause.message); })
      .finally(() => { if (!cancelled) { setLoading(false); setRefreshing(false); } });
    return () => { cancelled = true; };
  }, [page, appliedQuery, selectionVersion, refreshVersion, selectedId, order, shelf, cartOpen, christmasPage]);

  useEffect(() => {
    checkoutEpoch.current++;
    setTicketBooks(null); setCheckoutError(''); setChecking(false);
  }, [selectedId, cartOpen]);

  async function checkout(selection: Book[]) {
    if (!selection.length || checking) return;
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
      else setTicketBooks(result.books);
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
    if(selectedBook&&lastTrackedBook.current!==selectedId){lastTrackedBook.current=selectedId;trackCatalogEvent({kind:'view',bookId:selectedId});}
  },[selectedId,selectedBook]);
  useEffect(() => { if (!selectedId || selectedBook) updatePageSeo(selectedBook, cartOpen); }, [selectedId, selectedBook, cartOpen, christmasPage]);
  const totalPages = Math.ceil(total / BOOKS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageBooks = books;
  const themes = useMemo(() => {
    return [
      { label: 'Todos los libros', search: '' },
      ...categories.map((category) => ({ label: category, search: category })),
    ];
  }, [categories]);
  const normalizedQuery = appliedQuery.trim().toLocaleLowerCase('es-MX');
  const openBook = (id: string) => { navigateStore(bookPath(id)); setCartOpen(false); setSelectedId(id); scrollTo({ top: 0, behavior: 'instant' }); };
  const openCart = () => { navigateStore('/#/carrito'); setSelectedId(null); setCartOpen(true); scrollTo({ top: 0, behavior: 'instant' }); };
  const addToCart = (book: Book) => { setCartNotice(cart.some(item => item.id === book.id) ? 'Este libro ya está en tu carrito.' : 'Libro agregado a tu carrito.'); setCart(previous => addCartBook(previous, applyPromotion(book))); setCartProblems({}); openCart(); };
  const removeFromCart = (id: string) => { setCart(previous => previous.filter(book => book.id !== id)); setCheckoutError(''); setCartProblems(previous => { const next = { ...previous }; delete next[id]; return next; }); };
  const goHome = () => { navigateStore('/'); setSelectedId(null); setCartOpen(false); setQuery(''); setAppliedQuery(''); setShelf('specialist'); setSelectionVersion(selectionSeed()); setPage(1); scrollTo({ top: 0, behavior: 'instant' }); };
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
    if(searched)trackCatalogEvent({kind:'search',query:searched});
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
  function startWorldQuery(value:string){
    applyCatalogSearch(value);
  }
  function openWorldSearch(){
    if(selectedId||cartOpen){navigateStore(catalogSearchPath(appliedQuery));setSelectedId(null);setCartOpen(false);}
    setWorldOpen({id:crypto.randomUUID(),query});
  }
  async function confirmWorldSearch(phone:string,consent:boolean){
    setWorldBusy(true);setWorldError('');
    try{const row=await createDeepRequest(worldPrompt,phone,consent);trackCatalogEvent({kind:'search',query:row.query});startWorldQuery(row.query);setWorldRequest(row);setWorldOpen({id:crypto.randomUUID(),query:row.query});setWorldPrompt('');}
    catch(cause){setWorldError((cause as Error).message);}finally{setWorldBusy(false);}
  }
  async function receiveWorldResults(row:DeepRequest){
    if(row.query.trim()!==appliedQuery.trim()||selectedId||cartOpen)return;
    if(streamBooks.current.requestId!==row.requestId)streamBooks.current={requestId:row.requestId,query:row.query,books:new Map(),pending:new Set()};
    const stream=streamBooks.current;
    const ids=(row.resultIds||[]).filter(id=>!stream.books.has(id)&&!stream.pending.has(id));
    ids.forEach(id=>stream.pending.add(id));
    const incoming:Book[]=[];
    for(let start=0;start<ids.length;start+=4){
      const batch=ids.slice(start,start+4),settled=await Promise.allSettled(batch.map(id=>getCatalogBook(id,true)));
      settled.forEach((result,index)=>{stream.pending.delete(batch[index]);if(result.status==='fulfilled'){stream.books.set(result.value.id,result.value);incoming.push(result.value);}});
    }
    if(stream!==streamBooks.current||row.query.trim()!==currentQuery.current.trim())return;
    if(incoming.length&&page===1){
      setBooks(previous=>[...new Map([...previous,...stream.books.values()].map(book=>[book.id,book])).values()].sort((a,b)=>order==='relevance'?bookSourcePriority(a.source)-bookSourcePriority(b.source):order==='price-asc'?a.price-b.price:b.price-a.price).slice(0,20));
      setTotal(previous=>Math.max(previous,stream.books.size));
      // Only the first arriving result changes the viewport; later books do not interrupt reading.
      if(stream.books.size===incoming.length)deepResultsQuery.current=row.query;
    }
    if(row.status==='terminado'){deepResultsQuery.current=row.query;refreshCatalog();}
  }
  useEffect(()=>{
    const value=appliedQuery.trim();
    if(!value||value.length<3||value.length>200||pendingSearch||error||total!==0||selectedId||cartOpen||worldOpen||worldRequest?.query===value||promptedQueries.current.has(value))return;
    promptedQueries.current.add(value);setWorldPrompt(value);setWorldError('');
  },[appliedQuery,pendingSearch,error,total,selectedId,cartOpen,worldOpen,worldRequest]);
  useEffect(() => {
    if (deepResultsQuery.current === null || pendingSearch || selectedId || cartOpen || appliedQuery !== deepResultsQuery.current) return;
    deepResultsQuery.current = null;
    const frame = requestAnimationFrame(() => {
      const results = document.getElementById('catalog-results');
      if (results) results.style.scrollMarginTop = `${(document.querySelector('.store-header')?.getBoundingClientRect().height || 0) + 12}px`;
      results?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
      results?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingSearch, appliedQuery, selectedId, cartOpen, books]);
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
    setShelf(next); setPage(1);
    requestAnimationFrame(() => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return <main className={`store-page ${searching ? 'is-searching' : ''}`}>
    {!selectedId&&!cartOpen&&!christmasPage&&<ChristmasBanner/>}
    <StoreHeader query={query} onChange={beginSearch} onSearch={submitSearch} onWorldSearch={openWorldSearch} onHome={goHome} onHow={showHow} onBack={selectedId || cartOpen ? backToResults : undefined} cartCount={cart.length} onCart={openCart} onTracking={()=>setTrackingOpen(true)} onAffiliates={()=>setAffiliateOpen(true)} />
    {cartOpen ? <CartPage onMercadoPago={() => setMpBooks(cart)} books={cart} onRemove={removeFromCart} onBrowse={backToResults} onOpen={openBook} onCheckout={() => checkout(cart)} checking={checking} error={checkoutError} problems={cartProblems} storageWarning={storageWarning} /> : christmasPage ? <ChristmasOffers renderBook={book=><BookCard key={book.id} book={book} onOpen={openBook} onAdd={addToCart} inCart={cart.some(item=>item.id===book.id)}/>}/> : selectedId ? selectedBook ? <BookDetail key={selectedBook.id} book={selectedBook} onMercadoPago={() => setMpBooks([selectedBook])} onAdd={addToCart} onBuy={() => checkout([selectedBook])} checking={checking} checkoutError={checkoutError} onOpen={openBook} catalogBooks={books} cart={cart} /> : <section className="detail-state"><p role="status">{error || 'Buscando la ficha del libro…'}</p><button className="back-link" onClick={backToResults}>← Volver al catálogo</button></section> : <>
    {!searching && <><ServiceIntro onHow={showHow} catalogTotal={catalogTotal} /><AffiliateInvitation onOpen={()=>setAffiliateOpen(true)}/><OurStory /><CustomerStories /><SpecialistShelves selected={shelf} onSelect={selectShelf} /></>}
    <section className="catalog" id="catalogo">
      <div className="catalog-layout">
        <aside className="theme-panel" aria-label="Temas del catálogo">
          <p className="eyebrow">Explora por tema</p>
          <div className="theme-list">
            {themes.map((theme) => {
              const active = normalizedQuery === theme.search.toLocaleLowerCase('es-MX');
              return <button className={`theme-button ${active && (theme.search || shelf === 'all') ? 'is-active' : ''}`} key={theme.search || 'all'} onClick={() => { setShelf('all'); applyCatalogSearch(theme.search); }}>{theme.label}<span>→</span></button>;
            })}
          </div>
        </aside>
        <div className="catalog-content" aria-busy={pendingSearch}>
          <div className="catalog-top"><div><p className="eyebrow">{searching ? 'Tu búsqueda, aquí mismo' : 'Un estante abierto al mundo'}</p><h2>{searching ? 'Los libros que encontramos' : shelfTitle}</h2></div><a className="catalog-help" href={contactLink(`Hola, busco un ejemplar de «${appliedQuery || 'un libro difícil de encontrar'}». ¿Me ayudan a encontrarlo?`)} target="_blank" rel="noreferrer">¿No aparece? Lo buscamos para ti ↗</a></div>
          {!searching && <><div className="shelf-tabs" role="group" aria-label="Cambiar estante">{shelves.map(item => <button key={item.id} type="button" aria-pressed={shelf === item.id} onClick={() => selectShelf(item.id)}>{item.label}</button>)}</div>{shelf === 'first-editions' && <p className="edition-note">Primera edición indicada en la ficha. Sujeta a confirmación bibliográfica; no equivale necesariamente a la primera edición de la obra en todos los idiomas.</p>}</>}
          <div className="catalog-meta"><span>{pendingSearch ? 'Consultando títulos…' : `${total} ${total === 1 ? 'título' : 'títulos'} disponibles · ${BOOKS_PER_PAGE} por página`}</span>{!appliedQuery && <button className="refresh-selection" onClick={() => { setSelectionVersion((version) => version + 1); setPage(1); }}>↻ Ver otra selección</button>}<span>Envíos a todo México · Pago en OXXO</span></div>
          <div className="catalog-controls">
          {searching && <OrderControls value={order} onChange={value => { setOrder(value); setPage(1); }} />}
          {searching && <button type="button" className="refresh-selection catalog-share" onClick={() => void shareSearch()}>Copiar enlace de búsqueda</button>}
          <button className="refresh-selection" disabled={loading || refreshing} onClick={refreshCatalog}>
            {refreshing ? 'Actualizando catálogo…' : 'Actualizar catálogo'}
          </button>
          </div>
          {searching && shareFeedback?.query === appliedQuery && <div className="search-share-feedback">{shareFeedback.copied ? <p role="status">Enlace copiado. Puedes compartirlo para abrir estos resultados.</p> : <label>Copia este enlace para compartir la búsqueda<input readOnly value={new URL(catalogSearchPath(appliedQuery), location.origin).href} onFocus={event => event.currentTarget.select()} /></label>}</div>}
          {pendingSearch && <CatalogLoading />}
          <DeepSearchPanel query={query} openRequest={worldOpen} onOpened={()=>setWorldOpen(null)} initialRequest={worldRequest} onStarted={row=>{setWorldRequest(row);startWorldQuery(row.query);}} onResults={receiveWorldResults} />
          <div id="catalog-results" className="catalog-results" role="region" aria-label="Resultados del catálogo" tabIndex={-1}>
          {error && <p className="status error">{error}</p>}
          {!pendingSearch && !error && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next => { setPage(next); scrollTo({ top: 0, behavior: 'instant' }); }} />}
          {!pendingSearch && !error && <div className="book-grid">{pageBooks.map(book => <BookCard key={book.id} book={book} onOpen={openBook} onAdd={addToCart} inCart={cart.some(item => item.id === book.id)} />)}</div>}
          {!pendingSearch && !error && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next => { setPage(next); scrollTo({ top: 0, behavior: 'instant' }); }} />}
          {!pendingSearch && !error && total === 0 && <div className="empty-search"><h3>{!searching && shelf === 'first-editions' ? 'La próxima primera edición puede ser la tuya.' : 'Que no esté aquí no significa que no exista.'}</h3><p>{!searching && shelf === 'first-editions' ? 'Aún no hay ejemplares con primera edición indicada en este estante. Cuéntanos qué obra o edición estás buscando.' : 'Los libros raros y descatalogados son nuestra especialidad. Cuéntanos cuál buscas y revisaremos otras librerías alrededor del mundo.'}</p><a className="primary-link" href={contactLink(`Hola, busco ${!searching && shelf === 'first-editions' ? 'una primera edición' : `«${appliedQuery || 'un libro difícil de encontrar'}»`}. ¿Podrían ayudarme?`)} target="_blank" rel="noreferrer">Pedir una búsqueda personalizada ↗</a></div>}
          </div>
        </div>
      </div>
    </section>
    {!searching && <HowItWorks />}
    </>}
    {!searching&&!selectedId&&!cartOpen&&<section className="order-tracking-invite"><div><h2>¿Ya esperas la llegada de tu libro?</h2><p>Consulta su avance con tu nombre, título o folio. Seguimos contigo hasta que llegue a tu hogar.</p></div><button onClick={()=>setTrackingOpen(true)}>Consultar avance de mi pedido →</button></section>}
    <section className="trust-strip"><span>✦ Libros raros y descatalogados</span><span>✦ Paga en OXXO sin ingresar datos bancarios</span><span>✦ Atención por WhatsApp</span></section>
    <SiteFooter onAffiliates={() => setAffiliateOpen(true)} />
    {affiliateOpen&&<AffiliateProgram onClose={()=>setAffiliateOpen(false)}/>}
    {cartNotice && <div className="cart-feedback" role="status"><span aria-hidden="true">✓</span>{cartNotice}</div>}
    {mpBooks && <MercadoPagoCheckout books={mpBooks} onClose={() => { setMpBooks(null); const url = new URL(location.href); url.searchParams.delete('pedido'); history.replaceState(null, '', url.pathname + url.search + url.hash); }} />}
    {worldPrompt&&<WorldSearchPrompt query={worldPrompt} busy={worldBusy} error={worldError} onClose={()=>setWorldPrompt('')} onConfirm={(phone,consent)=>void confirmWorldSearch(phone,consent)}/>}
    {trackingOpen&&<OrderTracking onClose={()=>setTrackingOpen(false)}/> }
    {ticketBooks && <OxxoTicket books={ticketBooks} onClose={() => setTicketBooks(null)} />}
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
