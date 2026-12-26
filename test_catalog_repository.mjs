import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const promotions={};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./src/services/promotionPrice.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:promotions});
const searchHelpers = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./src/services/catalogSearch.ts', import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, {exports:searchHelpers});
const source = readFileSync(new URL('./src/services/catalogRepository.ts', import.meta.url), 'utf8')
  .replaceAll('import.meta.env', JSON.stringify({ VITE_FIREBASE_PROJECT_ID: 'test', VITE_CATALOG_SOURCE: 'firebase' }));
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const field = value => typeof value === 'boolean' ? { booleanValue: value } : typeof value === 'string' ? { stringValue: value }
  : typeof value === 'number' ? { integerValue: String(value) }
    : Array.isArray(value) ? { arrayValue: { values: value.map(field) } }
      : { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, value]) => [key, field(value)])) } };
const document = value => ({ fields: field(value).mapValue.fields });
const ids = Array.from({ length: 45 }, (_, index) => index.toString(16).padStart(24, '0'));
const buckets = { a: {}, b: {} };
let clock = Date.now();
class ClockDate extends Date { static now() { return clock; } }
const manifest = { schemaVersion: 1, total: 45, categories: ['Libros'], buckets: ['a', 'b'], revision: 'v1' };
const prices = new Map(ids.map((id, index) => [id, index < 43 ? (45 - index) * 10 : 0]));
ids.forEach((id, index) => { buckets[index < 23 ? 'a' : 'b'][id] = { title: `libro ${index}`, text: `libro ${index} educacion mexico`, category: 'Libros', price: prices.get(id) }; });
let calls = [];
let detailData = { title: 'Detalle', price: 200, stock: 1 };
let stored = null;
const storage = { getItem: () => stored, setItem: (key, value) => { stored = value; } };
async function fetch(url, options) {
  assert.ok(url.startsWith('https://firestore.googleapis.com/'), 'the static shop must never contact localhost');
  assert.equal(options.cache, 'no-store', 'search requests must not use the HTTP cache');
  calls.push({ url, options });
  let value;
  if (url.endsWith('/manifest')) value = document(manifest);
  else if (Object.hasOwn(buckets, url.split('/').at(-1))) value = document({ entries: buckets[url.split('/').at(-1)] });
  else if (url.endsWith(':runQuery')) {
    const query = JSON.parse(options.body).structuredQuery;
    assert.ok(!('offset' in query));
    const selected = query.where.fieldFilter.value.arrayValue.values.map(value => value.referenceValue.split('/').at(-1));
    assert.ok(selected.length <= 20);
    // Firestore IN queries need not return documents in the requested order.
    value = selected.slice().reverse().map(id => ({ document: { name: `books/${id}`, ...document({ title: id === 'new-book' ? 'El pájaro espino' : `Libro ${ids.indexOf(id)}`, price: prices.get(id) ?? 200 }) } }));
  } else value = { name: `books/${url.split('/').at(-1)}`, ...document(detailData) };
  return { ok: true, json: async () => value };
}
function repository(fetchImpl = fetch, browser = false, sessionStorage = undefined) {
  const exports = {};
  vm.runInNewContext(compiled, { exports, sessionStorage, Date: ClockDate, URL, window:browser?{}:undefined, URLSearchParams, AbortSignal, fetch: fetchImpl, localStorage: storage,
    require: name => name.includes('catalogSelection') ? selection : name.includes('promotionPrice') ? promotions : name.includes('mockBooks') ? { mockBooks: [] } : name.includes('bookSource') ? sourceHelpers : searchHelpers });
  return exports;
}
const sourceHelpers = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./src/services/bookSource.ts', import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, {exports:sourceHelpers,URL});
const selection = {};
vm.runInNewContext(ts.transpileModule(readFileSync('./src/services/catalogSelection.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
 {exports:selection, require:name=>name.includes('promotionPrice')?promotions:name.includes('bookSource')?sourceHelpers:searchHelpers});
const repo = repository();
const [first, same] = await Promise.all([repo.getCatalogPage(1), repo.getCatalogPage(1)]);
assert.equal(first.books.length, 20);
assert.equal(same.books[0].id, first.books[0].id);
assert.equal(calls.length, 4, 'one manifest, two buckets, one page query, including concurrent callers');
const second = await repo.getCatalogPage(2);
const third = await repo.getCatalogPage(3);
assert.equal(second.books.length, 20);
assert.equal(third.books.length, 5);
assert.equal(new Set([...first.books, ...second.books, ...third.books].map(book => book.id)).size, 45);
await repo.getCatalogPage(1);
assert.equal(calls.length, 6, 'revisiting a cached page performs no reads');
const filtered = await repo.getCatalogPage(1, 'educación mexico 44');
assert.equal(filtered.total, 1);
assert.equal(filtered.books[0].title, 'Libro 44');
const beforeRepeatedSearch = calls.length;
await repo.getCatalogPage(1, 'educación mexico 44');
assert.equal(calls.length - beforeRepeatedSearch, 4, 'every repeated search reads manifest, both buckets and matching book from Firebase');
const beforeRefresh = calls.length;
await repo.getCatalogPage(1, '', 0, true);
assert.equal(calls.length - beforeRefresh, 2, 'refresh reads manifest and current page; unchanged buckets are reused');
const beforeRestart = calls.length;
await repository().getCatalogPage(2);
assert.equal(calls.length - beforeRestart, 1, 'persistent directory survives a browser reload');
assert.equal(calls.at(-1).url.endsWith(':runQuery'), true);
const miss = await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(miss.total, 0);
const beforeInsertion = calls.length;
await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(calls.length - beforeInsertion, 3, 'empty searches also check manifest and buckets in Firebase every time');
buckets.a2 = { ...buckets.a, 'new-book': { title: 'el pajaro espino', text: 'el pajaro espino colleen mccullough', category: 'Libros' } };
manifest.buckets = ['a2', 'b'];
manifest.total = 46;
manifest.revision = 'v2';
const beforeNewBookSearch = calls.length;
const inserted = await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(inserted.total, 1, 'a newly indexed book replaces a cached empty result');
assert.equal(inserted.books[0].title, 'El pájaro espino');
assert.equal(calls.length - beforeNewBookSearch, 4, 'a new insertion is found immediately without waiting for cache expiry');

for (const order of ['price-asc', 'price-desc']) {
  const beforeSort = calls.length;
  const pages = [];
  for (const page of [1, 2, 3]) pages.push(await repo.getCatalogPage(page, 'educación mexico', 0, false, order));
  const sorted = pages.flatMap(page => page.books);
  assert.equal(sorted.length, 45);
  assert.equal(new Set(sorted.map(book => book.id)).size, 45, 'price pagination must not repeat or skip titles');
  const expected = ids.slice(0, 43).sort((a, b) => order === 'price-asc' ? prices.get(a) - prices.get(b) : prices.get(b) - prices.get(a));
  assert.deepEqual(Array.from(sorted, book => book.id), [...expected, ...ids.slice(43)], 'sort globally before selecting a page, with unquoted books last');
  assert.equal(calls.length - beforeSort, 12, 'each sorted page reads only manifest, two index buckets and up to twenty book documents');
}
const defaultOrder = await repo.getCatalogPage(1);
const ascending = await repo.getCatalogPage(1, '', 0, false, 'price-asc');
const descending = await repo.getCatalogPage(1, '', 0, false, 'price-desc');
assert.notEqual(defaultOrder.books[0].id, ascending.books[0].id, 'page cache is isolated by sort order');
assert.notEqual(ascending.books[0].id, descending.books[0].id);
// A fresh Firebase index price change moves a title between pages immediately.
buckets.a2[ids[0]].price = 1;
prices.set(ids[0], 1);
const repriced = await repo.getCatalogPage(1, 'educación mexico', 0, false, 'price-asc');
assert.equal(repriced.books[0].id, ids[0]);
assert.equal(repriced.books[0].price, 1);
console.log('Catalog REST checks passed: live search, global price ordering, twenty-document pages and isolated caches.');

// Shelf membership comes from public index metadata, never from a source name
// guessed to imply a first edition. The full catalog/search remain accessible.
for (const id of ids) {
  const entry = buckets.a2[id] ?? buckets.b[id];
  entry.source = ids.indexOf(id) < 23 ? 'abebooks' : 'amazon';
  entry.firstEdition = [ids[2], ids[25]].includes(id);
}
buckets.b[ids[24]].source = 'tobeiradeoza';
const specialists = await repo.getCatalogPage(1, 'libro', 0, false, 'relevance', 'specialist');
assert.equal(specialists.total, 25);
assert.equal(specialists.books.length, 20);
assert.deepEqual(Array.from(specialists.books.slice(0, 2), book => book.id), [ids[2], ids[25]], 'explicit first editions lead the specialist shelf');
const specialistNext = await repo.getCatalogPage(2, 'libro', 0, false, 'relevance', 'specialist');
assert.equal(specialistNext.books.length, 5);
assert.ok(specialistNext.books.some(book => book.id === ids[24]), 'include Tobeira offers');
assert.equal(new Set([...specialists.books, ...specialistNext.books].map(book => book.id)).size, 25);
const editions = await repo.getCatalogPage(1, 'libro', 0, false, 'relevance', 'first-editions');
assert.equal(editions.total, 2);
assert.deepEqual(Array.from(editions.books, book => book.id), [ids[2], ids[25]], 'source alone must never classify a first edition');
const all = await repo.getCatalogPage(1, 'libro');
assert.equal(all.total, 45, 'ordinary search keeps the full catalog');
const missingEdition = await repo.getCatalogPage(1, 'libro 44', 0, false, 'relevance', 'first-editions');
assert.equal(missingEdition.total, 0);
assert.equal(missingEdition.books.length, 0);
console.log('Specialist shelves passed: source filtering, explicit edition evidence, pagination and empty states.');
buckets.b[ids[26]].source = 'patricksrarebooks';
const rareFirst = await repo.getCatalogPage(1, 'libro', 0, false, 'relevance', 'rare');
const rareSecond = await repo.getCatalogPage(2, 'libro', 0, false, 'relevance', 'rare');
const rareIds = [...rareFirst.books, ...rareSecond.books].map(book => book.id);
assert.equal(rareFirst.total, 25);
assert.deepEqual(rareIds.slice(0, 3), [ids[2], ids[24], ids[26]], 'the first page represents all three specialist sources');
assert.equal(new Set(rareIds).size, 25);
assert.ok(rareIds.every(id => ['abebooks', 'tobeiradeoza', 'patricksrarebooks'].includes((buckets.a2[id] ?? buckets.b[id]).source)));
console.log('Rare books shelf passed: only three sources, mixed first page and stable pagination.');
const oldDetail = await repo.getCatalogBook('checkout-test');
assert.equal(oldDetail.price, 200);
detailData = { title: 'Detalle', price: 450.25, stock: 0 };
assert.equal((await repo.getCatalogBook('checkout-test')).price, 200, 'ordinary details may use their short cache');
const checkoutDetail = await repo.getCatalogBook('checkout-test', true);
assert.equal(checkoutDetail.price, 450.25, 'checkout explicitly bypasses the book cache');
assert.equal(checkoutDetail.stock, 0, 'zero stock must never become one available copy');
detailData = { title: 'Detalle', price: 200, stock: 1 };
const recommendationsRepo = repository();
const beforeRecommendations = calls.length;
const recommendations = await recommendationsRepo.getCatalogRecommendations(ids[0]);
assert.equal(recommendations.length, 4);
assert.ok(recommendations.every(book => book.id !== ids[0]));
assert.equal(calls.length - beforeRecommendations, 4, 'recommendations read only four documents using the existing index');
console.log('Checkout freshness, sold-out stock and four-document recommendations passed.');

// Normal searches and completed deep searches share this same catalog query.
const prioritySources=['buscalibre','amazon','mercadolibre','abebooks','gandhi','tobeiradeoza','libreroenandanzas','valhalla','other'];
ids.forEach((id,index)=>{(buckets.a2[id]??buckets.b[id]).source=prioritySources[(index*5)%prioritySources.length];});
const priorityBefore=calls.length;
const priorityPages=[];
for(const page of [1,2,3])priorityPages.push(await repo.getCatalogPage(page,'educación mexico'));
const priorityIds=priorityPages.flatMap(page=>Array.from(page.books,book=>book.id));
const rank=id=>sourceHelpers.bookSourcePriority((buckets.a2[id]??buckets.b[id]).source);
assert.equal(priorityIds.length,45);
assert.equal(new Set(priorityIds).size,45);
assert.ok(priorityIds.every((id,index)=>!index||rank(priorityIds[index-1])<=rank(id)),'store priority must apply globally before pagination');
assert.equal(calls.length-priorityBefore,12,'store ordering adds no Firebase reads');
const pricesAfterPriority=await repo.getCatalogPage(1,'educación mexico',0,false,'price-asc');
assert.equal(pricesAfterPriority.books[0].id,ids[0],'explicit price sort overrides store priority');
assert.equal(sourceHelpers.bookSourcePriority('https://www.buscalibre.com.mx/book'),0);
assert.equal(sourceHelpers.bookSourcePriority('Mercado Libre'),2);
assert.equal(sourceHelpers.bookSourcePriority('Tobeira de Oza'),5);
assert.equal(sourceHelpers.bookSource('https://libreriavalhalla.com/product/libro/').id,'valhalla');
assert.equal(sourceHelpers.bookSourcePriority('valhalla'),7);
assert.equal(sourceHelpers.bookSourcePriority('porrua'),8);
console.log('Search store priority passed: both search flows, all pages, source aliases, price overrides and no extra reads.');

const rankMatch = searchHelpers.catalogMatcher('PÁJARO ESPINO');
assert.ok(rankMatch({title:'Pájaro espino'}) > rankMatch({title:'El pájaro espino, memorias'}));
assert.ok(rankMatch({title:'El pájaro espino'}) > rankMatch({title:'El pájaro espino o los tres pies del gato'}));
assert.ok(rankMatch({title:'El pájaro espino'}) > rankMatch({title:'Pájaro espino, el PDL NE'}));
assert.ok(searchHelpers.catalogMatcher('pajro espino')({title:'El pájaro espino'})>0,'one typo still finds a title');
assert.ok(searchHelpers.catalogMatcher('pajro espino')({title:'El pájaro espino'})>searchHelpers.catalogMatcher('pajro espino')({title:'El pájaro espino o los tres pies del gato'}));
assert.equal(searchHelpers.catalogMatcher('pajaroo espino')({title:'El pájaro espino'})>0,true);
assert.ok(rankMatch({title:'El pájaro espino, memorias'}) > rankMatch({title:'Historia de Australia',text:'pajaro espino'}));
assert.equal(searchHelpers.catalogMatcher('libro 4')({title:'Libro 44'}),0);
assert.equal(searchHelpers.catalogMatcher('cuéll')({title:'Matemáticas',text:'Juan Antonio Cuéllar'})>0,true);
assert.equal(searchHelpers.catalogMatcher('arte')({title:'Mártes'}),0);
assert.equal(searchHelpers.catalogMatcher('O’Kearney')({title:'Poker Satellite Strategy',text:"Dara O'Kearney"})>0,true);
assert.equal(searchHelpers.catalogMatcher('978-1-4028-9462-6')({title:'Otra obra',isbn:'9781402894626'}),590);

const examples = [
  {title:'el pajaro espino',text:'el pajaro espino colleen mccullough',source:'abebooks'},
  {title:'el pajaro espino edicion ilustrada',text:'el pajaro espino edicion ilustrada',source:'amazon'},
  {title:'relatos de australia',text:'relatos de australia el pajaro espino',source:'buscalibre'},
  {title:'el pajaro espinocillo',text:'el pajaro espinocillo',source:'buscalibre'},
].map(entry=>({...entry,category:'Libros'}));
const prior = ids.slice(0,4).map(id=>buckets.a2[id]);
ids.slice(0,4).forEach((id,i)=>{buckets.a2[id]=examples[i];});
const ranked = await repo.getCatalogPage(1,'EL PÁJARO ESPINO');
assert.deepEqual(Array.from(ranked.books,book=>book.id),[ids[0],'new-book',ids[1],ids[2],ids[3]]);
ids.slice(0,4).forEach((id,i)=>{buckets.a2[id]=prior[i];});
console.log('Search relevance passed: exact and phrase titles outrank source, then related indexed text and prefixes.');
const firstEntry=buckets.a2[ids[0]],secondEntry=buckets.a2[ids[1]];
buckets.a2[ids[0]]={title:'El pájaro espino',text:'el pajaro espino colleen mccullough',category:'Libros',author:'Colleen McCullough',language:'Español',condition:'Usado',edition:'Primera edición',firstEdition:true};
buckets.a2[ids[1]]={title:'Pájaro espino',text:'pajaro espino colleen mccullough',category:'Libros',author:'Colleen McCullough',language:'Inglés',condition:'Nuevo'};
const grouped=await repo.getCatalogPage(1,'pájaro espino',0,false,'relevance','all',{groupEditions:true});
assert.equal(grouped.variants[ids[0]]||grouped.variants[ids[1]],2,'same title and author are grouped across leading articles');
const spanish=await repo.getCatalogPage(1,'pájaro espino',0,false,'relevance','all',{language:'es',condition:'used',edition:'first'});
assert.equal(spanish.total,1,'filters use explicit index metadata before reading full books');
assert.equal(spanish.books[0].id,ids[0]);
const variants=await repo.getCatalogVariants({id:ids[0],title:'El pájaro espino',author:'Colleen McCullough'});
assert.ok(variants.some(book=>book.id===ids[1]));
buckets.a2[ids[0]]=firstEntry;buckets.a2[ids[1]]=secondEntry;
const varietyBefore=calls.length;
const firstSelection=[],secondSelection=[];
for(const page of [1,2,3])firstSelection.push(...Array.from((await repo.getCatalogPage(page,'',123456)).books,book=>book.id));
for(const page of [1,2,3])secondSelection.push(...Array.from((await repo.getCatalogPage(page,'',987654)).books,book=>book.id));
assert.equal(new Set(firstSelection).size,46,'a shuffled selection must paginate without skipping or duplicating books');
assert.equal(new Set(secondSelection).size,46);
assert.notDeepEqual(firstSelection.slice(0,20),secondSelection.slice(0,20),'a new visit seed changes the displayed titles');
assert.deepEqual([...firstSelection].sort(),[...secondSelection].sort(),'different selections keep the same complete catalog');
assert.ok(calls.length-varietyBefore<=8,'variety reuses the compact index and reads only each current page');
console.log('Home variety passed: different visit seeds, stable pagination, full coverage and bounded reads.');
// Saved hearts change the first home selection using only compact index fields;
// the liked book itself stays in Guardados and searches keep their normal rank.
buckets.a2[ids[0]].author='Autora de prueba';
buckets.b[ids[25]].author='Autora de prueba';
await repo.getCatalogPage(1,'libro');
const beforePersonalized=calls.length;
const personal=await repo.getCatalogPage(1,'',24680,false,'relevance','all',{},[ids[0]]);
assert.ok(personal.personalizedIds.includes(ids[25]));
assert.equal(personal.personalizedIds.includes(ids[0]),false);
assert.equal(personal.books.length,20);
assert.equal(calls.length-beforePersonalized,1,'personalization reuses the index and reads only the twenty visible books');
const unpersonalized=await repo.getCatalogPage(1,'',24680);
assert.equal(unpersonalized.personalizedIds?.length||0,0,'home cache is separate for each saved list');
console.log('Saved-book personalization passed: same-author discovery, no duplicate favorite and bounded reads.');

const snapshot = { schema: 1, project: 'test', collection: 'books', entries: Object.fromEntries(
  ids.map((id, index) => [id, { title: 'Ética ' + index, author: 'María Pérez', category: 'Libros', price: 100 + index }])
) };
for (const failure of ['/manifest', ':runQuery', '/books/' + ids[0]]) {
  let blocked = true, attempts = 0, downloads = 0;
  const isolated = repository(async (url, options) => {
    if (url === '/catalog-backup.json') {
      downloads++;
      return { ok: true, json: async () => snapshot };
    }
    attempts++;
    if (blocked && url.endsWith(failure)) return {ok:false,status:429};
    return fetch(url, options);
  });
  if (failure.includes('/books/')) assert.equal((await isolated.getCatalogBook(ids[0])).catalogBackup, true);
  else await isolated.getCatalogPage(1, 'libro');
  const before = attempts;
  const page = await isolated.getCatalogPage(2, 'maria perez', 0, false, 'price-asc');
  assert.equal(page.backup, true);
  assert.equal(page.books.length, 20);
  assert.equal(page.books[0].price, 120);
  assert.equal(page.books[0].stock, 0);
  const miss = await isolated.getCatalogPage(1, 'zzzxxx');
  assert.equal(miss.total, 0);
  assert.equal(miss.backup, true, 'a backup miss is not a confirmed live miss');
  assert.equal((await isolated.getCatalogBook(ids[0])).catalogBackup, true);
  await assert.rejects(isolated.getCatalogBook(ids[0], true), /catálogo en vivo/);
  assert.equal(attempts, before, 'respect cooldown');
  assert.equal(downloads, 1);
  blocked = false;
  clock += 61000;
  assert.equal((await isolated.getCatalogPage(1, 'libro')).backup, false);
  assert.ok(!(await isolated.getCatalogBook(ids[0])).catalogBackup);
}
await assert.rejects(repository(async () => ({ok:false, status:503})).getCatalogPage(1, 'libro'), /503/);
await assert.rejects(repository(async url => url.startsWith('/') ?
  {ok:true, json:async()=>({...snapshot, project:'unrelated'})} : {ok:false,status:429}
).getCatalogPage(1, 'libro'), /respaldo/);
const immutable = 'ab_' + 'c'.repeat(24);
buckets[immutable] = buckets.a2;
manifest.buckets = [immutable];
const indexed = repository();
await indexed.getCatalogPage(1,'libro');
calls = [];
await indexed.getCatalogPage(1,'libro');
assert.deepEqual(calls.map(call => call.url.split('/').at(-1)), ['manifest', 'documents:runQuery']);
console.log('Quota fallback, recovery, checkout isolation and immutable index reuse passed.');

let pageCalls=0;
const documentReads=[];
const tabStorage=new Map();
const session={getItem:k=>tabStorage.get(k),setItem:(k,v)=>tabStorage.set(k,v)};
let revision='v1';
const webFetch=async (url,options)=>{
  if(url==='/payments-config.json')return {json:async()=>({projectId:'test',apiBase:'https://fixture.workers.dev'})};
  if(url==='https://fixture.workers.dev/storefront/catalog'){
    const {page}=JSON.parse(options.body);
    pageCalls++;
    return {ok:true,json:async()=>({ids:ids.slice((page-1)*20,page*20),page,total:ids.length,
      catalogTotal:ids.length,revision,categories:[],personalizedIds:[],variants:{}})};
  }
  assert.ok(url.endsWith(':runQuery'),'the browser must not fetch the directory');
  documentReads.push(JSON.parse(options.body).structuredQuery.limit);
  return fetch(url,options);
};
const web=repository(webFetch,true,session);
await Promise.all([web.getCatalogPage(1),web.getCatalogPage(1)]);
assert.deepEqual(documentReads,[20]);
await web.getCatalogPage(1,'libro',0,true);
await web.getCatalogPage(2,'libro');
await web.getCatalogPage(1,'libro');
await web.getCatalogPage(3,'libro');
assert.equal(pageCalls,4);
assert.deepEqual(documentReads,[20,20,5],'recent documents from the same revision are shared by home and search');
console.log('Browser pagination: homepage, search, next page, back and last page verified.');
await repository(webFetch,true,session).getCatalogPage(1);
assert.deepEqual(documentReads,[20,20,5],'same-tab reload reuses validated listings');
revision='new-revision';
await repository(webFetch,true,session).getCatalogPage(1);
assert.deepEqual(documentReads,[20,20,5,20],'new revision refreshes the page');
clock+=301000;
await repository(webFetch,true,session).getCatalogPage(1);
assert.deepEqual(documentReads,[20,20,5,20,20],'expired listings are refreshed');
