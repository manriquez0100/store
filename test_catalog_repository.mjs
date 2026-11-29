import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const normalizeSearch = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const source = readFileSync(new URL('./src/services/catalogRepository.ts', import.meta.url), 'utf8')
  .replaceAll('import.meta.env', JSON.stringify({ VITE_FIREBASE_PROJECT_ID: 'test', VITE_CATALOG_SOURCE: 'firebase' }));
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const field = value => typeof value === 'string' ? { stringValue: value }
  : typeof value === 'number' ? { integerValue: String(value) }
    : Array.isArray(value) ? { arrayValue: { values: value.map(field) } }
      : { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, value]) => [key, field(value)])) } };
const document = value => ({ fields: field(value).mapValue.fields });
const ids = Array.from({ length: 45 }, (_, index) => index.toString(16).padStart(24, '0'));
const buckets = { a: {}, b: {} };
let clock = Date.now();
class ClockDate extends Date { static now() { return clock; } }
const manifest = { schemaVersion: 1, total: 45, categories: ['Libros'], buckets: ['a', 'b'], revision: 'v1' };
ids.forEach((id, index) => { buckets[index < 23 ? 'a' : 'b'][id] = { title: `libro ${index}`, text: `libro ${index} educacion mexico`, category: 'Libros' }; });
let calls = [];
let stored = null;
const storage = { getItem: () => stored, setItem: (key, value) => { stored = value; } };
async function fetch(url, options) {
  assert.ok(url.startsWith('https://firestore.googleapis.com/'), 'the static shop must never contact localhost');
  assert.equal(options.cache, 'no-store', 'search requests must not use the HTTP cache');
  calls.push({ url, options });
  let value;
  if (url.endsWith('/manifest')) value = document(manifest);
  else if (Object.hasOwn(buckets, url.split('/').at(-1))) value = document({ entries: buckets[url.split('/').at(-1)] });
  else if (url.endsWith(':runQuery')) {
    const query = JSON.parse(options.body).structuredQuery;
    assert.ok(!('offset' in query));
    const selected = query.where.fieldFilter.value.arrayValue.values.map(value => value.referenceValue.split('/').at(-1));
    assert.ok(selected.length <= 20);
    value = selected.map(id => ({ document: { name: `books/${id}`, ...document({ title: id === 'new-book' ? 'El pájaro espino' : `Libro ${ids.indexOf(id)}`, price: 200 }) } }));
  } else value = { name: `books/${url.split('/').at(-1)}`, ...document({ title: 'Detalle', price: 200 }) };
  return { ok: true, json: async () => value };
}
function repository() {
  const exports = {};
  vm.runInNewContext(compiled, { exports, Date: ClockDate, URLSearchParams, AbortSignal, fetch, localStorage: storage,
    require: name => name.includes('mockBooks') ? { mockBooks: [] } : { normalizeSearch, matchesBook: () => true } });
  return exports;
}
const repo = repository();
const [first, same] = await Promise.all([repo.getCatalogPage(1), repo.getCatalogPage(1)]);
assert.equal(first.books.length, 20);
assert.equal(same.books[0].id, first.books[0].id);
assert.equal(calls.length, 4, 'one manifest, two buckets, one page query, including concurrent callers');
const second = await repo.getCatalogPage(2);
const third = await repo.getCatalogPage(3);
assert.equal(second.books.length, 20);
assert.equal(third.books.length, 5);
assert.equal(new Set([...first.books, ...second.books, ...third.books].map(book => book.id)).size, 45);
await repo.getCatalogPage(1);
assert.equal(calls.length, 6, 'revisiting a cached page performs no reads');
const filtered = await repo.getCatalogPage(1, 'educación mexico 44');
assert.equal(filtered.total, 1);
assert.equal(filtered.books[0].title, 'Libro 44');
const beforeRepeatedSearch = calls.length;
await repo.getCatalogPage(1, 'educación mexico 44');
assert.equal(calls.length - beforeRepeatedSearch, 4, 'every repeated search reads manifest, both buckets and matching book from Firebase');
const beforeRefresh = calls.length;
await repo.getCatalogPage(1, '', 0, true);
assert.equal(calls.length - beforeRefresh, 2, 'refresh reads manifest and current page; unchanged buckets are reused');
const beforeRestart = calls.length;
await repository().getCatalogPage(2);
assert.equal(calls.length - beforeRestart, 1, 'persistent directory survives a browser reload');
assert.equal(calls.at(-1).url.endsWith(':runQuery'), true);
const miss = await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(miss.total, 0);
const beforeInsertion = calls.length;
await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(calls.length - beforeInsertion, 3, 'empty searches also check manifest and buckets in Firebase every time');
buckets.a2 = { ...buckets.a, 'new-book': { title: 'el pajaro espino', text: 'el pajaro espino colleen mccullough', category: 'Libros' } };
manifest.buckets = ['a2', 'b'];
manifest.total = 46;
manifest.revision = 'v2';
const beforeNewBookSearch = calls.length;
const inserted = await repo.getCatalogPage(1, 'El pájaro espino');
assert.equal(inserted.total, 1, 'a newly indexed book replaces a cached empty result');
assert.equal(inserted.books[0].title, 'El pájaro espino');
assert.equal(calls.length - beforeNewBookSearch, 4, 'a new insertion is found immediately without waiting for cache expiry');
console.log('Catalog REST pagination/search/cache checks passed. No backend calls or offset reads.');
