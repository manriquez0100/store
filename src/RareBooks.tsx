import {useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import type {Book} from './types';
import {getCatalogPage} from './services/catalogRepository';
import type {CatalogOrder} from './services/catalogRepository';
import './rareBooks.css';

export function RareBooks({renderBook}:{renderBook:(book:Book)=>ReactNode}){
  const [page,setPage]=useState(1),[order,setOrder]=useState<CatalogOrder>('relevance');
  const [books,setBooks]=useState<Book[]>([]),[total,setTotal]=useState(0);
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;setBusy(true);setError('');
    getCatalogPage(page,'',0,Boolean(retry),order,'rare').then(result=>{
      if(live){setBooks(result.books);setTotal(result.total);if(result.page!==page)setPage(result.page);}
    }).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'No se pudo abrir el estante.');})
      .finally(()=>{if(live)setBusy(false);});
    return()=>{live=false;};
  },[page,order,retry]);
  const pages=Math.ceil(total/20);
  const change=(next:number)=>{setPage(next);document.getElementById('rare-list')?.scrollIntoView({behavior:'smooth'});};
  return <div className="rare-page">
    <section className="rare-hero" aria-labelledby="rare-title">
      <div className="rare-hero-copy"><p className="rare-overline">El estante de los hallazgos</p><h1 id="rare-title">Libros con <em>historia</em></h1>
        <p>Una colección para quienes buscan libros raros, antiguos o descatalogados. Explora los ejemplares que hemos localizado en librerías especializadas de distintas partes del mundo.</p>
        <a href="#rare-list">Explorar los ejemplares <span aria-hidden="true">↓</span></a></div>
      <div className="rare-hero-art" aria-hidden="true"><span/><span/><span/><span/><span/><span/></div>
    </section>
    <section className="rare-collection" id="rare-list" aria-labelledby="rare-list-title">
      <div className="rare-collection-head"><div><p className="rare-overline">Un catálogo para curiosear sin prisa</p><h2 id="rare-list-title">El archivo de los hallazgos</h2><p>{total?`${total.toLocaleString('es-MX')} ejemplares localizados`:'Ejemplares de librerías especializadas'}. La edición, condición y antigüedad se indican solo cuando la ficha las confirma. Verificamos disponibilidad y precio total con envío antes de cobrar.</p></div>
        <div className="rare-sort" role="group" aria-label="Ordenar libros con historia">{([['relevance','Selección'],['price-asc','Menor referencia'],['price-desc','Mayor referencia']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={order===value} onClick={()=>{setPage(1);setOrder(value);}}>{label}</button>)}</div></div>
      {busy&&<p role="status">Abriendo el archivo…</p>}
      {error&&<div role="alert"><p>{error}</p><button onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
      {!busy&&!error&&!books.length&&<p>Pronto habrá ejemplares para explorar aquí. También puedes pedirnos que busquemos un título específico.</p>}
      {!busy&&!error&&<div className="book-grid">{books.map(renderBook)}</div>}
      {pages>1&&<nav className="rare-pagination" aria-label="Páginas de libros con historia"><button disabled={busy||page===1} onClick={()=>change(page-1)}>← Anterior</button><span>Página {page} de {pages}</span><button disabled={busy||page>=pages} onClick={()=>change(page+1)}>Siguiente →</button></nav>}
    </section>
  </div>;
}

export function RareBooksInvitation(){return <section className="rare-invitation" aria-labelledby="rare-invitation-title"><div><p className="rare-overline">Un estante aparte</p><h2 id="rare-invitation-title">Los libros que siguen esperando a su lector.</h2><p>Descubre ejemplares localizados en librerías especializadas. Antes de cotizarlos, confirmamos que sigan disponibles y cuánto costará traerlos hasta México.</p><a href="/libros-raros/">Entrar al estante de libros con historia →</a></div><span aria-hidden="true">✦</span></section>}
