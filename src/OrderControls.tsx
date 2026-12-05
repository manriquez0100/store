import type { CatalogOrder } from './services/catalogRepository';

const options: { value: CatalogOrder; label: string; symbol: string }[] = [
  { value: 'relevance', label: 'Relevancia', symbol: '✦' },
  { value: 'price-asc', label: 'Menor precio', symbol: '↓' },
  { value: 'price-desc', label: 'Mayor precio', symbol: '↑' },
];

export function OrderControls({ value, onChange }: { value: CatalogOrder; onChange: (value: CatalogOrder) => void }) {
  return <div className="catalog-sort">
    <span id="catalog-sort-label">Ordenar por</span>
    <div className="sort-segments" role="group" aria-labelledby="catalog-sort-label">
      {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
        onClick={() => onChange(option.value)}><span aria-hidden="true">{option.symbol}</span>{option.label}</button>)}
    </div>
  </div>;
}
