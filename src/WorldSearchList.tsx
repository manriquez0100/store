import {useEffect,useRef,useState} from 'react';
import {readSavedWorldSearches,saveWorldSearchAccess,searchTrackingLink,worldSearchStatus} from './services/worldSearch';
import type {SavedWorldSearch,SearchAccess,WorldSearch} from './services/worldSearch';

const labels:Record<WorldSearch['status'],string>={
  pendiente:'En espera',iniciando:'Preparando',en_proceso:'Buscando',terminado:'Terminada',
  revision:'Sin ejemplares confirmados',error:'Requiere atención',cancelado:'Cancelada',
};
const active=(row?:WorldSearch)=>!row||['pendiente','iniciando','en_proceso','revision'].includes(row.status);

export function WorldSearchList({current,currentRow}:{current?:SearchAccess;currentRow?:WorldSearch|null}){
  const [entries,setEntries]=useState<SavedWorldSearch[]>(readSavedWorldSearches);
  const [statuses,setStatuses]=useState<Record<string,WorldSearch>>({});
  const [loading,setLoading]=useState(false);
  const [failed,setFailed]=useState<string[]>([]);
  const statusesRef=useRef(statuses);statusesRef.current=statuses;

  useEffect(()=>{
    if(!current||!currentRow?.query)return;
    saveWorldSearchAccess({...current,query:currentRow.query});
    const next=readSavedWorldSearches();
    setEntries(previous=>previous.length===next.length&&previous.every((item,index)=>item.requestId===next[index].requestId&&item.query===next[index].query)?previous:next);
  },[current?.requestId,currentRow?.query]);

  useEffect(()=>{
    let live=true;
    async function refresh(onlyActive=false){
      if(document.visibilityState==='hidden')return;
      const pending=entries.filter(item=>item.requestId!==current?.requestId&&(!onlyActive||active(statusesRef.current[item.requestId])));
      if(!pending.length)return;
      setLoading(true);
      const errors:string[]=[];
      for(let index=0;index<pending.length;index+=5){
        const batch=pending.slice(index,index+5);
        const results=await Promise.allSettled(batch.map(item=>worldSearchStatus(item)));
        if(!live)return;
        const next:Record<string,WorldSearch>={};
        results.forEach((result,offset)=>{if(result.status==='fulfilled')next[batch[offset].requestId]=result.value;else errors.push(batch[offset].requestId);});
        setStatuses(previous=>({...previous,...next}));
      }
      if(live){setFailed(errors);setLoading(false);}
    }
    void refresh();
    const timer=setInterval(()=>void refresh(true),10*60*1000);
    const onVisible=()=>{if(document.visibilityState==='visible')void refresh(true);};
    document.addEventListener('visibilitychange',onVisible);
    return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[entries,current?.requestId]);

  async function refreshNow(){
    if(loading)return;
    const pending=entries.filter(item=>item.requestId!==current?.requestId);
    setLoading(true);
    const errors:string[]=[];
    for(let index=0;index<pending.length;index+=5){
      const batch=pending.slice(index,index+5);
      const results=await Promise.allSettled(batch.map(item=>worldSearchStatus(item)));
      const next:Record<string,WorldSearch>={};
      results.forEach((result,offset)=>{if(result.status==='fulfilled')next[batch[offset].requestId]=result.value;else errors.push(batch[offset].requestId);});
      setStatuses(previous=>({...previous,...next}));
    }
    setFailed(errors);setLoading(false);
  }

  return <section className="world-search-list" aria-labelledby="world-search-list-title">
    <div className="world-search-list-heading"><div><p className="eyebrow">Seguimiento de solicitudes</p><h2 id="world-search-list-title">Tus búsquedas</h2><p>Cada libro que nos pidas conserva su propio avance y enlace privado.</p></div><div className="world-search-list-actions"><a href="/#busqueda-mundial">Buscar otro libro →</a>{entries.length>1&&<button type="button" disabled={loading} onClick={()=>void refreshNow()}>{loading?'Actualizando…':'Actualizar avances'}</button>}</div></div>
    {entries.length?<ol className="world-search-list-rows">{entries.map(item=>{
      const row=item.requestId===current?.requestId?currentRow||statuses[item.requestId]:statuses[item.requestId];
      const progress=Math.min(100,Math.max(0,row?.progress||0));
      return <li key={item.requestId} className={item.requestId===current?.requestId?'is-current':''}><div className="world-search-list-row"><div><strong>{item.query}</strong><small>{row?labels[row.status]:failed.includes(item.requestId)?'No pudimos actualizarla':'Consultando avance…'}</small></div><span>{row?`${progress}%`:'—'}</span></div><progress max="100" value={progress} aria-label={`Avance de ${item.query}`}/><a href={searchTrackingLink(item)} aria-current={item.requestId===current?.requestId?'page':undefined}>Ver esta búsqueda ↗</a></li>;
    })}</ol>:<p>Aún no hay búsquedas guardadas en este navegador. Cuando solicites una, aparecerá aquí.</p>}
    <p className="world-search-list-privacy">Las otras solicitudes activas se actualizan cada 10 minutos mientras esta página está abierta; también puedes pulsar «Actualizar avances». Esta lista se guarda solo en este navegador. Para verla en otro dispositivo, abre el enlace privado de cada búsqueda.</p>
  </section>;
}
