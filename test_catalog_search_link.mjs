import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('./src/services/catalogSearchLink.ts', import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, URLSearchParams });
const { catalogSearchPath, readCatalogQuery } = exports;
const title = '  Póquer GTO & estrategia #1 + más %  ';
const shared = new URL(catalogSearchPath(title), 'https://example.com');
assert.equal(shared.pathname, '/');
assert.equal(shared.hash, '');
assert.equal(readCatalogQuery(shared.search), title.trim());
assert.equal(catalogSearchPath('   '), '/');
assert.equal(readCatalogQuery('?pedido=123'), '');
assert.equal(readCatalogQuery('?buscar=' + 'a'.repeat(300)).length, 200);
console.log('Catalog search links passed');
