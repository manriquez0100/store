import type {Book} from '../types';
export const bookPath=(id:string)=>`/libro/${encodeURIComponent(id)}/`;
export function routeBookId(){
  try {
  if(location.hash==='#/carrito')return null;
  if(location.hash.startsWith('#/libro/'))return decodeURIComponent(location.hash.slice(8))||null;
  const match=location.pathname.match(/^\/libro\/([^/]+)\/?$/);
  return match?decodeURIComponent(match[1]):null;
  }catch{return null;}
}
export function navigateStore(path:string){history.pushState(null,'',path);dispatchEvent(new PopStateEvent('popstate'));}
export function migrateBookLink(){
  if(location.hash.startsWith('#/libro/')){const id=routeBookId();if(id)history.replaceState(null,'',bookPath(id)+location.search);}
}

export function readStaticBook():Book|null{
  try{
    const raw=JSON.parse(document.getElementById('seo-book')?.textContent||'null');
    if(!raw||raw.id!==routeBookId())return null;
    return {id:raw.id,title:raw.title,author:raw.author||'No disponible',publisher:raw.publisher||'No disponible',price:Number(raw.price)||0,description:raw.description||'',category:'Catálogo',format:raw.format||'No disponible',pages:0,isbn:'',stock:0,delivery:'Consulta la llegada actualizada',coverTone:'jungle',imageUrl:raw.imageUrl,imageUrls:raw.imageUrl?[raw.imageUrl]:[],retailRegularPrice:raw.retailRegularPrice,retailOfferPrice:raw.retailOfferPrice,retailOfferStartedAt:raw.retailOfferStartedAt,retailOfferExpiresAt:raw.retailOfferExpiresAt};
  }catch{return null;}
}
