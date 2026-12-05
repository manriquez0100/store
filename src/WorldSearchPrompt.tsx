import { WorldSearchIcon } from './WorldSearchIcon';
import { useEffect,useRef } from 'react';
export function WorldSearchPrompt({query,busy,error,onConfirm,onClose}:{query:string;busy:boolean;error:string;onConfirm:()=>void;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{ref.current?.close();previous?.focus();};},[]);
  return <dialog ref={ref} className="world-search-dialog" aria-labelledby="world-search-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
    <p className="eyebrow">Buscamos más allá del catálogo</p><h2 id="world-search-title">Podemos seguir buscando.</h2>
    <p>No encontramos <strong>«{query}»</strong> en nuestro catálogo, pero la búsqueda no termina aquí. Podemos buscarlo en librerías de todo el mundo.</p>
    <p>Puede tardar unos minutos. Las opciones aparecerán conforme las encontremos.</p><h3>¿Quieres que comencemos?</h3>
    {error&&<p role="alert" className="status error">{error}</p>}<div><button type="button" className="world-confirm" disabled={busy} onClick={onConfirm}><WorldSearchIcon/>{busy?'Iniciando búsqueda…':'Sí, buscar en el mundo'}</button><button type="button" disabled={busy} onClick={onClose}>Ahora no</button></div>
  </dialog>;
}
