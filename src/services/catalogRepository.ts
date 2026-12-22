import { applyPromotion, retailPrice, CHRISTMAS_ID } from './promotionPrice';
import { mockBooks } from '../data/mockBooks';
import type { Book } from '../types';
import { bookSearchText, catalogMatcher, normalizeSearch } from './catalogSearch';
import { bookSource, bookSourcePriority } from './bookSource';

// Firebase is the normal catalog source.  Mocks remain available only while
// configuring a project, or when VITE_CATALOG_SOURCE=mock is explicitly set.
const source = import.meta.env.VITE_CATALOG_SOURCE ?? 'firebase';

/**
 * Firestore document field types returned by the REST API v1.
 * See: https://firebase.google.com/docs/firestore/rest/v1
 */
type FirestoreField = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreField[] };
  mapValue?: { fields?: Record<string, FirestoreField> };
  referenceValue?: string;
};

type FirestoreValue = Record<string, FirestoreField>;

/**
 * Maps a Firestore document to a Book domain object.
 * The Firestore REST API returns fields wrapped in type objects;
 * this function extracts the raw values.
 */
export function mapFirestoreBook(doc: { name: string; fields: FirestoreValue }): Book {
  const fields = doc.fields;
  const getString = (key: string) => fields[key]?.stringValue ?? '';
  const getNumber = (key: string) => {
    const field = fields[key];
    if (!field) return 0;

    // Older catalog records were saved as stringValue (e.g. "$ 1,299" and
    // "304 páginas"). Keep them readable while new records use true numbers.
    const raw = field.integerValue ?? field.doubleValue ?? field.stringValue ?? '';
    const normalized = String(raw).replace(/[^\d.]/g, '');
    const value = Number(normalized);
    return Number.isFinite(value) ? value : 0;
  };

  return applyPromotion({
    retailRegularPrice:getNumber('retailRegularPrice'),retailOfferPrice:getNumber('retailOfferPrice'),retailOfferStartedAt:getString('retailOfferStartedAt'),retailOfferExpiresAt:getString('retailOfferExpiresAt'),retailOfferDisabled:fields.retailOfferDisabled?.booleanValue,
    supplierListPrice:getNumber('supplierListPrice'),supplierOfferPrice:getNumber('supplierOfferPrice'),supplierOfferStartedAt:getString('supplierOfferStartedAt'),supplierOfferExpiresAt:getString('supplierOfferExpiresAt'),
    promotionCostFloor:getNumber('totalCostMXN')||(!['abebooks','tobeiradeoza'].includes(getString('source'))&&(getString('currency')||'MXN')==='MXN'&&getNumber('priceOriginalValue')?getNumber('priceOriginalValue')+getNumber('shippingCostMXN'):0),
    promotionId:getString('promotionId'),promotionPrice:getNumber('promotionPrice'),promotionRegularPrice:getNumber('promotionRegularPrice'),promotionExpiresAt:getString('promotionExpiresAt'),
    id: doc.name.split('/').at(-1) || getString('id'),
    title: getString('title') || getString('titulo'),
    author: getString('author') || getString('autor') || 'Autor no disponible',
    publisher: getString('editorial') || getString('publisher') || 'Por confirmar',
    price: getNumber('price') || getNumber('precio'),
    description: getString('description') || getString('descripcion') || 'Descripción no disponible.',
    category: getString('category') || 'Catálogo',
    format: getString('format') || 'Por confirmar',
    year:getString('publicationYear')||getString('year')||getString('anio')||String(getNumber('publicationYear')||getNumber('year')||getNumber('anio')||''),
    actualPhotoUrl:getString('actualPhotoUrl')||undefined,
    condition:getString('condition')||undefined,edition:getString('edition')||undefined,
    pages: getNumber('pages') || getNumber('num_paginas'),
    isbn: getString('isbn'),
    searchTerms: fields.searchTerms?.arrayValue?.values?.map(value => value.stringValue ?? '') ?? [getString('textFromQuery')],
    stock: fields.availability?.booleanValue === false ? 0 : fields.stock ? Math.max(0, getNumber('stock')) : 1,
    delivery: getString('delivery') || getString('tiempo_entrega') || 'Por confirmar',
    coverTone: getString('coverTone') || 'midnight',
    imageUrl: getString('imageUrl') || getString('image_url') || getString('portada'),
    imageUrls: [...new Set([
      getString('imageUrl') || getString('image_url') || getString('portada'),
      ...(fields.imageUrls?.arrayValue?.values ?? fields.image_urls?.arrayValue?.values ?? []).map(value => value.stringValue ?? ''),
    ].filter(value => /^https?:\/\//i.test(value)))],
    badge: getString('badge') || undefined,
    source: getString('source') || getString('fuente') || getString('url') || getString('link'),
    originCountry: getString('originCountry'),
    sellerName: getString('sellerName'),
    sellerLocation: getString('sellerLocation'),
    sellerReputation: getString('sellerReputation'),
    sellerRating: fields.sellerRating?.integerValue !== undefined || fields.sellerRating?.doubleValue !== undefined
      ? getNumber('sellerRating') : undefined,
    shippingNotes: getString('shippingNotes'),
    priceIncludesShipping: fields.priceIncludesShipping?.booleanValue,
  });
}

export type CatalogPage = {
  backup?: boolean;
  books: Book[]; total: number; catalogTotal: number;
  page: number; pageSize: number; categories: string[]; variants?: Record<string, number>; personalizedIds?: string[];
};

export type CatalogOrder = 'relevance' | 'price-asc' | 'price-desc';
export type CatalogShelf = 'all' | 'specialist' | 'first-editions' | 'rare';
export type CatalogFilters = {language?:'es'|'en';condition?:'new'|'used';edition?:'first'|'identified';author?:string;publisher?:string;groupEditions?:boolean};

function matchesShelf(entry: IndexEntry, shelf: CatalogShelf) {
  if(shelf==='rare')return ['abebooks','tobeiradeoza','patricksrarebooks'].includes(bookSource(entry.source).id);
  if (shelf === 'first-editions') return entry.firstEdition === true;
  if (shelf === 'specialist') return ['abebooks', 'tobeiradeoza'].includes(entry.source ?? '') || entry.firstEdition === true;
  return true;
}

function comparePrices(a: number | undefined, b: number | undefined, order: CatalogOrder) {
  const hasA = Number.isFinite(a) && a! > 0;
  const hasB = Number.isFinite(b) && b! > 0;
  // Unquoted prices belong at the end in both directions.
  if (hasA !== hasB) return hasA ? -1 : 1;
  if (!hasA) return 0;
  return order === 'price-desc' ? b! - a! : a! - b!;
}

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const collection = import.meta.env.VITE_FIRESTORE_COLLECTION ?? 'books';
const indexCollection = import.meta.env.VITE_FIREBASE_PUBLIC_INDEX_COLLECTION ?? 'catalog_public_index';
const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
const pageCache = new Map<string, { at: number; value: CatalogPage }>();
const bookCache = new Map<string, { at: number; value: Book }>();
const inFlight = new Map<string, Promise<CatalogPage>>();
const CACHE_MS = 5 * 60 * 1000;
type IndexEntry = { title: string; text?: string; category: string; price?: number; source?: string; firstEdition?: boolean; author?:string;publisher?:string;edition?:string;condition?:string;language?:string;isbn?:string; retailRegularPrice?:number;retailOfferPrice?:number;retailOfferStartedAt?:string;retailOfferExpiresAt?:string };
function editionKey(entry:IndexEntry){
  const title=normalizeSearch(entry.title).replace(/^(?:el|la|los|las|un|una|the|a|an) /,'');
  const author=normalizeSearch(entry.author||'');
  return title && author && !/^(autor no disponible|unknown)$/.test(author) ? `${title}|${author}` : '';
}
function matchesFilters(entry:IndexEntry,filter:CatalogFilters){
  const language=normalizeSearch(entry.language||'');
  const condition=normalizeSearch(entry.condition||'');
  return (!filter.language || (filter.language==='es'? /^(es|espanol|castellano|spanish)$/.test(language):/^(en|ingles|english)$/.test(language)))
    && (!filter.condition || (filter.condition==='new'?/^(nuevo|nueva|new)$/.test(condition):/^(usado|usada|used|segunda mano)/.test(condition)))
    && (!filter.edition || (filter.edition==='first'?entry.firstEdition===true:Boolean(entry.edition)||entry.firstEdition===true))
    && (!filter.author || normalizeSearch(entry.author||'')===normalizeSearch(filter.author))
    && (!filter.publisher || normalizeSearch(entry.publisher||'')===normalizeSearch(filter.publisher));
}
const genericTopics=new Set(['libro','libros','edicion','edition','tapa','blanda','dura','coleccion','historia','book']);
function likedScore(candidate:IndexEntry,liked:IndexEntry){
  const author=normalizeSearch(candidate.author||'');
  const likedAuthor=normalizeSearch(liked.author||'');
  if(author&&likedAuthor&&author===likedAuthor&&!/^(unknown author|autor no disponible)$/.test(author))return 12;
  const category=normalizeSearch(candidate.category||'');
  const likedCategory=normalizeSearch(liked.category||'');
  if(category&&category===likedCategory&&!/^(libros|catalogo|libros seleccionados)$/.test(category))return 6;
  const terms=new Set(normalizeSearch(liked.title).split(' ').filter(word=>word.length>=5&&!genericTopics.has(word)));
  return normalizeSearch(candidate.title).split(' ').some(word=>terms.has(word))?3:0;
}
type Directory = { at: number; revision: string; total: number; categories: string[];
  buckets: Record<string, Record<string, IndexEntry>> };
const storageKey = `catalog-directory-v2:${projectId}:${collection}:${indexCollection}`;
let directory: Directory | null = null;
const indexRequests = new Map<boolean, Promise<Directory>>();
try { directory = JSON.parse(localStorage.getItem(storageKey) ?? 'null'); } catch { /* private mode or damaged cache */ }

function decode(field: FirestoreField): unknown {
  if (field.mapValue) return Object.fromEntries(Object.entries(field.mapValue.fields ?? {}).map(([key, value]) => [key, decode(value)]));
  if (field.arrayValue) return (field.arrayValue.values ?? []).map(decode);
  return field.stringValue ?? field.doubleValue ?? (field.integerValue !== undefined ? Number(field.integerValue) : field.booleanValue);
}

class CatalogQuotaError extends Error {
  constructor() { super('El catálogo en vivo está temporalmente ocupado. Inténtalo más tarde.'); }
}
let retryAt = 0;
let backupRequest: Promise<Directory> | undefined;
type BackupEntry = IndexEntry & { imageUrl?: string; format?: string };

function getBackupDirectory(): Promise<Directory> {
  return backupRequest ??= (async () => {
    const response = await fetch('/catalog-backup.json', { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error();
    const snapshot = await response.json();
    if (snapshot.schema !== 1 || snapshot.project !== projectId || snapshot.collection !== collection
      || !snapshot.entries || Array.isArray(snapshot.entries)) throw new Error();
    const entries: Record<string, BackupEntry> = snapshot.entries;
    const rows = Object.values(entries);
    if (!rows.length || rows.some(row => typeof row?.title !== 'string' || !row.title.trim())) throw new Error();
    for (const row of rows) {
      row.category ||= 'Catálogo';
      row.text = [row.publisher, row.format, row.category].filter(Boolean).join(' ');
    }
    return { at: Date.now(), revision: 'backup', total: rows.length,
      categories: [...new Set(rows.map(row => row.category))], buckets: { backup: entries } };
  })().catch(() => {
    backupRequest = undefined;
    throw new Error('No pudimos abrir el catálogo de respaldo. Inténtalo de nuevo o escríbenos por WhatsApp.');
  });
}

function backupBook(id: string, entry: BackupEntry): Book {
  return {
    id, catalogBackup: true, title: entry.title, author: entry.author || '', publisher: entry.publisher || '',
    price: entry.price || 0, category: entry.category, format: entry.format || '', isbn: entry.isbn || '',
    source: entry.source, condition: entry.condition, edition: entry.edition, imageUrl: entry.imageUrl,
    description: '', pages: 0, coverTone: 'midnight', stock: 0, delivery: 'Por confirmar',
  };
}

async function request(url: string, body?: unknown): Promise<unknown> {
  if (!projectId) throw new Error('Falta configurar el proyecto de Firebase.');
  if (Date.now() < retryAt) throw new CatalogQuotaError();
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000),
    ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (response.status === 429) {
    const seconds = Number(response.headers?.get('Retry-After'));
    retryAt = Math.max(retryAt, Date.now() + (seconds > 0 ? seconds : 60) * 1000);
    pageCache.clear();
    bookCache.clear();
    throw new CatalogQuotaError();
  }
  if (!response.ok) throw new Error(`No se pudo cargar el catálogo de Firebase (${response.status}).`);
  return response.json();
}

async function getDirectory(refresh: boolean, liveSearch = false): Promise<Directory> {
  if (!refresh && directory && Date.now() - directory.at < CACHE_MS) return directory;
  const pending = indexRequests.get(liveSearch);
  if (pending) return pending;
  const loading = (async () => {
    const document = await request(`${base}/${indexCollection}/manifest`) as { fields: FirestoreValue };
    const manifest = decode({ mapValue: { fields: document.fields } }) as {
      schemaVersion: number; total: number; categories: string[]; buckets: string[]; revision: string;
    };
    if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.buckets)) throw new Error('El índice del catálogo no es válido.');
    const buckets: Directory['buckets'] = {};
    // Read the live manifest for searches. A content-addressed bucket only changes with its ID.
    const loadBucket = async (id: string) => {
      if ((!liveSearch || /^[a-f0-9]+_[a-f0-9]{24}$/.test(id)) && directory?.buckets[id]) {
        buckets[id] = directory.buckets[id];
        return;
      }
      const bucket = await request(`${base}/${indexCollection}/${encodeURIComponent(id)}`) as { fields: FirestoreValue };
      buckets[id] = decode(bucket.fields.entries) as Record<string, IndexEntry>;
    };
    for (let i = 0; i < manifest.buckets.length; i += 5) {
      await Promise.all(manifest.buckets.slice(i, i + 5).map(loadBucket));
    }
    const next = { at: Date.now(), revision: manifest.revision, total: manifest.total, categories: manifest.categories, buckets };
    if (directory?.revision !== next.revision) pageCache.clear();
    directory = next;
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage quota does not prevent browsing */ }
    return next;
  })();
  indexRequests.set(liveSearch, loading);
  try { return await loading; } finally { indexRequests.delete(liveSearch); }
}

async function fetchPage(page: number, query: string, selection: number, refresh: boolean, order: CatalogOrder, shelf: CatalogShelf, filters:CatalogFilters,likedIds:string[], backup = false): Promise<CatalogPage> {
  const liveSearch = Boolean(query.trim());
  const index = backup ? await getBackupDirectory() : await getDirectory(refresh || liveSearch, liveSearch);
  const relevance = catalogMatcher(query);
  const rank = (id: string) => {
    let n = selection | 0;
    for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
    n = Math.imul(n ^ (n >>> 16), 2246822507);
    return (n ^ (n >>> 13)) >>> 0;
  };
  const matches = Object.entries(index.buckets).flatMap(([, entries]) => Object.entries(entries))
    .filter(([, entry]) => matchesShelf(entry, shelf) && matchesFilters(entry,filters))
    .map(([id, entry]) => [id, entry, relevance(entry)] as const)
    .filter(([, , score]) => score > 0)
    .sort(([idA, a, scoreA], [idB, b, scoreB]) => order === 'relevance'
      ? (liveSearch ? scoreB - scoreA : 0)
        || (liveSearch && shelf === 'all' ? bookSourcePriority(a.source) - bookSourcePriority(b.source) : 0)
        || (shelf === 'rare' ? Number(b.firstEdition === true) - Number(a.firstEdition === true) || a.title.localeCompare(b.title, 'es') : 0)
        || (shelf === 'specialist' ? Number(b.firstEdition === true) - Number(a.firstEdition === true) : 0)
        || (!liveSearch && selection ? rank(idA) - rank(idB) : 0) || idA.localeCompare(idB)
      : comparePrices(retailPrice(a), retailPrice(b), order) || idA.localeCompare(idB));
  if (shelf === 'rare' && order === 'relevance') {
    // Represent each specialist source without allowing an off-topic title
    // from another source to jump ahead of a better match.
    const groups = new Map<number, typeof matches>();
    for (const match of matches) {
      const score = match[2];
      const group = groups.get(score) ?? [];
      group.push(match);
      groups.set(score, group);
    }
    const interleaved: typeof matches = [];
    for (const group of groups.values()) {
      const sources = ['abebooks', 'tobeiradeoza', 'patricksrarebooks'].map(id =>
        group.filter(([, entry]) => bookSource(entry.source).id === id));
      const last = Math.max(...sources.map(entries=>entries.length));
      for (let offset = 0; offset < last; offset++) {
        for (const sourceBooks of sources) if (offset < sourceBooks.length) interleaved.push(sourceBooks[offset]);
      }
    }
    matches.splice(0, matches.length, ...interleaved);
  }
  const variants:Record<string,number>={};
  if(filters.groupEditions && liveSearch){
    const counts=new Map<string,number>();
    for(const [,entry] of matches){const key=editionKey(entry);if(key)counts.set(key,(counts.get(key)||0)+1);}
    const seen=new Set<string>();
    const grouped=matches.filter(([id,entry])=>{
      const key=editionKey(entry);if(!key)return true;
      if(seen.has(key))return false;
      seen.add(key);variants[id]=counts.get(key)||1;return true;
    });
    matches.splice(0,matches.length,...grouped);
  }
  const personalizedIds:string[]=[];
  if(likedIds.length&&!liveSearch&&page===1&&shelf==='all'&&order==='relevance'){
    const liked=likedIds.slice(0,20).flatMap(id=>{
      const entry=Object.values(index.buckets).map(bucket=>bucket[id]).find(Boolean);
      return entry?[entry]:[];
    });
    if(liked.length){
      const saved=new Set(likedIds);
      const ranked=matches.filter(([id])=>!saved.has(id)).map(match=>({match,score:Math.max(...liked.map(entry=>likedScore(match[1],entry)))}))
        .filter(row=>row.score>0).sort((a,b)=>b.score-a.score||rank(a.match[0])-rank(b.match[0]));
      const picks=ranked.slice(0,6).map(row=>row.match);
      personalizedIds.push(...picks.map(([id])=>id));
      if(picks.length){
        const picked=new Set(personalizedIds);
        matches.splice(0,matches.length,...picks,...matches.filter(([id])=>!picked.has(id)));
      }
    }
  }
  const current = Math.min(Math.max(page, 1), Math.max(1, Math.ceil(matches.length / 20)));
  const ids = matches.slice((current - 1) * 20, current * 20).map(([id]) => id);
  let books: Book[] = [];
  if (backup) {
    books = ids.map(id => backupBook(id, index.buckets.backup[id]));
  } else if (ids.length) {
    // IN on document references reads only these twenty documents. No offset,
    // preceding pages, catalog download, or Python API is involved.
    const rows = await request(`${base}:runQuery`, { structuredQuery: {
      from: [{ collectionId: collection }], limit: ids.length,
      where: { fieldFilter: { field: { fieldPath: '__name__' }, op: 'IN', value: {
        arrayValue: { values: ids.map(id => ({ referenceValue: `${base.replace('https://firestore.googleapis.com/v1/', '')}/${collection}/${id}` })) },
      } } },
    } }) as { document?: { name: string; fields: FirestoreValue } }[];
    const found = new Map(rows.filter(row => row.document).map(row => {
      const book = mapFirestoreBook(row.document!);
      return [book.id, book] as const;
    }));
    books = ids.flatMap(id => found.has(id) ? [found.get(id)!] : []);
  }
  return { books, backup, page: current, pageSize: 20, total: matches.length, catalogTotal: index.total, categories: index.categories,variants,personalizedIds };
}

export async function getCatalogPage(page: number, query = '', selection = 0, refresh = false, order: CatalogOrder = 'relevance', shelf: CatalogShelf = 'all',filters:CatalogFilters={},likedIds:string[]=[]): Promise<CatalogPage> {
  const params = new URLSearchParams({ page: String(page), query: query.trim(), selection: String(selection), order, shelf, filters:JSON.stringify(filters), liked:likedIds.join(',') });
  const key = params.toString();
  const cached = pageCache.get(key);
  // Search results, including empty results, always come from a live Firebase
  // request. Cache is reserved for browsing the home catalog without a query.
  if (!query.trim() && !refresh && cached && Date.now() - cached.at < CACHE_MS) return {...cached.value,books:cached.value.books.map(book=>applyPromotion(book))};
  const pending = inFlight.get(key);
  if (pending) return pending;
  const loading = (async () => {
    let result: CatalogPage;
    if (source === 'mock') {
      const rank = catalogMatcher(query);
      const filtered = mockBooks
        .filter(book => matchesShelf({ title: book.title, text: '', category: book.category, source: bookSource(book.source).id }, shelf) && matchesFilters({...book,firstEdition:/primera edicion|first edition/i.test(book.edition||'')},filters))
        .map(book => ({book,score:rank({...book,text:bookSearchText(book)})}))
        .filter(item => item.score > 0)
        .sort((a,b) => order !== 'relevance'
          ? comparePrices(a.book.price,b.book.price,order) || a.book.id.localeCompare(b.book.id)
          : query.trim() ? b.score-a.score || bookSourcePriority(a.book.source)-bookSourcePriority(b.book.source) || a.book.id.localeCompare(b.book.id) : 0)
        .map(item => item.book);
      const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 20)));
      result = { books: filtered.slice((current - 1) * 20, current * 20), total: filtered.length,
        catalogTotal: mockBooks.length, page: current, pageSize: 20,
        categories: [...new Set(mockBooks.map(book => book.category))] };
    } else {
      try {
        result = await fetchPage(page, query, selection, refresh, order, shelf,filters,likedIds);
      } catch (error) {
        if (!(error instanceof CatalogQuotaError)) throw error;
        // Never put an unverified page or book into the live caches.
        return fetchPage(page, query, selection, refresh, order, shelf, filters, likedIds, true);
      }
    }
    for (const book of result.books) bookCache.set(book.id, { at: Date.now(), value: book });
    pageCache.delete(key);
    pageCache.set(key, { at: Date.now(), value: result });
    while (pageCache.size > 50) pageCache.delete(pageCache.keys().next().value!);
    return result;
  })();
  inFlight.set(key, loading);
  try { return await loading; } finally { inFlight.delete(key); }
}

