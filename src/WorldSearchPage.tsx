import { useEffect, useRef, useState } from 'react';
import { navigateStore } from './services/bookRoutes';
import { normalizeCatalogQuery } from './services/catalogSearchLink';
import { submitQuote } from './services/searchOutbox';
import { searchTrackingLink } from './services/worldSearch';
import { WorldSearchList } from './WorldSearchList';

export function WorldSearchPage({initialQuery}:{initialQuery:string}) {
  const [query,setQuery] = useState(initialQuery);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const running = useRef(false);
  const live = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    live.current = true;
    heading.current?.focus();
    return () => { live.current = false; };
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = normalizeCatalogQuery(query);
    if (!title || running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const access = await submitQuote(title);
      if (!live.current) return;
      const url = new URL(searchTrackingLink(access));
      navigateStore(url.pathname + url.hash);
      window.scrollTo({top:0,behavior:'instant'});
    } catch (cause) {
      if (live.current) setError(cause instanceof Error ? cause.message : 'No pudimos iniciar la búsqueda.');
    } finally {
      running.current = false;
      if (live.current) setBusy(false);
    }
  }
  return <><section className="world-status world-search-entry" aria-labelledby="world-entry-title">
    <p className="eyebrow">Más allá del catálogo</p>
    <h1 id="world-entry-title" ref={heading} tabIndex={-1}>Búsqueda en todo el mundo</h1>
    <p>Buscamos en librerías de México y otros países. Es gratis y sin compromiso. Puede tardar algunas horas; al registrar tu solicitud verás un enlace privado para seguirla.</p>
    <form className="world-entry-form" onSubmit={submit}>
      <label htmlFor="world-entry-query">¿Qué libro buscas?</label>
      <input id="world-entry-query" value={query} onChange={event=>setQuery(event.target.value)} maxLength={200} placeholder="Título, autor o ISBN" required disabled={busy}/>
      <button type="submit" disabled={busy || !query.trim()}>{busy ? 'Registrando búsqueda…' : 'Buscar en librerías del mundo'}</button>
    </form>
    {busy && <p role="status">Guardando tu solicitud.</p>}
    {error && <p role="alert">{error}</p>}
    <a href="/#catalogo">Ver el catálogo de la librería</a>
  </section><WorldSearchList/></>;
}
