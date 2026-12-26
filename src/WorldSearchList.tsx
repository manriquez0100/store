import {useEffect,useRef,useState} from 'react';
import {readSavedWorldSearches,searchTrackingLink,watchSearches,worldSearchStatus} from './services/worldSearch';
import type {SearchAccess,WorldSearch} from './services/worldSearch';

const labels:Record<WorldSearch['status'],string>={
  pendiente:'En espera',iniciando:'Preparando',en_proceso:'Buscando',terminado:'Terminada',
  revision:'Sin ejemplares confirmados',error:'Requiere atención',cancelado:'Cancelada',
};

export function WorldSearchList({current,currentRow}:{current?:SearchAccess;currentRow?:WorldSearch|null}){
  const [entries,setEntries]=useState(readSavedWorldSearches);
  const [failed,setFailed]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState<Record<string,boolean>>({});
  const section=useRef<HTMLElement>(null);
  const watcher=useRef<ReturnType<typeof watchSearches>|null>(null);
  function onRow(row:WorldSearch){
    setEntries(items=>items.map(item=>item.requestId===row.requestId?{...item,...row,lastCheckedAt:Date.now()}:item));
    setFailed(old=>({...old,[row.requestId]:''}));
  }
  function onError(error:Error,id:string){setFailed(old=>({...old,[id]:error.message}));}
  useEffect(()=>{
    setEntries(readSavedWorldSearches());
  },[current?.requestId,currentRow?.query]);
  useEffect(()=>{
    const watch=watchSearches({exclude:current?.requestId,section:section.current!,onRow,onError,onHistory:()=>setEntries(readSavedWorldSearches())});
    watcher.current=watch;
    return watch.stop;
  },[current?.requestId]);
  async function refresh(item:SearchAccess){
    const id=item.requestId;
    setLoading(old=>({...old,[id]:true}));
    try{onRow(await worldSearchStatus(item));}
    catch(error){onError(error as Error,id);}
    finally{setLoading(old=>({...old,[id]:false}));watcher.current?.schedule();}
  }

  return <section ref={section} className="world-search-list" aria-labelledby="world-search-list-title">
    <div className="world-search-list-heading"><div><p className="eyebrow">Seguimiento de solicitudes</p><h2 id="world-search-list-title">Tus búsquedas</h2><p>Cada libro que nos pidas conserva su propio avance y enlace privado.</p></div><div className="world-search-list-actions"><a href="/#busqueda-mundial">Buscar otro libro →</a></div></div>
    {entries.length?<ol className="world-search-list-rows">{entries.map(item=>{
      const id=item.requestId,isCurrent=id===current?.requestId;
      const row=isCurrent&&currentRow?currentRow:item;
      const progress=Math.min(100,Math.max(0,row.progress||0));
      return <li key={id} className={isCurrent?'is-current':''}>
        <div className="world-search-list-row"><div><strong>{item.query}</strong><small>{row.status?labels[row.status]:'Pendiente de actualizar'}</small></div><span>{row.status?`${progress}%`:'—'}</span></div>
        <progress max="100" value={progress} aria-label={`Avance de ${item.query}`}/>
        <div className="world-search-list-actions"><a href={searchTrackingLink(item)} aria-current={isCurrent?'page':undefined}>Ver esta búsqueda ↗</a>
        {!isCurrent&&<button type="button" disabled={loading[id]} aria-label={`Actualizar ${item.query}`} onClick={()=>void refresh(item)}>{loading[id]?'Actualizando…':'Actualizar'}</button>}</div>
        {failed[id]&&<small role="alert">{failed[id]}</small>}
      </li>;
    })}</ol>:<p>Aún no hay búsquedas guardadas en este navegador. Cuando solicites una, aparecerá aquí.</p>}
    <p className="world-search-list-privacy">Mientras ves esta lista, revisamos hasta 10 búsquedas activas cada cinco minutos. Puedes actualizar cada solicitud por separado. Guarda su enlace privado para consultarla en otro dispositivo.</p>
  </section>;
}
