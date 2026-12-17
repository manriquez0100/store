const key='lbm-favorites-v1';
export function readFavorites():string[]{
  try{return JSON.parse(localStorage.getItem(key)||'[]').filter((id:unknown)=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id)).slice(0,100);}catch{return [];}
}
export function saveFavorites(ids:string[]){try{localStorage.setItem(key,JSON.stringify(ids.slice(0,100)));return true;}catch{return false;}}
