export function bookSource(value?: string) {
  let raw = value ?? '';
  if (/^https?:\/\//i.test(raw)) {
    try { raw = new URL(raw).hostname; } catch { raw = ''; }
  }
  const source = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (source.includes('amazon')) return { id: 'amazon', label: 'Amazon' };
  if (source.includes('buscalibre')) return { id: 'buscalibre', label: 'BuscaLibre' };
  if (source.includes('abebooks')) return { id: 'abebooks', label: 'AbeBooks' };
  if (source.includes('tobeira') || source.includes('tobeire')) return { id: 'tobeiradeoza', label: 'Tobeira de Oza' };
  if (source.includes('mercadolibre')) return { id: 'mercadolibre', label: 'Mercado Libre' };
  if (source.includes('gandhi')) return { id: 'gandhi', label: 'Gandhi' };
  if (source.includes('libreroenandanzas')) return { id: 'libreroenandanzas', label: 'Librero en Andanzas' };
  if (source.includes('barnesandnoble')) return { id: 'barnesandnoble', label: 'Barnes & Noble' };
  if (source.includes('patricksrarebooks')) return { id: 'patricksrarebooks', label: "Patrick’s Rare Books" };
  if (source.includes('valhalla')) return { id: 'valhalla', label: 'Librería Valhalla' };
  return { id: 'other', label: 'Otras librerías' };
}
export function requiresManualQuote(source?:string):boolean{
  return ['abebooks','tobeiradeoza','patricksrarebooks','barnesandnoble'].includes(bookSource(source).id);
}

// BuscaLibre sale prices already include the store's shipping allowance in the markup.
// Older records predate the explicit Firestore flag, so source is the authority here.
export function shippingIncludedInPrice(source?:string, flag?:boolean):boolean{
  return bookSource(source).id==='buscalibre'||flag===true;
}

// Andanzas and unknown sources follow the stores prioritized by the librería.
const searchSources = ['buscalibre', 'amazon', 'mercadolibre', 'abebooks', 'gandhi', 'tobeiradeoza', 'libreroenandanzas', 'valhalla'];
export function bookSourcePriority(value?: string): number {
  const position = searchSources.indexOf(bookSource(value).id);
  return position < 0 ? searchSources.length : position;
}
