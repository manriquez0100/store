import { useEffect, useRef, useState } from 'react';
import { contactLink } from './services/paymentInstructions';
import { getStorefrontStats } from './services/storefrontStats';
import { RollingCount } from './RollingCount';
import { ThemeToggle } from './ThemeToggle';
import { WhatsAppIcon } from './WhatsAppIcon';

function BookMark() {
  return <svg width="56" height="52" viewBox="0 0 56 52" aria-hidden="true" fill="currentColor">
    <path d="M28 1c1.2 8 2.7 10 10 11-7.3 1.2-8.8 3.2-10 11-1.2-7.8-2.7-9.8-10-11 7.3-1 8.8-3 10-11ZM42 4l1.4 4.2L47 9.5l-3.6 1.3L42 15l-1.4-4.2L37 9.5l3.6-1.3ZM13 8l1.1 3.6L18 13l-3.9 1.3L13 18l-1.1-3.7L8 13l3.9-1.4Z"/>
    <path d="M26.8 45C22 38 15 34 6 33V17c11 2.5 17 8 20.8 14ZM29.2 45C34 38 41 34 50 33V17C39 19.5 33 25 29.2 31Z"/>
    <path d="M2 23v14c10 .1 19 4.3 26 11 7-6.7 16-10.9 26-11V23M2 42q14 0 26 7 12-7 26-7" stroke="currentColor" strokeWidth="2.3" fill="none" strokeLinecap="round"/>
  </svg>;
}

const paths = {
  search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
  bag: 'M4.5 7.5h15L21 21H3L4.5 7.5ZM8.5 10V6a3.5 3.5 0 0 1 7 0v4',
  shield: 'm12 2 8 3v6q0 7-8 11-8-4-8-11V5ZM8.5 11.5l2.5 2.6 4.7-5',
  parcel: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  chat: 'M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5ZM8 10h8m-8 4h5',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'm6 9 6 6 6-6',
};

function Icon({ name }: {name: keyof typeof paths}) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

