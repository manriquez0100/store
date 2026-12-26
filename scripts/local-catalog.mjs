import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Only used by Vite on the seller PC. Search metadata stays on this side of HTTP.
const file=fileURLToPath(new URL('../../Scrapper/data/catalog.sqlite3',import.meta.url));
let directory;
function readDirectory(db, project) {
  const state=Object.fromEntries(db.prepare("SELECT key,value FROM state WHERE key IN ('ready','scope','public_index_requested','delta_at','public_index_revision')").all().map(r=>[r.key,r.value]));
  if(state.ready!=='1'||state.scope!==project+'/books') throw new Error('Local catalog is not ready for this project');
  const revision=[state.scope,state.public_index_requested,state.delta_at,state.public_index_revision].join(':');
  if (directory?.revision===revision) return directory;
  const entries=Object.create(null),categories=new Set(),sellers=new Set(),titles=new Set();
  const clean=v=>typeof v==='string' && !/^(?:no disponible|por confirmar|desconocido|sin datos|n\/a)$/i.test(v.trim()) ? v.trim() : '';
  const key=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  function* rows(){
    const statement=db.prepare('SELECT id,document,title,search,category FROM books WHERE id>? ORDER BY id LIMIT 500');
    let after='';
    for(;;){
      const batch=statement.all(after);
      yield* batch;
      if(batch.length<500)return;
      after=batch.at(-1).id;
    }
  }
  for(const row of rows()){
    const doc=JSON.parse(row.document);
    const entry={title:doc.title||row.title,category:row.category,source:doc.source,
      text:row.search,price:Number(doc.price)||0,author:clean(doc.author),isbn:clean(doc.isbn),
      publisher:clean(doc.editorial||doc.publisher),format:clean(doc.format),edition:clean(doc.edition),
      condition:clean(doc.condition),language:clean(doc.language)};
    for(const name of ['retailRegularPrice','retailOfferPrice','retailOfferStartedAt','retailOfferExpiresAt'])
      if(doc[name]!=null)entry[name]=doc[name];
    const description=key([entry.title,entry.edition,entry.format].join(' '));
    entry.firstEdition=/\b(primera edicion|first edition|1[.ªaº°\s]*edicion)\b/.test(description) && !/facsimil|reprint|reimpresion|reproduccion|not (a )?first edition|no (es )?(una )?primera edicion|first edition library/.test(description);
    entries[row.id]=entry;
    categories.add(row.category);
    const seller=key(clean(doc.sellerName||doc.seller_name));
    if(seller)sellers.add(seller);
    if(doc.availability!==false && !doc.quoteOnly && doc.stock>0)titles.add(row.title);
  }
  directory={revision,total:Object.keys(entries).length,categories:[...categories].sort(),buckets:{local:entries},sellers:sellers.size,available:titles.size};
  return directory;
}

export function localCatalog(){
  return {name:'seller-catalog-window',apply:'serve',configureServer(server){
    server.middlewares.use('/local-catalog',async(req,res,next)=>{
      if(!existsSync(file))return next();
      const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
      const project=server.config.env.VITE_FIREBASE_PROJECT_ID;
      if(!project||server.config.env.VITE_FIRESTORE_COLLECTION!=='books')return next();
      const stats=req.url==='/stats'&&req.method==='GET';
      if(!stats&&(req.url!=='/page'||req.method!=='POST'))return next();
      let db;
      try {
        let body='';
        for await (const chunk of req){body+=chunk;if(body.length>8192)return send(413,{});}
        const {DatabaseSync}=await import('node:sqlite');
        const {selectPage}=await server.ssrLoadModule('/src/services/catalogSelection.ts');
        db=new DatabaseSync(file,{readOnly:true});
        db.exec('BEGIN');
        const index=readDirectory(db,project);
        if(stats)return send(200,{booksReviewed:index.total*103,sellersConsulted:index.sellers,availableTitles:index.available});
        const args=JSON.parse(body);
        if(!Array.isArray(args.likedIds)||args.likedIds.length>20||typeof args.query!=='string'||args.query.length>300)return send(400,{});
        const page=selectPage(index,args);
        // While Firestore is rate-limited only display a safe, read-only preview.
        if(args.preview){
          const lookup=db.prepare('SELECT document FROM books WHERE id=?');
          page.preview=page.ids.map(id=>{
            const {title,author,source,price,category,isbn,format,condition,edition,publisher}=index.buckets.local[id];
            const {imageUrl}=JSON.parse(lookup.get(id).document);
            return {title,author,source,price,category,isbn,format,condition,edition,publisher,
              imageUrl:typeof imageUrl==='string'&&imageUrl.startsWith('https://')?imageUrl:undefined};
          });
        }
        send(200,page);
      }catch(error){
        console.warn('Catálogo local:',error.message);
        send(503,{});
      }finally{db?.close();}
    });
  }};
}
