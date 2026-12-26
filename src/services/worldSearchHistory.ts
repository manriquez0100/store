import type {WorldSearch} from './worldSearch';
export type SavedWorldSearch={requestId:string;token:string;query:string;addedAt:number;lastCheckedAt?:number}&Partial<WorldSearch>;
type SearchAccess=Pick<SavedWorldSearch,'requestId'|'token'|'query'>;
const searchListKey='world-search-list:v1';

function validSearchAccess(value:unknown):value is SearchAccess{
  const row=value as SearchAccess|null;
  return !!row&&/^[a-f0-9-]{36}$/.test(row.requestId)&&/^[a-f0-9]{64}$/.test(row.token)&&typeof row.query==='string'&&!!row.query.trim();
}

export function readSavedWorldSearches():SavedWorldSearch[]{
  try{
    const saved=JSON.parse(localStorage.getItem(searchListKey)||'[]');
    const rows:Array<SavedWorldSearch>=Array.isArray(saved)?saved.filter(validSearchAccess).map((row:SearchAccess)=>({...row,addedAt:Number.isFinite((row as SavedWorldSearch).addedAt)?(row as SavedWorldSearch).addedAt:0})):[];
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);if(!key?.startsWith('world-search-access:'))continue;
      try{
        const row=JSON.parse(localStorage.getItem(key)||'null') as unknown;
        if(validSearchAccess(row)&&!rows.some(item=>item.requestId===row.requestId))rows.push({...row,addedAt:0});
      }catch{/* Ignore obsolete entries. */}
    }
    return rows.sort((a,b)=>b.addedAt-a.addedAt);
  }catch{return [];}
}

export function saveWorldSearchAccess(access:SearchAccess & Partial<SavedWorldSearch>):void{
  if(!validSearchAccess(access))return;
  try{
    const rows=readSavedWorldSearches();
    const prior=rows.find(row=>row.requestId===access.requestId);
    const next={...(prior?.token===access.token?prior:{}),...access,addedAt:prior?.addedAt||Date.now()};
    localStorage.setItem(searchListKey,JSON.stringify([next,...rows.filter(row=>row.requestId!==next.requestId)]));
  }catch{/* The private link remains usable without browser storage. */}
}
