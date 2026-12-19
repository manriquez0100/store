import type {Book} from '../types';

export type GalleryPhoto={preview:string; fullSize:string[]};

const mercadoPhoto=/^\/D_(?:NQ|Q)_NP_(?:2X_)?(\d+-[A-Z]{2,}\d+_\d+)-[A-Z]{1,2}(?:-[^/]*)?\.(webp|jpe?g)$/i;

function mercadoImage(url:string):{key:string;fullSize:string[]}|null{
  try{
    const parsed=new URL(url);
    if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.mlstatic.com'))return null;
    if(parsed.pathname.startsWith('/storage/')||parsed.pathname.toLowerCase().endsWith('.svg'))return {key:'',fullSize:[]};
    const match=parsed.pathname.match(mercadoPhoto);
    if(!match)return null;
    const root=`${parsed.origin}/D_NQ_NP_${match[1]}`;
    return {key:`mercadolibre:${match[1]}`,fullSize:[`${root}-OO.${match[2]}`,`${root}-F.${match[2]}`,url]};
  }catch{return null;}
}

export function galleryPhotos(book:Book,includeActualPhoto=false):GalleryPhoto[]{
  const urls=[...(includeActualPhoto&&book.actualPhotoUrl?.startsWith('https://')?[book.actualPhotoUrl]:[]),book.imageUrl,...(book.imageUrls||[])];
  const seen=new Set<string>(),result:GalleryPhoto[]=[];
  for(const url of urls){
    if(!url?.trim())continue;
    const mercado=mercadoImage(url);
    if(mercado?.key==='')continue;
    const key=mercado?.key||url;
    if(seen.has(key))continue;
    seen.add(key);
    result.push({preview:url,fullSize:[...new Set(mercado?.fullSize||[url])]});
  }
  return result;
}
