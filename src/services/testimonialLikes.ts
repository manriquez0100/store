import {identity} from './deepSearch';

let basePromise:Promise<string>|undefined;
async function base(){
  if(import.meta.env.DEV)return '/search-api';
  basePromise??=fetch('/payments-config.json',{cache:'no-store'}).then(async response=>{
    if(!response.ok)throw Error('No se pudo cargar el servicio de comentarios.');
    const config=await response.json();
    const url=new URL(config.apiBase);
    if(url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev'))throw Error('Servicio inválido.');
    return url.origin;
  });
  return basePromise;
}

let likes:Promise<Record<string,number>>|undefined;
let expires=0;
export function readTestimonialLikes(){
  if(likes&&Date.now()<expires)return likes;
  expires=Date.now()+5*60_000;
  likes=(async()=>{
    const response=await fetch(await base()+'/testimonials/likes');
    if(!response.ok)throw Error('No se pudieron consultar los me gusta.');
    return (await response.json()).counts as Record<string,number>;
  })().catch(error=>{likes=undefined;throw error;});
  return likes;
}

export async function likeTestimonial(id:string){
  const [url,session]=await Promise.all([base(),identity()]);
  const response=await fetch(url+'/testimonials/likes/'+id,{
    method:'POST',headers:{Authorization:'Bearer '+session.idToken}
  });
  if(!response.ok)throw Error('No se pudo guardar tu me gusta. Inténtalo de nuevo.');
  likes=undefined;
}
