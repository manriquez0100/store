import {catalogMatcher,normalizeSearch} from './catalogSearch';
import {retailPrice} from './promotionPrice';
import {bookSource,bookSourcePriority} from './bookSource';

export type CatalogOrder = 'relevance' | 'price-asc' | 'price-desc';
export type CatalogShelf = 'all' | 'specialist' | 'first-editions' | 'rare';
export type CatalogFilters = {language?:'es'|'en';condition?:'new'|'used';edition?:'first'|'identified';author?:string;publisher?:string;groupEditions?:boolean; variantOf?:string};

export function matchesShelf(entry: IndexEntry, shelf: CatalogShelf) {
  if(shelf==='rare')return ['abebooks','tobeiradeoza','patricksrarebooks'].includes(bookSource(entry.source).id);
  if (shelf === 'first-editions') return entry.firstEdition === true;
  if (shelf === 'specialist') return ['abebooks', 'tobeiradeoza'].includes(entry.source ?? '') || entry.firstEdition === true;
  return true;
}

export function comparePrices(a: number | undefined, b: number | undefined, order: CatalogOrder) {
  const hasA = Number.isFinite(a) && a! > 0;
  const hasB = Number.isFinite(b) && b! > 0;
  // Unquoted prices belong at the end in both directions.
  if (hasA !== hasB) return hasA ? -1 : 1;
  if (!hasA) return 0;
  return order === 'price-desc' ? b! - a! : a! - b!;
}

export type IndexEntry = { title: string; text?: string; category: string; price?: number; source?: string; firstEdition?: boolean; author?:string;publisher?:string;edition?:string;condition?:string;language?:string;isbn?:string; retailRegularPrice?:number;retailOfferPrice?:number;retailOfferStartedAt?:string;retailOfferExpiresAt?:string };
export function editionKey(entry:IndexEntry){
  const title=normalizeSearch(entry.title).replace(/^(?:el|la|los|las|un|una|the|a|an) /,'');
  const author=normalizeSearch(entry.author||'');
  return title && author && !/^(autor no disponible|unknown)$/.test(author) ? `${title}|${author}` : '';
}
export function matchesFilters(entry:IndexEntry,filter:CatalogFilters){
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
export type Directory = { at: number; revision: string; total: number; categories: string[];
  buckets: Record<string, Record<string, IndexEntry>> };

export type PageQuery = {page:number;query:string;selection:number;order:CatalogOrder;shelf:CatalogShelf;filters:CatalogFilters;likedIds:string[]};

export function selectPage(index: Directory, {page, query, selection, order, shelf, filters, likedIds}:PageQuery) {
  const liveSearch = Boolean(query.trim());
  const relevance = catalogMatcher(query);
  const rank = (id: string) => {
    let n = selection | 0;
    for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
    n = Math.imul(n ^ (n >>> 16), 2246822507);
    return (n ^ (n >>> 13)) >>> 0;
  };
  const original=filters.variantOf && Object.values(index.buckets).map(block=>block[filters.variantOf!]).find(Boolean);
  const variantKey=original && editionKey(original);
  const matches = Object.entries(index.buckets).flatMap(([, entries]) => Object.entries(entries))
    .filter(([id,entry]) => (!filters.variantOf || (variantKey && id!==filters.variantOf && editionKey(entry)===variantKey))
      && matchesShelf(entry, shelf) && matchesFilters(entry,filters))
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
  const pageVariants = Object.fromEntries(ids.filter(id => variants[id]).map(id => [id,variants[id]]));
  return {ids, page:current, total:matches.length, catalogTotal:index.total, variants:pageVariants, personalizedIds,
    categories:index.categories, revision:index.revision};
}
