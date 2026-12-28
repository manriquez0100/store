import { ChristmasOffers, BookPrice,usePriceClock } from './ChristmasOffers';
import { AffiliateInvitation, AffiliateProgram } from './AffiliateProgram';
import { bookPath, routeBookId, navigateStore, readStaticBook } from './services/bookRoutes';
import { catalogSearchPath, normalizeCatalogQuery, readCatalogQuery } from './services/catalogSearchLink';
import { updatePageSeo } from './services/pageSeo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bibliographicText, homeShelves, thematicShelves } from './services/readingShelf';
import { getCatalogPage, getCatalogBook, getCatalogRecommendations, getCatalogVariants } from './services/catalogRepository';
import type { CatalogOrder, CatalogShelf, CatalogFilters } from './services/catalogRepository';
import {CatalogFiltersBar} from './CatalogFiltersBar';
import {readFavorites,saveFavorites} from './services/favorites';
import {layoutVariant} from './services/layoutExperiment';
import { OxxoTicket } from './OxxoTicket';
import { BookShareCard } from './BookShareCard';
import { CartPage } from './CartPage';
import { useGuestCart } from './useGuestCart';
import { addCartBook } from './services/guestCart';
import { refreshCheckoutBooks } from './services/checkout';
import { contactLink, estimatedArrival } from './services/paymentInstructions';
import { bookSource, bookSourcePriority } from './services/bookSource';
import { confirmationMessage, offersShippingCheck, purchaseReadiness } from './services/purchaseReadiness';
import type { Book } from './types';
import { MercadoPagoCheckout } from './MercadoPagoCheckout';
import { Journey, Support } from './Trust';
import { OrderTracking } from './OrderTracking';
import { readOrderTrackingFolio } from './services/orderTrackingLink';
import { OrderControls } from './OrderControls';
import { OurStory } from './OurStory';
import { CustomerStories } from './CustomerStories';
import { StoreHeader } from './StoreHeader';
import { SiteFooter } from './SiteFooter';
import { trackCatalogEvent } from './services/catalogAnalytics';
import {trackStoreAction,trackStorePage} from './services/storeActivity';
import {WorldSearchStatus} from './WorldSearchStatus';
import {WorldSearchPage} from './WorldSearchPage';
import {bookSearchText,catalogMatcher} from './services/catalogSearch';
import {galleryPhotos} from './services/galleryImages';
import {LocalQuotes} from './LocalQuotes';
import {clearCatalogIntent,holdCatalog,submitQuote} from './services/searchOutbox';
import {readSearchAccess,readSavedWorldSearch} from './services/worldSearch';
import type {QueuedSearch} from './services/worldSearch';
import {HomeOffers} from './HomeOffers';
import {RareBooks,RareBooksInvitation} from './RareBooks';
import './searchJourney.css';
import './bookGallery.css';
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

function Cover({ book, large = false, imageUrl = book.imageUrl, imageCandidates = [], imageAlt }: { book: Book; large?: boolean; imageUrl?: string; imageCandidates?: string[]; imageAlt?: string }) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setAttempt(0), [imageUrl,book.id]);
  const candidates=[...new Set([imageUrl,...imageCandidates].filter((url):url is string=>Boolean(url?.trim())))];
  const currentImage=candidates[attempt];
  const hasImage = Boolean(currentImage);
  return (
    <div className="branded-cover">
      <p className="cover-brand">Los libros de la buena memoria</p>
      <div className={`book-cover ${book.coverTone} ${large ? 'book-cover-large' : ''} ${hasImage ? 'has-photo' : ''}`}>
      {hasImage && <img className="book-photo" src={currentImage} alt={imageAlt || `Portada de ${book.title}`} loading={large ? 'eager' : 'lazy'} onError={() => setAttempt(value=>value+1)} />}
      {!hasImage && <><span className="cover-stamp">LBM</span><strong>{book.title}</strong>{bibliographicText(book.author) && <small>{book.author}</small>}</>}
      {hasImage && <span className="cover-stamp image-stamp">LBM</span>}
      </div>
    </div>
  );
}

