import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';

const origin='https://los-libros-de-la-buena-memoria-edks.onrender.com';
const brand='Los libros de la buena memoria';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=value=>String(value??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
if(existsSync('../Scrapper/data/catalog.sqlite3')){
  const result=spawnSync('python',['scripts/export-seo.py'],{encoding:'utf8'});
  if(result.status!==0)throw new Error('No se pudo actualizar la copia SEO local: '+result.stderr);
  process.stdout.write(result.stdout);
}
const snapshot=JSON.parse(await readFile('seo/catalog.json','utf8'));
const config=JSON.parse(await readFile('public/firebase-config.json','utf8'));
const decode=v=>v.mapValue?Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,decode(x)])):v.arrayValue?(v.arrayValue.values??[]).map(decode):v.stringValue??v.doubleValue??(v.integerValue!==undefined?Number(v.integerValue):v.booleanValue);
const endpoint=`https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/catalog_public_index/`;
async function document(id){const r=await fetch(endpoint+encodeURIComponent(id)+'?key='+encodeURIComponent(config.apiKey),{signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error(`Public index HTTP ${r.status}`);return decode({mapValue:await r.json()});}
let entries;
try{
  const manifest=await document('manifest');
  if(!Array.isArray(manifest.buckets))throw new Error('Invalid catalog manifest');
  entries={};
  for(let start=0;start<manifest.buckets.length;start+=4){
    const buckets=await Promise.all(manifest.buckets.slice(start,start+4).map(document));
    for(const bucket of buckets)Object.assign(entries,bucket.entries);
  }
  console.log(`SEO: ${manifest.buckets.length+1} compact index reads; no full book collection query.`);
}catch(error){console.warn('SEO index unavailable; using last public snapshot:',error.message);entries=Object.fromEntries(Object.entries(snapshot).map(([id,b])=>[id,{title:b.title,price:b.price}]));}
const books=Object.entries(entries).filter(([id])=>/^[a-zA-Z0-9_-]{1,128}$/.test(id)).map(([id,index])=>({id,...snapshot[id],title:snapshot[id]?.title||index.title,price:index.price,...Object.fromEntries(['retailRegularPrice','retailOfferPrice','retailOfferStartedAt','retailOfferExpiresAt'].filter(k=>index[k]!==undefined).map(k=>[k,index[k]]))}));
const template=await readFile('dist/index.html','utf8');
const css=template.match(/<link[^>]*rel="stylesheet"[^>]*>/g)?.join('')||'';
const pathFor=id=>`/libro/${encodeURIComponent(id)}/`;
function head(title,description,path,schema,image=''){
  return `<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${origin}${path}"><meta name="robots" content="index,follow"><meta property="og:type" content="website"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${origin}${path}"><meta property="og:site_name" content="${brand}"><meta property="og:locale" content="es_MX">${/^https?:\/\//.test(image)?`<meta property="og:image" content="${escape(image)}">`:''}<script id="seo-data" type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`;
}
function page(title,description,path,body,schema,image=''){
  return template.replace(/<title>[\s\S]*?<\/title>/,head(title,description,path,schema,image)).replace('<div id="root"></div>',`<div id="root"><main class="seo-fallback">${body}</main></div>`);
}
const fallbackStyle='<style>.seo-fallback{max-width:1050px;margin:auto;padding:32px;font:17px/1.7 Georgia,serif;color:#183a27;background:#f5faef}.seo-fallback a{color:#205333}.seo-fallback img{max-width:250px;max-height:380px;object-fit:contain}.seo-fallback li{margin:10px 0}</style>';
const homeDescription='Buscamos libros raros, descatalogados y difíciles de encontrar alrededor del mundo y los llevamos a tu hogar. Paga en OXXO o por transferencia.';
const website={'@context':'https://schema.org','@graph':[{'@type':'Organization','@id':origin+'/#organization',name:brand,url:origin+'/',foundingDate:'2021'},{'@type':'WebSite','@id':origin+'/#website',name:brand,url:origin+'/',inLanguage:'es-MX',publisher:{'@id':origin+'/#organization'}}]};
let home=page(brand+' | Libros raros y descatalogados',homeDescription,'/',`<h1>${brand}</h1><p>Buscamos y llevamos a tu hogar el libro que no has encontrado.</p><p>${homeDescription}</p><h2>Nuestra historia</h2><p>Desde 2021 ayudamos a encontrar libros que llevan años sin aparecer. Exploramos librerías de distintas partes del mundo y coordinamos la entrega a domicilio. El pago se realiza por adelantado.</p><p><a href="/catalogo/">Explora nuestro catálogo de libros</a> · <a href="https://wa.me/524771376775">Contáctanos por WhatsApp</a></p>`,website);
await writeFile('dist/index.html',home.replace('</head>',fallbackStyle+'</head>'));
for(const book of books){
  const path=pathFor(book.id),description=plain(book.description)||`${book.title}. Consulta este libro y su llegada estimada en ${brand}.`;
  const schema={'@context':'https://schema.org','@type':'Book',name:book.title,url:origin+path,...(book.author&&book.author!=='No disponible'?{author:{'@type':'Person',name:book.author}}:{}),...(book.imageUrl?{image:book.imageUrl}:{})};
  const price=Number(book.price)>0?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2}).format(book.price)+' MXN':'Consulta el precio actualizado';
  const body=`<nav><a href="/">${brand}</a> · <a href="/catalogo/">Catálogo</a></nav><h1>${escape(book.title)}</h1>${book.imageUrl?`<img src="${escape(book.imageUrl)}" alt="Portada de ${escape(book.title)}">`:''}<p>${escape(book.author)}</p><p><strong>Precio de catálogo: ${escape(price)}</strong></p><p>${escape(description)}</p><p>Consulta disponibilidad, precio vigente y llegada estimada en la ficha interactiva.</p>`;
  await mkdir('dist'+path,{recursive:true});
  await writeFile('dist'+path+'index.html',page(book.title+' | '+brand,description.slice(0,170),path,body,schema,book.imageUrl).replace('</head>',fallbackStyle+'</head>').replace('</body>', '<script type="application/json" id="seo-book">'+JSON.stringify(book).replace(/</g,'\\u003c')+'</script></body>'));
}
const catalogPages=Math.ceil(books.length/100);
for(let n=1;n<=catalogPages;n++){
  const path=n===1?'/catalogo/':`/catalogo/pagina-${n}/`;
  const links=books.slice((n-1)*100,n*100).map(b=>`<li><a href="${pathFor(b.id)}">${escape(b.title)}</a></li>`).join('');
  const prev=n>1?`<a href="${n===2?'/catalogo/':`/catalogo/pagina-${n-1}/`}">Anterior</a>`:'';
  const next=n<catalogPages?`<a href="/catalogo/pagina-${n+1}/">Siguiente</a>`:'';
  const title=`Catálogo de libros — página ${n} | ${brand}`;
  const html=`<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head(title,'Explora los libros de nuestro catálogo.',path,website)}${css}${fallbackStyle}</head><body><main class="seo-fallback"><a href="/">Volver a la librería</a><h1>Catálogo de libros</h1><p>Página ${n} de ${catalogPages}</p><ul>${links}</ul><nav>${prev} ${next}</nav></main></body></html>`;
  await mkdir('dist'+path,{recursive:true});await writeFile('dist'+path+'index.html',html);
}
const urls=['/','/catalogo/','/libros-raros/',...Array.from({length:Math.max(0,catalogPages-1)},(_,i)=>`/catalogo/pagina-${i+2}/`),...books.map(b=>pathFor(b.id))];
await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(path=>`<url><loc>${escape(origin+path)}</loc></url>`).join('\n')+'\n</urlset>');
console.log(`SEO generated: ${books.length} book pages, ${catalogPages} catalog pages and sitemap.`);

