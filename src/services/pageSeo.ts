import type {Book} from '../types';
import {bookPath} from './bookRoutes';
const origin='https://los-libros-de-la-buena-memoria-edks.onrender.com';
const brand='Los libros de la buena memoria';
export function updatePageSeo(book:Book|null|undefined,cart:boolean){
  const privateSearch=location.pathname==='/mi-busqueda/';
  const christmas=!book&&!cart&&location.pathname==='/ofertas-navidenas/';
  const params=new URLSearchParams(location.search),author=!book&&!cart?params.get('autor'):null,publisher=!book&&!cart?params.get('editorial'):null;
  const title=christmas?`Ofertas navideñas | ${brand}`:book?`${book.title} | ${brand}`:cart?`Tu carrito | ${brand}`:author?`Libros de ${author} | ${brand}`:publisher?`Editorial ${publisher} | ${brand}`:`${brand} | Libros raros y descatalogados`;
  const description=book?(book.description||`Consulta ${book.title} en ${brand}.`).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,170):'Buscamos libros raros, descatalogados y difíciles de encontrar alrededor del mundo y los llevamos a tu hogar. Paga en OXXO o por transferencia.';
  document.title=title;
  function meta(key:string,value:string,property=false){let node=document.head.querySelector<HTMLMetaElement>(`meta[${property?'property':'name'}="${key}"]`);if(!node){node=document.createElement('meta');node.setAttribute(property?'property':'name',key);document.head.append(node);}node.content=value;}
  const url=origin+(book?bookPath(book.id):christmas?'/ofertas-navidenas/':author?`/?autor=${encodeURIComponent(author)}`:publisher?`/?editorial=${encodeURIComponent(publisher)}`:'/');
  meta('description',description);meta('robots',privateSearch?'noindex,nofollow':cart?'noindex,follow':'index,follow');
  meta('og:title',title,true);meta('og:description',description,true);meta('og:url',url,true);
  if(book?.imageUrl)meta('og:image',book.imageUrl,true);else document.head.querySelector('meta[property="og:image"]')?.remove();
  let canonical=document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.append(canonical);}canonical.href=url;
  let schema=document.getElementById('seo-data');if(!schema){schema=document.createElement('script');schema.id='seo-data';schema.setAttribute('type','application/ld+json');document.head.append(schema);}
  schema.textContent=JSON.stringify(book?{'@context':'https://schema.org','@type':'Book',name:book.title,url,...(book.author?{author:{'@type':'Person',name:book.author}}:{}),...(book.imageUrl?{image:book.imageUrl}:{})}:{'@context':'https://schema.org','@type':'WebSite',name:brand,url:origin+'/',inLanguage:'es-MX'});
}
