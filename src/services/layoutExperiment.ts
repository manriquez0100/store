export type LayoutVariant='dense'|'editorial';
const key='lbm-catalog-layout-v1';
export function layoutVariant():LayoutVariant{
  try{
    const saved=sessionStorage.getItem(key);
    if(saved==='dense'||saved==='editorial')return saved;
    const next=crypto.getRandomValues(new Uint32Array(1))[0]%2?'dense':'editorial';
    sessionStorage.setItem(key,next);return next;
  }catch{return 'dense';}
}
