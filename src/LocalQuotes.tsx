import {useEffect,useState} from 'react';
import {discardLocal,localLink,localQuotes,watchLocalQuotes} from './services/searchOutbox';

export function LocalQuotes(){
  const [items,setItems]=useState(localQuotes);
  useEffect(()=>watchLocalQuotes(setItems),[]);
  if(!items.length)return null;
  return <section className="world-search-list" aria-label="Consultas guardadas en este dispositivo">
    <h2>Consultas guardadas en este dispositivo</h2>
    {items.some(item=>!item.ready&&!item.error)&&<p>Estamos esperando conexión con la librería. Si cierras la tienda, vuelve a abrirla en este navegador para continuar. Conserva los datos del sitio hasta recibir tu enlace.</p>}
    <ol className="world-search-list-rows">{items.map(item=>{
      const link=localLink(item);
      return <li key={item.id}><strong>{item.query}</strong>
        <div className="world-search-list-actions">{link?<a href={link}>{item.ready==='world'?'Ver mi búsqueda':'Ver libros encontrados'} ↗</a>:
          <span>{item.error||(item.intent==='catalog'?'Pendiente de consultar el catálogo':'Registro por confirmar')}</span>}
          <button type="button" onClick={()=>discardLocal(item)}>{item.ready?'Ocultar':'Quitar reintento local'}</button>
        </div></li>;
    })}</ol>
  </section>;
}
