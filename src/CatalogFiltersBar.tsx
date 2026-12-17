import type { CatalogFilters } from './services/catalogRepository';

export function CatalogFiltersBar({value,onChange}:{value:CatalogFilters;onChange:(next:CatalogFilters)=>void}){
  const update=(key:keyof CatalogFilters,next:string|boolean)=>onChange({...value,[key]:next||undefined});
  return <div className="catalog-filters" aria-label="Filtrar libros">
    <label>Idioma indicado<select value={value.language||''} onChange={e=>update('language',e.target.value)}><option value="">Todos</option><option value="es">Español</option><option value="en">Inglés</option></select></label>
    <label>Estado indicado<select value={value.condition||''} onChange={e=>update('condition',e.target.value)}><option value="">Todos</option><option value="new">Nuevo</option><option value="used">Usado</option></select></label>
    <label>Edición<select value={value.edition||''} onChange={e=>update('edition',e.target.value)}><option value="">Todas</option><option value="first">Primera edición indicada</option><option value="identified">Con edición indicada</option></select></label>
    <label className="catalog-filter-check"><input type="checkbox" checked={value.groupEditions!==false} onChange={e=>update('groupEditions',e.target.checked)}/> Agrupar ejemplares del mismo título</label>
    {(value.language||value.condition||value.edition)&&<button type="button" onClick={()=>onChange({groupEditions:value.groupEditions})}>Limpiar filtros</button>}
    <small>Los filtros usan solo datos indicados en las fichas; los libros sin ese dato no se atribuyen a una categoría.</small>
  </div>;
}