await mkdir('dist/ofertas-navidenas',{recursive:true});
await writeFile('dist/ofertas-navidenas/index.html',page('Ofertas navideñas | '+brand,'Libros en promoción hasta el 20 de diciembre de 2026. Consulta precios y llegada.','/ofertas-navidenas/','<h1>Ofertas navideñas</h1><p>Promoción hasta el 20 de diciembre de 2026. Consulta las ofertas vigentes y la llegada de cada libro.</p><a href="/">Volver a la librería</a>',website));

const rareSources=new Set(['abebooks','tobeiradeoza','patricksrarebooks']);
const rareSource=book=>String(entries[book.id]?.source||book.source||'').toLowerCase().replace(/[^a-z]/g,'');
const rareBuckets=[...rareSources].map(source=>books.filter(book=>rareSource(book)===source));
const rareBooks=[];
for(let offset=0;rareBooks.length<rareBuckets.reduce((count,bucket)=>count+bucket.length,0);offset++){
  for(const bucket of rareBuckets)if(offset<bucket.length)rareBooks.push(bucket[offset]);
}
const rareBody=`<h1>Libros con historia</h1><p>Ejemplares localizados en librerías especializadas. La edición, condición y antigüedad se confirman en cada ficha. Disponibilidad y precio total con envío sujetos a cotización.</p><ul>${rareBooks.slice(0,40).map(book=>`<li><a href="${pathFor(book.id)}">${escape(book.title)}</a></li>`).join('')}</ul><a href="/">Volver a la librería</a>`;
await mkdir('dist/libros-raros',{recursive:true});
await writeFile('dist/libros-raros/index.html',page('Libros con historia | '+brand,'Explora ejemplares localizados en librerías especializadas de distintos países. Confirmamos disponibilidad y envío antes de cotizar.','/libros-raros/',rareBody,website).replace('</head>',fallbackStyle+'</head>'));

// Private capability links have a static noindex page before React hydrates.
await mkdir('dist/mi-busqueda',{recursive:true});
await writeFile('dist/mi-busqueda/index.html',page('Seguimiento privado de búsqueda | '+brand,'Consulta el avance con tu enlace privado.','/mi-busqueda/','<h1>Seguimiento privado de tu búsqueda</h1><p>Abre tu enlace completo para consultar el avance.</p>',website).replace('content="index,follow"','content="noindex,nofollow"'));