export async function getCatalogVariants(book:Book):Promise<Book[]>{
  const key=editionKey(book);if(!key)return [];
  if(source==='mock')return mockBooks.filter(item=>item.id!==book.id&&editionKey(item)===key).slice(0,7);
  const index=await getDirectory(false);
  const ids=Object.values(index.buckets).flatMap(entries=>Object.entries(entries))
    .filter(([id,entry])=>id!==book.id&&editionKey(entry)===key).slice(0,7).map(([id])=>id);
  const loaded=await Promise.allSettled(ids.map(id=>getCatalogBook(id)));
  return loaded.flatMap(item=>item.status==='fulfilled'?[item.value]:[]);
}

export async function getCatalogBook(id: string, refresh = false): Promise<Book> {
  const cached = bookCache.get(id);
  if (!refresh && cached && Date.now() - cached.at < CACHE_MS) return applyPromotion(cached.value);
  let book: Book | undefined;
  try {
    book = source === 'mock' ? mockBooks.find(item => item.id === id)
      : mapFirestoreBook(await request(`${base}/${collection}/${encodeURIComponent(id)}`) as { name: string; fields: FirestoreValue });
  } catch (error) {
    // A checkout refresh must always verify the current live price.
    if (refresh || !(error instanceof CatalogQuotaError)) throw error;
    const { backup } = (await getBackupDirectory()).buckets;
    if (!Object.hasOwn(backup, id)) throw new Error('Esta ficha no está en la copia de respaldo. Vuelve a consultarla más tarde.');
    return backupBook(id, backup[id]);
  }
  if (!book) throw new Error('No encontramos ese libro.');
  bookCache.set(book.id, { at: Date.now(), value: book });
  return book;
}

