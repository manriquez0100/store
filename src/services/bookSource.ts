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
  return { id: 'other', label: 'Otras librerías' };
}