export function BookGallery({ book, large = false, onOpen }: { book: Book; large?: boolean; onOpen?: () => void }) {
  const images = galleryPhotos(book,large);
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = Math.min(index, Math.max(0, images.length - 1));
  useEffect(() => {setIndex(0);setExpanded(false);}, [book.id]);
  useEffect(() => setImageAttempt(0), [current, book.id]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (expanded && !dialog.open) dialog.showModal();
    if (!expanded && dialog.open) dialog.close();
  }, [expanded]);
  const photo=images[current];
  const alternatives=[...(large?photo?.fullSize.slice(1)||[]:[]),...images.filter((_,position)=>position!==current).map(image=>large?image.fullSize[0]:image.preview)];
  const cover = <Cover book={book} large={large} imageUrl={photo?(large?photo.fullSize[0]:photo.preview):''} imageCandidates={alternatives} imageAlt={`Foto ${current + 1} de ${images.length} de ${book.title}`} />;
  return <div className={`book-gallery ${large ? 'book-gallery-large' : ''}`} role="group" aria-roledescription="carrusel" aria-label={`Imágenes de ${book.title}`}>
    {onOpen ? <a className="cover-button" href={bookPath(book.id)} onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen();}}} aria-label={`Ver ${book.title}`}>{cover}</a> : large && images.length ? <button type="button" className="cover-button gallery-expand" onClick={() => setExpanded(true)} aria-label={`Ampliar foto ${current + 1} de ${book.title}`}>{cover}<span className="gallery-expand-label" aria-hidden="true">↗ Ampliar foto</span></button> : cover}
    {images.length > 1 && <>
      <button type="button" className="gallery-arrow gallery-prev" data-analytics="gallery_previous" aria-label={`Imagen anterior de ${book.title}`} onClick={() => setIndex((current + images.length - 1) % images.length)}>{'<'}</button>
      <button type="button" className="gallery-arrow gallery-next" data-analytics="gallery_next" aria-label={`Siguiente imagen de ${book.title}`} onClick={() => setIndex((current + 1) % images.length)}>{'>'}</button>
      <span className="gallery-count" aria-live="polite" aria-atomic="true">{current + 1} / {images.length}</span>
    </>}
    {large && images.length > 0 && <dialog ref={dialogRef} className="book-image-dialog" aria-label={`Fotos ampliadas de ${book.title}`} onClose={() => setExpanded(false)} onClick={event => {if(event.target === event.currentTarget)setExpanded(false);}} onKeyDown={event => {
      if(event.key === 'ArrowLeft'){event.preventDefault();setIndex((current + images.length - 1) % images.length);}
      if(event.key === 'ArrowRight'){event.preventDefault();setIndex((current + 1) % images.length);}
    }}>
      <div className="book-image-dialog-content">
        <header><div><strong>{book.title}</strong><span>Foto {current + 1} de {images.length}</span></div><button type="button" className="book-image-close" onClick={() => setExpanded(false)} aria-label="Cerrar imagen ampliada">✕</button></header>
        <div className={`book-image-stage ${images.length === 1 ? 'is-single' : ''}`}>
          {images.length > 1 && <button type="button" className="book-image-navigation" onClick={() => setIndex((current + images.length - 1) % images.length)} aria-label="Foto anterior">‹</button>}
          {photo?.fullSize[imageAttempt] ? <img src={photo.fullSize[imageAttempt]} alt={`Foto ${current + 1} de ${book.title} ampliada`} onError={() => setImageAttempt(value => value + 1)} /> : <p role="status">No pudimos cargar esta foto. Prueba con otra imagen.</p>}
          {images.length > 1 && <button type="button" className="book-image-navigation" onClick={() => setIndex((current + 1) % images.length)} aria-label="Foto siguiente">›</button>}
        </div>
        {images.length > 1 && <div className="book-image-thumbnails" aria-label="Elegir foto">{images.map((image, position) => <button type="button" key={image.preview} className={position === current ? 'is-current' : ''} aria-label={`Ver foto ${position + 1}`} aria-current={position === current ? 'true' : undefined} onClick={() => setIndex(position)}><img src={image.preview} alt="" loading="lazy" /></button>)}</div>}
      </div>
    </dialog>}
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

function BookCard({ book, onOpen, onAdd, inCart,variantCount=1,favorite=false,onFavorite }: { book: Book; onOpen: (id: string) => void; onAdd: (book: Book) => void; inCart: boolean;variantCount?:number;favorite?:boolean;onFavorite?:(id:string)=>void }) {
  book=applyPromotion(book);
  const status = purchaseReadiness(book);
  const author = bibliographicText(book.author);
  const edition = bibliographicText(book.edition) || bibliographicText(book.format);
  const condition = bibliographicText(book.condition);
  const binding = [edition, condition].filter(Boolean).join(' · ');
  return <article className={`book-card source-frame ${book.regularPrice?'is-gift':''}`} data-source={bookSource(book.source).id}>
    {onFavorite&&<button type="button" className="favorite-button" aria-label={`${favorite?'Quitar de':'Guardar en'} favoritos: ${book.title}`} aria-pressed={favorite} onClick={()=>onFavorite(book.id)}>{favorite?'♥':'♡'}</button>}
    <BookGallery book={book} onOpen={() => onOpen(book.id)} />
    <div className="book-card-info">
      <h3><a className="book-title-link" href={bookPath(book.id)} onClick={event=>{
        if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen(book.id);}
      }}>{book.title}</a></h3>
      {author && <p>{author}</p>}
      {variantCount>1&&<a className="variant-link" href={bookPath(book.id)} onClick={event=>{event.preventDefault();onOpen(book.id);}}>Ver {variantCount} ejemplares relacionados →</a>}
      {binding && <small>{binding}</small>}
      <small className="card-delivery">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 2v6m8-6v6"/>
        </svg>
        {estimatedArrival(book)}
      </small>
      {!status.ready && <small className="card-shipping-note"><b>Por confirmar antes de pagar.</b> {status.explanation}</small>}
      <BookPrice className="card-price" book={book}/>
      {!status.ready ? <a className="product-add manual-quote-button" href={contactLink(confirmationMessage(book))} target="_blank" rel="noreferrer">{status.action} ↗</a> : <button type="button" className="product-add" onClick={() => onAdd(book)}
        aria-label={`${inCart ? 'Ver en el carrito' : 'Agregar al carrito'}: ${book.title}`}>
        {inCart ? 'En el carrito · Ver →' : 'Agregar al carrito'}
      </button>}
      {book.regularPrice&&<span className="gift-bow" role="img" aria-label="Oferta navideña"><svg viewBox="0 0 40 36" fill="currentColor"><path d="M20 15C-3 17 0-8 16 5l4 8 4-8C40-8 43 17 20 15ZM17 18 8 34l-2-8-6 1 13-13Zm6 0 9 16 2-8 6 1-13-13Z"/></svg><span>Un libro para regalar</span></span>}
    </div>
  </article>;
}


function CatalogLoading() {
  return <div className="catalog-loading"><p role="status">Buscando ese libro para ti…</p><div className="book-grid skeleton-grid" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <div className="skeleton-card" key={i}><div className="skeleton-cover" /><span /><span /><span /></div>)}</div></div>;
}

const shelves = [
  { id: 'all', label: 'Selección' },
  { id: 'specialist', label: 'Libros con historia' },
  { id: 'first-editions', label: 'Primeras ediciones' },
] as const;

function scrollToCatalog() {
  requestAnimationFrame(() => document.getElementById('catalogo')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start',
  }));
}