function SearchStats() {
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getStorefrontStats>>>();
  useEffect(() => {
    let live = true;
    async function update() {
      if (document.hidden) return;
      const next = await getStorefrontStats().catch(() => undefined);
      if (!live || !next) return;
      setStats(previous => ({
        titlesFound: next.titlesFound ?? previous?.titlesFound ?? null,
        booksReviewed: next.booksReviewed ?? previous?.booksReviewed ?? null,
        sellersConsulted: next.sellersConsulted ?? previous?.sellersConsulted ?? null,
        availableTitles: next.availableTitles ?? previous?.availableTitles ?? null,
        booksShipped: next.booksShipped ?? previous?.booksShipped ?? null,
      }));
    }
    void update();
    const timer = setInterval(update, 15 * 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return <div className="journey-counts" aria-live="polite">
    {stats?.booksShipped != null && <span><RollingCount value={stats.booksShipped}/> libros enviados</span>}
    {stats?.availableTitles != null && <span><RollingCount value={stats.availableTitles}/> títulos disponibles</span>}
    {stats?.sellersConsulted != null && <span><RollingCount value={stats.sellersConsulted}/> vendedores consultados</span>}
  </div>;
}

const helpLink = contactLink('Hola, quisiera ayuda para encontrar un libro.');

function StoreServices({onTracking}: {onTracking: () => void}) {
  const [expanded, setExpanded] = useState(false);
  return <section className="reader-services" aria-label="Cómo comprar y recibir tu libro">
    <div className="reader-benefits">
      <button type="button" aria-expanded={expanded} aria-controls="payment-guide" onClick={()=>setExpanded(!expanded)}>
        <Icon name="shield"/><span><b>Pagos seguros</b>OXXO, transferencia o Mercado Pago</span><Icon name="down"/>
      </button>
      <button type="button" data-analytics="order_tracking_open" onClick={onTracking}>
        <Icon name="parcel"/><span><b>Envíos a todo México</b>Consulta el avance de tu pedido</span><Icon name="arrow"/>
      </button>
      <a href={helpLink} target="_blank" rel="noreferrer">
        <Icon name="chat"/><span><b>Atención personal</b>Habla con nosotros por WhatsApp</span><Icon name="arrow"/>
      </a>
    </div>
    <div id="payment-guide" hidden={!expanded}>
      <p><b>Depósito en OXXO o transferencia.</b> Elige «OXXO o transferencia» para generar tu ticket. Usa solo la cuenta que aparece ahí y envíanos el comprobante por WhatsApp. No necesitas ingresar los datos de tu tarjeta en la tienda.</p>
      <p><b>Mercado Pago.</b> Revisa el total y la dirección de entrega antes de continuar. El pago se completa en Mercado Pago. Nunca te pediremos contraseñas ni códigos de verificación por WhatsApp.</p>
    </div>
  </section>;
}

type HeaderProps = {
  home: boolean; worldSearch?: boolean; query: string; onChange: (value: string) => void; onSearch: () => void;
  onHome: () => void; onWorldSearch: () => void; onBack?: () => void; cartCount: number; onCart: () => void; onTracking: () => void;
};

export function StoreHeader({home,worldSearch,query,onChange,onSearch,onHome,onWorldSearch,onBack,cartCount,onCart,onTracking}: HeaderProps) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <header className={`reader-header ${home ? 'reader-home' : worldSearch ? 'reader-compact reader-world' : 'reader-compact'}`}>
      <div className="reader-bar">
        <button className="reader-brand" type="button" onClick={onHome} aria-label="Los libros de la buena memoria, ir al inicio">
          <BookMark/><span>Los libros de<br/>la buena memoria</span>
        </button>
        <nav className="reader-links" aria-label="Explorar la librería">
          <a href="/#catalogo">Catálogo</a><a href="/#busqueda-mundial" onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();onWorldSearch();}} aria-current={worldSearch ? 'page' : undefined}>Búsqueda en todo el mundo</a><a href="/libros-raros/">Libros con historia</a><a href="/#ofertas">Ofertas</a><a href="/#favoritos">Guardados ♡</a><a href="/#nuestra-historia">Nuestra historia</a>
        </nav>
        <nav className="reader-actions" aria-label="Atención y compras">
          <a href={helpLink} target="_blank" rel="noreferrer" aria-label="Hablemos por WhatsApp"><WhatsAppIcon/><span>WhatsApp</span></a>
          <ThemeToggle/>
          <button type="button" data-analytics="cart_view" onClick={onCart} aria-label={`Ver carrito: ${cartCount} libros`}>
            <Icon name="bag"/><span>Carrito</span><b key={cartCount}>{cartCount}</b>
          </button>
        </nav>
      </div>
      {!worldSearch && <div className="reader-cover">
        <div className="reader-layout">
          {home && <>
            <div className="reader-heading">
              <p className="reader-imprint">León, Guanajuato <span>✦</span> Desde 2021</p>
              <h1 id="reader-question">El libro que buscas <em>puede estar más cerca de lo que imaginas.</em></h1>
              <p className="reader-promise">Somos especialistas en localizar libros difíciles de conseguir. Buscamos en todo el mundo y entregamos en tu domicilio.</p>
            </div>
            <img className="reader-atlas" src="/images/atlas-de-libros.webp" alt="" width="1536" height="1024" fetchPriority="high"/>
          </>}
          {!home && onBack && <button type="button" className="reader-back" onClick={onBack}>← Volver a la librería</button>}
          <form className="reader-search" role="search" onSubmit={event => {
            event.preventDefault();
            if (query.trim()) onSearch(); else input.current?.focus();
          }}>
            <div className="reader-field">
              <Icon name="search"/>
              <input id="book-search" ref={input} value={query} onChange={event => onChange(event.target.value)}
                aria-label="¿Qué libro llevas años buscando?" placeholder="Escribe el título, el autor o lo que recuerdes"
                maxLength={200} autoComplete="off" enterKeyHint="search" required/>
              {query && <button type="button" aria-label="Borrar búsqueda" onClick={()=>{onChange('');input.current?.focus();}}><Icon name="close"/></button>}
            </div>
            <button type="submit" data-analytics="catalog_search">Buscar mi libro <Icon name="arrow"/></button>
          </form>
          {home && <p className="reader-search-help">La búsqueda es gratis y sin compromiso. Si no está en el catálogo, lo buscamos en otras librerías y te damos un enlace para seguir el avance.</p>}
          {home && <SearchStats/>}
        </div>
      </div>}
    </header>
    {home && <StoreServices onTracking={onTracking}/>}
  </>;
}