export async function getCatalogRecommendations(excludeId: string): Promise<Book[]> {
  if (source === 'mock') return mockBooks.filter(book => book.id !== excludeId).sort(() => Math.random() - .5).slice(0, 4);
  const index = await getDirectory(false);
  const ids = Object.values(index.buckets).flatMap(entries => Object.keys(entries)).filter(id => id !== excludeId);
  // A partial Fisher–Yates shuffle selects four titles without loading the catalog's book documents.
  for (let i = 0; i < Math.min(4, ids.length); i++) {
    const next = i + Math.floor(Math.random() * (ids.length - i));
    [ids[i], ids[next]] = [ids[next], ids[i]];
  }
  const settled = await Promise.allSettled(ids.slice(0, 4).map(id => getCatalogBook(id)));
  return settled.flatMap(item => item.status === 'fulfilled' && item.value.stock > 0 ? [item.value] : []);
}

export async function getChristmasPage(after=''):Promise<{books:Book[];next:string}>{
  const rows=await request(`${base}:runQuery`,{structuredQuery:{from:[{collectionId:collection}],
    where:{fieldFilter:{field:{fieldPath:'promotionId'},op:'EQUAL',value:{stringValue:CHRISTMAS_ID}}},
    orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:21,
    ...(after?{startAt:{values:[{referenceValue:`projects/${projectId}/databases/(default)/documents/${collection}/${after}`}],before:false}}:{})
  }}) as {document?:{name:string;fields:FirestoreValue}}[];
  const documents=rows.flatMap(r=>r.document?[r.document]:[]),current=documents.slice(0,20);
  return {books:current.map(mapFirestoreBook).filter(b=>b.regularPrice!==undefined&&b.stock>0),next:documents.length>20?current.at(-1)!.name.split('/').at(-1)!:''};
}
