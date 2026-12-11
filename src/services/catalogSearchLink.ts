export const normalizeCatalogQuery = (value: string) => value.trim().slice(0, 200).trimEnd();

export function readCatalogQuery(search: string) {
  return normalizeCatalogQuery(new URLSearchParams(search).get('buscar') ?? '');
}

export function catalogSearchPath(value: string) {
  const query = normalizeCatalogQuery(value);
  return query ? `/?${new URLSearchParams({ buscar: query })}` : '/';
}