function App() {
  const [layout]=useState(layoutVariant);
  useEffect(()=>{trackStoreAction('layout_exposure');},[]);
  const [affiliateOpen,setAffiliateOpen]=useState(false);
  const { cart, setCart, storageWarning } = useGuestCart();
  const [trackingFolio,setTrackingFolio]=useState(()=>readOrderTrackingFolio(location.hash));
  const [trackingOpen,setTrackingOpen]=useState(()=>Boolean(readOrderTrackingFolio(location.hash)));
  const [worldRequest,setWorldRequest]=useState<QueuedSearch|null>(null);
  const [worldBusy,setWorldBusy]=useState(false),[worldError,setWorldError]=useState('');
  const [privateSearch,setPrivateSearch]=useState(location.pathname==='/mi-busqueda/');
  const [fullCatalog,setFullCatalog]=useState(location.hash==='#catalogo'||new URLSearchParams(location.search).has('autor')||new URLSearchParams(location.search).has('editorial'));
  const [favoritesPage,setFavoritesPage]=useState(location.hash==='#favoritos');
  const [favoriteIds,setFavoriteIds]=useState(readFavorites);
  const [favoriteBooks,setFavoriteBooks]=useState<Book[]>([]);
  const [catalogFilters,setCatalogFilters]=useState<CatalogFilters>({groupEditions:new URLSearchParams(location.search).get('agrupar')!=='no'});
  const [variants,setVariants]=useState<Record<string,number>>({});
  const [personalizedIds,setPersonalizedIds]=useState<string[]>([]);
  const [browseCreator,setBrowseCreator]=useState(()=>({author:new URLSearchParams(location.search).get('autor')||'',publisher:new URLSearchParams(location.search).get('editorial')||''}));
  const [worldPage,setWorldPage]=useState(location.pathname==='/' && location.hash==='#busqueda-mundial');
  const [worldEntryQuery,setWorldEntryQuery]=useState(initialQuery);
  const draftQuery=useRef(initialQuery);
  const returnToCatalog = useRef(false);
  const [verifiedResults,setVerifiedResults]=useState<{id:string;books:Book[]}>();
  const [trackingBooks,setTrackingBooks]=useState<{requestId:string;books:Book[]}>();
  const searchIntent=useRef<{query:string;handled:boolean}|null>(null);
  const [mpBooks, setMpBooks] = useState<Book[] | null>(() => new URLSearchParams(location.search).has('pedido') ? [] : null);
  const [christmasPage,setChristmasPage]=useState(location.pathname==='/ofertas-navidenas/');
  const [rarePage,setRarePage]=useState(location.pathname==='/libros-raros/');
  const returnToRare=useRef(false);
  const returnToPrivate=useRef<string|null>(null);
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
  const [order, setOrder] = useState<CatalogOrder>('price-asc');
  const [shelf, setShelf] = useState<CatalogShelf>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogBackup, setCatalogBackup] = useState(false);
  const [detailBook, setDetailBook] = useState<Book | null>(readStaticBook);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [shareFeedback, setShareFeedback] = useState<{ query: string; copied: boolean } | null>(null);
  const currentQuery=useRef(appliedQuery);currentQuery.current=appliedQuery;
  const [refreshVersion, setRefreshVersion] = useState(0);
  const lastRefresh = useRef(0);
  const searching = Boolean(appliedQuery.trim());
  const activeRequest = searching && worldRequest?.query === appliedQuery ? worldRequest : null;
  const catalogOrder = searching || fullCatalog ? order : 'relevance';

  useEffect(() => {
    const onHashChange = () => {
      const bookId = selectedBookId();
      const isCart = location.hash === '#/carrito';
      const folio = readOrderTrackingFolio(location.hash);
      setTrackingFolio(folio);
      if (folio) setTrackingOpen(true);
      setChristmasPage(location.pathname === '/ofertas-navidenas/');
      setRarePage(location.pathname === '/libros-raros/');
      setPrivateSearch(location.pathname === '/mi-busqueda/');
      setFullCatalog(location.hash === '#catalogo'||new URLSearchParams(location.search).has('autor')||new URLSearchParams(location.search).has('editorial'));
      setFavoritesPage(location.hash === '#favoritos');
      setBrowseCreator({author:new URLSearchParams(location.search).get('autor')||'',publisher:new URLSearchParams(location.search).get('editorial')||''});
      const isWorld = location.pathname === '/' && location.hash === '#busqueda-mundial';
      setWorldPage(isWorld);
      if (isWorld) setWorldEntryQuery(draftQuery.current || readCatalogQuery(location.search));
      if (['#ofertas','#nuestra-historia'].includes(location.hash)) {
        requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
      }
      setSelectedId(bookId);
      setCartOpen(isCart);
      if (location.pathname === '/' && !bookId && !isCart) {
        const next = readCatalogQuery(location.search);
        if (location.hash === '#catalogo') {
          if (!returnToCatalog.current) setPage(1);
          scrollToCatalog();
        }
        returnToCatalog.current = false;
        if (next !== currentQuery.current) {
          setWorldRequest(null);
          setWorldError('');
          setWorldBusy(false);
          draftQuery.current=next;
          setQuery(next);
          setAppliedQuery(next);
          setPage(1);
          setShareFeedback(null);

        }
      }
    };
    addEventListener('hashchange', onHashChange);
    addEventListener('popstate', onHashChange);
    if (['#catalogo','#ofertas','#nuestra-historia'].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'});
    }
    return () => { removeEventListener('hashchange', onHashChange); removeEventListener('popstate', onHashChange); };
  }, []);

  useEffect(() => {
    if (selectedId || cartOpen || christmasPage || rarePage || privateSearch || worldPage || favoritesPage) return;
    if (activeRequest) {
      setLoading(false);
      setError('');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    const force = refreshVersion !== lastRefresh.current;
    lastRefresh.current = refreshVersion;
    getCatalogPage(page, appliedQuery, selectionVersion, force, catalogOrder, searching ? 'all' : shelf,
      {...catalogFilters,...browseCreator},!fullCatalog&&!searching&&shelf==='all'?favoriteIds:[]).then(result => {
      if (cancelled) return;
      setCatalogBackup(Boolean(result.backup));
      if(!result.backup && appliedQuery.trim())trackStoreAction(result.total?'search_results':'search_empty',{resultCount:result.total,count:result.books.length});
      setBooks(result.books);setTotal(result.total);setCatalogTotal(result.catalogTotal);setVariants(result.variants||{});setPersonalizedIds(result.personalizedIds||[]);
      const intent=searchIntent.current;
      if(appliedQuery.trim()&&intent?.query===appliedQuery&&!intent.handled){
        intent.handled=true;
        if(result.backup)holdCatalog(appliedQuery);
        else if(result.total===0)void startQueuedSearch(appliedQuery);
        else clearCatalogIntent(appliedQuery);
      } else if (!result.backup && appliedQuery && result.total===0) {
        // A shared URL never creates a request. Restore only this device's saved access.
        const saved = readSavedWorldSearch(appliedQuery);
        if (saved) setWorldRequest({...saved,query:appliedQuery});
      }
      if (result.page !== page) setPage(result.page);
    }).catch((cause: Error) => {
      if(cancelled)return;
      const intent=searchIntent.current;
      if(appliedQuery.trim()&&intent?.query===appliedQuery&&!intent.handled){
        intent.handled=true;
        holdCatalog(appliedQuery);
      }
      setError(cause.message);
    })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, appliedQuery, selectionVersion, refreshVersion, selectedId, catalogOrder, shelf, cartOpen, christmasPage, rarePage, privateSearch, activeRequest, worldPage,favoritesPage,catalogFilters,browseCreator,fullCatalog,favoriteIds]);
  useEffect(()=>{
    if(!favoritesPage)return;
    let live=true;
    void Promise.allSettled(favoriteIds.slice(0,20).map(id=>getCatalogBook(id))).then(rows=>{
      if(live)setFavoriteBooks(rows.flatMap(row=>row.status==='fulfilled'?[row.value]:[]));
    });
    return ()=>{live=false;};
  },[favoritesPage,favoriteIds]);
  const toggleFavorite=(id:string)=>setFavoriteIds(previous=>{
    const next=previous.includes(id)?previous.filter(item=>item!==id):[id,...previous].slice(0,100);
    saveFavorites(next);return next;
  });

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
      setCart(previous => previous.map(book => fresh.has(book.id) ? {...fresh.get(book.id)!, quantity:book.quantity || 1} : book));
      setBooks(previous => previous.map(book => fresh.get(book.id) ?? book));
      setDetailBook(previous => previous ? fresh.get(previous.id) ?? previous : previous);
      setCartProblems(result.problems);
      if (Object.keys(result.problems).length) setCheckoutError('No pudimos confirmar todos los ejemplares. Revisa los avisos o vuelve a intentarlo.');
      else {setTicketBooks(result.books.map(book=>({...book,quantity:selection.find(item=>item.id===book.id)?.quantity || 1})));trackStoreAction('oxxo_ticket_open',{method:'oxxo_transfer',count:result.books.length});}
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

  const selectedBook = (detailBook?.id === selectedId ? detailBook : null) ?? books.find((book) => book.id === selectedId) ?? null;
  const lastTrackedBook=useRef<string|null>(null);
  useEffect(()=>{
    if(!selectedId){lastTrackedBook.current=null;return;}
    if(selectedBook&&lastTrackedBook.current!==selectedId){lastTrackedBook.current=selectedId;trackCatalogEvent({kind:'view',bookId:selectedId});trackStoreAction('book_open',{bookId:selectedId,bookTitle:selectedBook.title,query:appliedQuery});}
  },[selectedId,selectedBook]);
  useEffect(() => { if (!selectedId || selectedBook) updatePageSeo(selectedBook, cartOpen); }, [selectedId, selectedBook, cartOpen, christmasPage, privateSearch,browseCreator]);
  useEffect(()=>{if(trackStorePage()&&cartOpen)trackStoreAction('cart_view',{count:cart.length});},[selectedId,cartOpen,christmasPage,appliedQuery]);
  const totalPages = activeRequest ? 1 : Math.ceil(total / BOOKS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageBooks = useMemo(() => {
    if (!activeRequest) return books;
    if (verifiedResults?.id !== activeRequest.requestId) return [];
    const rank = catalogMatcher(appliedQuery);
    return verifiedResults.books.map(book=>({book,score:rank({...book,text:bookSearchText(book)})})).sort((a,b)=>
      (order==='price-asc' ? a.book.price-b.book.price : order==='price-desc' ? b.book.price-a.book.price :
        b.score-a.score || bookSourcePriority(a.book.source)-bookSourcePriority(b.book.source))
      || a.book.id.localeCompare(b.book.id)).map(item=>item.book);
  }, [activeRequest,verifiedResults,appliedQuery,books,order]);
  const openBook = (id: string) => {
    if(privateSearch) returnToPrivate.current=location.pathname+location.hash;
    if(rarePage)returnToRare.current=true;
    if (fullCatalog) returnToCatalog.current = true;
    navigateStore(bookPath(id));
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const openCart = () => {
    if(privateSearch) returnToPrivate.current=location.pathname+location.hash;
    if (rarePage) returnToRare.current = true;
    if (fullCatalog) returnToCatalog.current = true;
    navigateStore('/#/carrito');
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const addToCart = (book: Book) => { trackStoreAction('cart_add',{bookId:book.id,bookTitle:book.title,query:appliedQuery}); setCartNotice('Ejemplar agregado a tu carrito.'); setCart(previous => addCartBook(previous, applyPromotion(book))); setCartProblems({}); openCart(); };
  const changeCartQuantity = (id:string, delta:number) => { setCart(previous=>previous.map(book=>book.id===id?{...book,quantity:Math.max(1,Math.min(20,(book.quantity||1)+delta))}:book)); setCheckoutError(''); };
  const removeFromCart = (id: string) => { trackStoreAction('cart_remove',{bookId:id,bookTitle:cart.find(book=>book.id===id)?.title}); setCart(previous => previous.filter(book => book.id !== id)); setCheckoutError(''); setCartProblems(previous => { const next = { ...previous }; delete next[id]; return next; }); };
  const goHome = () => { returnToPrivate.current=null; returnToRare.current = false; navigateStore('/'); setSelectedId(null); setCartOpen(false); setFavoritesPage(false);setBrowseCreator({author:'',publisher:''}); draftQuery.current=''; setQuery(''); setAppliedQuery(''); setShelf('all'); setSelectionVersion(selectionSeed()); setPage(1); scrollTo({ top: 0, behavior: 'instant' }); };
  const beginSearch = (value: string) => { draftQuery.current=value; setQuery(value); };
  const applyCatalogSearch = (value: string) => {
    const next = normalizeCatalogQuery(value);
    const path = catalogSearchPath(next);
    if (path !== location.pathname + location.search + location.hash) navigateStore(path);
    draftQuery.current=next;
    setQuery(next);
    setAppliedQuery(next);
    setPage(1);
    setShareFeedback(null);
  };
  const submitSearch = () => {
    returnToRare.current = false;
    returnToPrivate.current=null;
    const searched=normalizeCatalogQuery(query);
    if(searched){holdCatalog(searched,true);trackCatalogEvent({kind:'search',query:searched,origin:'catalog'});trackStoreAction('catalog_search',{query:searched});}
    searchIntent.current={query:searched,handled:false};setWorldError('');
    applyCatalogSearch(query);
    setWorldRequest(null);
    setLoading(true);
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
  const backToResults = () => {
    const path=returnToPrivate.current ?? (returnToRare.current ? '/libros-raros/' : returnToCatalog.current ? '/#catalogo' : catalogSearchPath(appliedQuery));
    returnToPrivate.current=null;
    navigateStore(path);
    returnToRare.current=false;
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const pendingSearch = loading;
  const catalogHelp = <a href={contactLink(appliedQuery
    ? `Hola, ¿me ayudan a buscar «${appliedQuery}» y confirmar precio y disponibilidad?`
    : 'Hola, ¿me ayudan a encontrar un libro?')} target="_blank" rel="noreferrer">Consultar por WhatsApp ↗</a>;
  function openMercadoPago(selection:Book[]){trackStoreAction('checkout_open',{method:'mercadopago',count:selection.length});setMpBooks(selection);}
  async function startQueuedSearch(value:string){
    setWorldBusy(true);setWorldError('');
    try{const row=await submitQuote(value);if(currentQuery.current===value)setWorldRequest({...row,query:value});}
    catch(cause){if(currentQuery.current===value)setWorldError((cause as Error).message);}
    finally{if(currentQuery.current===value)setWorldBusy(false);}
  }
  function receiveWorldBooks(incoming:Book[]){
    if(!worldRequest||worldRequest.query!==currentQuery.current)return;
    setVerifiedResults({id:worldRequest.requestId,books:incoming.slice(0,BOOKS_PER_PAGE)});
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
  const selectShelf = (next: CatalogShelf) => {
    trackStoreAction('shelf_change');setShelf(next); setPage(1);
  };
  const home = !worldPage && !privateSearch && !selectedId && !cartOpen && !christmasPage && !rarePage && !favoritesPage && !searching && !fullCatalog;
  const personalized=home?books.filter(book=>personalizedIds.includes(book.id)):[];
  const selection = useMemo(()=>homeShelves(home ? books.filter(book=>!personalizedIds.includes(book.id)) : []),[home,books,personalizedIds]);
  const header=<><StoreHeader home={home} worldSearch={worldPage} query={query} onChange={beginSearch} onSearch={submitSearch} onHome={goHome} onWorldSearch={()=>{navigateStore('/#busqueda-mundial');scrollTo({top:0,behavior:'instant'});}} onBack={selectedId||cartOpen?backToResults:undefined} cartCount={cart.reduce((n,book)=>n+(book.quantity||1),0)} onCart={openCart} onTracking={()=>setTrackingOpen(true)}/><LocalQuotes/></>;
  const pagination = !home && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={next=>{
    trackStoreAction('pagination',{count:next}); setPage(next); scrollToCatalog();
  }}/>;
  const renderCard=(book:Book)=><BookCard key={book.id} book={book} onOpen={openBook} onAdd={addToCart} inCart={cart.some(item=>item.id===book.id)} variantCount={variants[book.id]} favorite={favoriteIds.includes(book.id)} onFavorite={toggleFavorite}/>;
  if(privateSearch){const access=readSearchAccess();return <main className="store-page search-journey">{header}{access?<><WorldSearchStatus key={access.requestId} access={access} onBooks={(incoming,title)=>{const rank=catalogMatcher(title);const books=incoming.map(book=>({book,score:rank({...book,text:bookSearchText(book)})})).sort((a,b)=>a.book.price-b.book.price||b.score-a.score||bookSourcePriority(a.book.source)-bookSourcePriority(b.book.source)||a.book.id.localeCompare(b.book.id)).map(item=>item.book);setTrackingBooks({requestId:access.requestId,books});}}/><div className="book-grid private-search-books catalog-density">{trackingBooks?.requestId===access.requestId&&trackingBooks.books.map(renderCard)}</div></>:<section className="world-status"><h1>Revisa tu enlace de seguimiento</h1><p>Abre el enlace privado completo que recibiste al registrar la búsqueda.</p></section>}<SiteFooter onAffiliates={()=>setAffiliateOpen(true)}/>{affiliateOpen&&<AffiliateProgram onClose={()=>setAffiliateOpen(false)}/>}</main>;}
  return <main className={`store-page search-journey layout-${layout} ${searching?'is-searching':''}`}>
    {header}
    {worldPage?<WorldSearchPage initialQuery={worldEntryQuery}/>:cartOpen?<CartPage onMercadoPago={()=>openMercadoPago(cart)} books={cart} onRemove={removeFromCart} onQuantity={changeCartQuantity} onBrowse={backToResults} onOpen={openBook} onCheckout={()=>checkout(cart)} checking={checking} error={checkoutError} problems={cartProblems} storageWarning={storageWarning}/>:christmasPage?<ChristmasOffers renderBook={renderCard}/>:rarePage?<RareBooks renderBook={renderCard}/>:favoritesPage?<section className="catalog favorites-page"><h1>Mis libros guardados</h1><p>Se conservan en este navegador, sin abrir una cuenta.</p>{favoriteIds.length?<div className="book-grid catalog-density">{favoriteBooks.map(renderCard)}</div>:<p>Aún no guardas ningún libro. Usa el corazón de una ficha para encontrarla aquí.</p>}</section>:selectedId?selectedBook?<BookDetail key={selectedBook.id} book={selectedBook} onMercadoPago={()=>openMercadoPago([selectedBook])} onAdd={addToCart} onBuy={()=>checkout([selectedBook])} checking={checking} checkoutError={checkoutError} onOpen={openBook} catalogBooks={books} cart={cart} favorite={favoriteIds.includes(selectedBook.id)} onFavorite={toggleFavorite}/>:<section className="detail-state"><p role="status">{error||'Buscando la ficha del libro…'}</p><button onClick={backToResults}>Volver al catálogo</button></section>:<>
      <section className="catalog journey-catalog" id="catalogo" aria-label="Resultados del catálogo" tabIndex={-1} aria-busy={pendingSearch}>
        <div className="catalog-top" id="catalog-results">
          {home ? <h2>Hallazgos para ti</h2> : <h1>{browseCreator.author?`Libros de ${browseCreator.author}`:browseCreator.publisher?`Editorial ${browseCreator.publisher}`:searching ? (activeRequest || worldBusy || worldError ? 'Tu búsqueda mundial' : 'Resultados de tu búsqueda') : 'Todo el catálogo'}</h1>}
          {searching ? !activeRequest && !worldBusy && !worldError && !!pageBooks.length && !pendingSearch && !error && <button className="text-button" onClick={()=>void shareSearch()}>Copiar enlace de búsqueda</button> :
            <div className="library-shelves" role="group" aria-label="Estantes de la librería">
              {shelves.map(item => <button type="button" key={item.id} aria-pressed={item.id===shelf} onClick={()=>selectShelf(item.id)}>{fullCatalog && item.id==='all' ? 'Todos' : item.label}</button>)}
            </div>}
        </div>
        {searching&&shareFeedback?.query===appliedQuery&&<p role="status">{shareFeedback.copied?'Enlace copiado.':'Puedes compartir la dirección de esta página.'}</p>}
        {!pendingSearch && !error && !activeRequest && !worldBusy && !worldError && catalogBackup && (
          <div role="status" className="catalog-backup">
            <strong>Estás viendo el catálogo de respaldo.</strong>{' '}
            {searching && !total
              ? 'No hay coincidencias en esta copia. La búsqueda mundial solo comenzará si el catálogo actualizado tampoco tiene coincidencias.'
              : 'El catálogo en vivo está temporalmente ocupado. Confirma precios y disponibilidad antes de comprar.'}
            {' '}{catalogHelp}
          </div>
        )}
        {!catalogBackup && !pendingSearch && !error && !activeRequest && !worldBusy && !worldError && (home && catalogTotal > 0
          ? <p className="catalog-result-count">{catalogTotal.toLocaleString('es-MX')} fichas en el catálogo <span>· Esta es una selección</span></p>
          : searching && total > 0 ? <p className="catalog-result-count" role="status">{total.toLocaleString('es-MX')} {total===1?'coincidencia':'coincidencias'} para «{appliedQuery}»</p> : null)}
        {!home && !error && pageBooks.length>1 && <OrderControls value={order} onChange={value=>{trackStoreAction('sort_change',{sort:value});setOrder(value);setPage(1);}}/>}
        {!home&&!activeRequest&&!worldBusy&&<CatalogFiltersBar value={catalogFilters} onChange={next=>{setCatalogFilters(next);setPage(1);}}/>}
        {pendingSearch&&<CatalogLoading/>}
        {error&&<div role="alert" className="catalog-retry">
          <p>{error} {searching && 'No pudimos comprobar el catálogo. Aún no hemos iniciado una búsqueda mundial.'}</p>
          <button type="button" onClick={()=>setRefreshVersion(version=>version+1)}>Volver a intentar</button>{' '}{catalogHelp}
        </div>}
        {worldBusy&&<p role="status">Guardando tu solicitud para buscar en librerías de México y otros países…</p>}
        {worldError&&<div role="alert"><p>{worldError}</p><button onClick={()=>void startQueuedSearch(appliedQuery)} disabled={worldBusy}>Reintentar registro</button></div>}
        {activeRequest&&<WorldSearchStatus key={activeRequest.requestId} access={activeRequest} initial={activeRequest} onBooks={receiveWorldBooks}/>}
        {!pendingSearch&&!error&&<>
          {!catalogBackup && !pageBooks.length && !activeRequest && !worldBusy && !worldError && <p role="status">{searching ? 'Sin coincidencias en el catálogo. Pulsa «Buscar mi libro» para buscar en librerías del mundo.' : 'Por ahora no hay libros en este estante. Explora otra selección.'}</p>}
          {pagination}
          {home?<>{personalized.length>0&&<section className="thematic-shelf" aria-label="Inspirados en tus libros guardados"><h3>Inspirados en tus guardados</h3><p>Elegidos por los autores y temas de los libros que marcaste con el corazón en este navegador.</p><div className="book-grid catalog-density">{personalized.map(renderCard)}</div></section>}{thematicShelves(selection.picks).map(group=><section className="thematic-shelf" key={group.label}><h3>{group.label}</h3><div className="book-grid catalog-density">{group.books.map(renderCard)}</div></section>)}</>:<div className="book-grid catalog-density">{pageBooks.map(renderCard)}</div>}
          {pagination}
          {home && <a className="reader-catalog-link" href="/#catalogo">Explorar todo el catálogo →</a>}
        </>}
      </section>
      {home && <><HomeOffers books={selection.offers} renderBook={renderCard}/><RareBooksInvitation/><CustomerStories/><OurStory/><Journey track={()=>setTrackingOpen(true)}/></>}

      <AffiliateInvitation onOpen={()=>setAffiliateOpen(true)}/>
      <section className="order-tracking-invite"><div><h2>¿Ya esperas la llegada de tu libro?</h2><p>Consulta su avance con tu nombre, título o folio.</p></div><button data-analytics="order_tracking_open" onClick={()=>setTrackingOpen(true)}>Consultar avance de mi pedido →</button></section>

    </>}
    <SiteFooter onAffiliates={()=>setAffiliateOpen(true)}/>
    {affiliateOpen&&<AffiliateProgram onClose={()=>setAffiliateOpen(false)}/>}
    {cartNotice&&<div className="cart-feedback" role="status">{cartNotice}</div>}
    {mpBooks&&<MercadoPagoCheckout books={mpBooks} onClose={()=>{setMpBooks(null);const url=new URL(location.href);url.searchParams.delete('pedido');history.replaceState(null,'',url.pathname+url.search+url.hash);}}/>}
    {trackingOpen&&<OrderTracking key={trackingFolio||'manual'} initialFolio={trackingFolio||undefined} onClose={()=>{
      setTrackingOpen(false);
      if(readOrderTrackingFolio(location.hash)){
        history.replaceState(null,'',location.pathname+location.search);
        setTrackingFolio(null);
      }
    }}/>}
    {ticketBooks&&<OxxoTicket books={ticketBooks} onClose={()=>setTicketBooks(null)}/>}
  </main>;
}

function SellerReputation({ book }: { book: Book }) {
  const legacy = book.sellerReputation?.match(/([0-5](?:[.,]\d+)?)\s*(?:-star|stars?|estrellas?)/i);
  const rating = book.sellerRating ?? (legacy ? Number(legacy[1].replace(',', '.')) : undefined);
  if (rating === undefined || !Number.isFinite(rating) || rating < 0 || rating > 5) {
    return <span>{book.sellerReputation && book.sellerReputation.toLowerCase()!=='no disponible' ? book.sellerReputation : 'Sin valoración registrada'}</span>;
  }
  return <span className="seller-reputation" aria-label={`Reputación del vendedor: ${rating} de 5 estrellas`}>
    <span className="seller-stars" aria-hidden="true">
      <span>★★★★★</span>
      <span className="seller-stars-filled" style={{ width: `${rating / 5 * 100}%` }}>★★★★★</span>
    </span>
    <span>{rating}/5</span>
  </span>;
}

function BookDetail({ book, onMercadoPago, onAdd, onBuy, checking, checkoutError, onOpen, catalogBooks, cart, favorite, onFavorite }: {
  book: Book; onMercadoPago: () => void; onAdd: (book: Book) => void; onBuy: () => void; checking: boolean; checkoutError: string;
  onOpen: (id: string) => void; catalogBooks: Book[]; cart: Book[];favorite:boolean;onFavorite:(id:string)=>void;
}) {
  const priceNow=usePriceClock();book=applyPromotion(book,priceNow);
  const [recommendations, setRecommendations] = useState<Book[]>([]);
  const [related,setRelated]=useState<Book[]|null>(null);
  useEffect(() => {
    let cancelled = false;
    const candidates = catalogBooks.filter(item => item.id !== book.id && item.stock > 0);
    if (candidates.length) setRecommendations(candidates.slice().sort(() => Math.random() - .5).slice(0, 4));
    else getCatalogRecommendations(book.id).then(items => { if (!cancelled) setRecommendations(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, [book.id]);
  const humanPaymentLink = contactLink(`Hola, quiero contactarme con una persona antes de hacer mi pago por «${book.title}». En la ficha aparece ${money(book.price)}. ¿Me pueden orientar? ${location.origin}${bookPath(book.id)}`);
  const status=purchaseReadiness(book);
  const buscalibre=bookSource(book.source).id==='buscalibre';
  return <>
    <section className="detail-layout source-frame" data-source={bookSource(book.source).id}>
      <div className="detail-cover"><BookGallery book={book} large /><p className="care-caption">{book.actualPhotoUrl?.startsWith('https://') ? <><strong>El libro que ves es el que recibes.</strong> Revisa la <a target="_blank" rel="noreferrer" href={book.actualPhotoUrl}>fotografía del ejemplar ↗</a></> : <><strong>Queremos que el libro que ves sea el que recibes.</strong> La portada puede ser de referencia; confirma edición y estado con nosotros antes de pagar.</>}</p>{!book.catalogBackup && <BookShareCard book={book} />}</div>
      <article className="detail-copy" data-ready={status.ready} data-stock={book.stock}
        data-images={JSON.stringify(book.imageUrls || [])} data-delivery={book.delivery}>
        <p className="eyebrow">{book.category}</p>
        <h1>{book.title}</h1>
        <button type="button" className="detail-favorite" aria-pressed={favorite} onClick={()=>onFavorite(book.id)}>{favorite?'♥ Guardado en favoritos':'♡ Guardar en favoritos'}</button>
        {bibliographicText(book.author) && <h2><a href={`/?autor=${encodeURIComponent(book.author)}`}>{book.author} ↗</a></h2>}
        {['abebooks', 'tobeiradeoza'].includes(bookSource(book.source).id) && <AbeBooksOffer book={book} />}
        <p className="description">{book.description}</p>
        <dl>
          {bibliographicText(book.publisher) && <div><dt>Editorial</dt><dd><a href={`/?editorial=${encodeURIComponent(book.publisher)}`}>{book.publisher} ↗</a></dd></div>}
          {bibliographicText(book.year)&&<div><dt>Año</dt><dd>{book.year}</dd></div>}
          {book.pages > 0 && <div><dt>Páginas</dt><dd>{book.pages}</dd></div>}
          {bibliographicText(book.format) && <div><dt>Formato</dt><dd>{book.format}</dd></div>}
          {bibliographicText(book.edition) && <div><dt>Edición</dt><dd>{book.edition}</dd></div>}
          {bibliographicText(book.condition) && <div><dt>Condición</dt><dd>{book.condition}</dd></div>}
          {bibliographicText(book.isbn) && <div><dt>ISBN</dt><dd>{book.isbn}</dd></div>}
        </dl>
      </article>
      {!status.ready ? <aside className="purchase-card manual-quote-card"><p className="eyebrow">Datos pendientes de confirmar</p><h2>{status.action}</h2><p>{status.explanation}</p><BookPrice className="price" book={book}/>{buscalibre&&status.shippingConfirmed&&book.price>0&&<p className="final-home-price">El precio mostrado ya incluye el envío a tu domicilio. Confirmaremos los datos pendientes antes de habilitar el pago.</p>}<div className="purchase-cost-breakdown"><div><span>{status.shippingConfirmed ? buscalibre?'Precio con envío a domicilio':'Precio publicado' : 'Precio de referencia'}</span><strong>{book.price>0 ? money(book.price) : 'Por confirmar'}</strong></div><div><span>Envío</span><strong>{status.shippingConfirmed ? 'Incluido · $0 adicional' : 'Por confirmar'}</strong></div><div><span>{status.shippingConfirmed ? 'Total publicado' : 'Total a pagar'}</span><strong>{status.shippingConfirmed ? money(book.price) : 'Por confirmar'}</strong></div></div><p className="delivery">Llegada: {status.arrival}</p><a className="product-add manual-quote-button" href={contactLink(confirmationMessage(book))} target="_blank" rel="noreferrer">{status.action} por WhatsApp ↗</a></aside> : <aside className="purchase-card"><p className="eyebrow">Compra segura</p><p className="stock">● {book.stock} {book.stock === 1 ? 'ejemplar' : 'ejemplares'} según la última ficha</p><BookPrice className="price" book={book}/>{buscalibre&&<p className="final-home-price"><strong>Precio final con envío a tu domicilio incluido.</strong> Este es el total a pagar; no añadimos otro cargo de envío después.</p>}<div className="purchase-cost-breakdown"><div><span>{buscalibre?'Libro con envío a domicilio':'Precio publicado'}</span><strong>{money(book.price)}</strong></div><div><span>Envío</span><strong>{!status.shippingConfirmed?'Por confirmar':buscalibre?'Incluido en el precio':'Incluido · $0 adicional'}</strong></div><div><span>{!status.shippingConfirmed?'Pago del libro':buscalibre?'Total final a pagar':'Total'}</span><strong>{money(book.price)}</strong></div></div>{!status.shippingConfirmed&&<p className="payment-note">{status.explanation}</p>}
        <p className="delivery">⌁ Llegada estimada: {status.arrival}</p><button type="button" className="product-add detail-add" disabled={checking} onClick={() => onAdd(book)}>{cart.some(item => item.id === book.id) ? 'Ver en el carrito →' : 'Agregar al carrito'}</button>
        <button type="button" className="oxxo-button purchase-oxxo" disabled={checking} onClick={onBuy}>
          {checking ? 'Confirmando…' : <>Generar ticket de OXXO o transferencia <span aria-hidden="true">→</span></>}
        </button>
        {checkoutError && <p className="cart-problem" role="alert">{checkoutError}</p>}
        <button type="button" className="mp-cart" disabled={checking} onClick={onMercadoPago}>Pagar con Mercado Pago →</button>{offersShippingCheck(book) && <a className="human-payment-link" href={contactLink(confirmationMessage(book))} target="_blank" rel="noreferrer">Confirmar disponibilidad, envío y fecha por WhatsApp ↗</a>}<a className="human-payment-link" href={humanPaymentLink} target="_blank" rel="noreferrer">quiero contactarme con una persona antes de hacer mi pago. ↗</a><p className="payment-note payment-security">Para depositar o transferir, usa solo la cuenta de tu ticket. Si prefieres pagar con tarjeta, completa el pago en Mercado Pago.</p></aside>}
    </section>
    <section className="related-editions"><h2>Otros ejemplares de este título</h2><p>Compara edición, estado y precio antes de elegir.</p>{related===null?<button type="button" onClick={()=>void getCatalogVariants(book).then(setRelated).catch(()=>setRelated([]))}>Ver ejemplares relacionados</button>:related.length?<div className="book-grid catalog-density">{related.map(item=><BookCard key={item.id} book={item} onOpen={onOpen} onAdd={onAdd} inCart={cart.some(selected=>selected.id===item.id)}/>)}</div>:<p>No hay otros ejemplares identificados.</p>}<p><a href={`/?buscar=${encodeURIComponent(book.title)}&agrupar=no`}>Ver todos los resultados de este título →</a></p></section>
    <div className="care-detail"><Support message={`Hola, ¿me ayudan a confirmar la edición, el estado y las fotos de «${book.title}»? ${location.origin}/libro/${book.id}/`}/></div>
    <section className="purchase-steps"><p className="eyebrow">Cómo recibir tu libro</p><div>
      <p><b>01</b> {!status.ready?'Solicita la confirmación de disponibilidad, precio total y envío.':'Revisa la edición, el precio y la llegada estimada.'}</p>
      <p><b>02</b> {!status.ready?'Cuando confirmemos la cotización, te indicaremos cómo realizar el pago.':'Paga por adelantado en OXXO, por transferencia o con Mercado Pago.'}</p>
      <p><b>03</b> Consulta tu envío en la tienda o escríbenos por WhatsApp.</p>
    </div></section>
    {recommendations.length > 0 && <section className="book-recommendations" aria-labelledby="recommendations-title"><div className="recommendations-heading"><div><p className="eyebrow">Más libros por descubrir</p><h2 id="recommendations-title">Sigue explorando</h2></div><p>Más historias para tu próxima lectura.</p></div><div className="book-grid">{recommendations.map(item => <BookCard key={item.id} book={item} onOpen={onOpen} onAdd={onAdd} inCart={cart.some(selected => selected.id === item.id)} />)}</div></section>}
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
    {book.priceIncludesShipping === true && <p className="offer-shipping-status">La fuente indica envío a México; confirmaremos el costo y la disponibilidad antes de cotizar.</p>}
    {book.priceIncludesShipping === false && <p className="offer-shipping-status">Envío a México pendiente de cotizar.</p>}
    <details>
      <summary>Ubicación y detalles del envío</summary>
      <p>{book.sellerLocation || 'Ubicación por confirmar'}</p>
      <p>{estimatedArrival(book)}</p>
      <p>{book.shippingNotes || 'Pendiente de confirmar con el vendedor.'}</p>
    </details>
  </section>;
}
