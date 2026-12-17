import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(name, require) {
  const exports = {};
  const source = readFileSync(new URL('./src/services/'+name+'.ts', import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  vm.runInNewContext(outputText, {exports,require});
  return exports;
}
const pricing = load('promotionPrice');
const {homeShelves,bibliographicText,thematicShelves} = load('readingShelf', path => {
  assert.equal(path, './promotionPrice');
  return pricing;
});
const now = Date.parse('2026-12-13T16:00:00Z');
const sale = {
  retailRegularPrice: 849, retailOfferPrice: 599,
  retailOfferStartedAt: '2026-12-10T16:00:00Z', retailOfferExpiresAt: '2026-12-17T16:00:00Z',
};
const books = Object.freeze(Array.from({length:20},(_,i)=>Object.freeze({
  id: String(i), title:'Título '+i, author:'Autor', price:599,
  imageUrl: i > 0 ? 'ejemplo.jpg' : undefined, ...(i >= 3 && i < 8 ? sale : {}),
})));
const {picks,offers}=homeShelves(books,now);
assert.equal(picks.length,16);
assert.equal(offers.length,4);
assert.ok(picks.slice(0,-1).every(b=>b.imageUrl));
assert.ok(offers.every(b=>pricing.supplierOfferDetails(b,now)));
assert.equal(new Set([...picks,...offers].map(b=>b.id)).size,20);
assert.equal(homeShelves(books,Date.parse(sale.retailOfferExpiresAt)).offers.length,0);
assert.equal(homeShelves(books.slice(3,5),now).picks.length,1);
assert.equal(homeShelves(books.slice(3,5),now).offers.length,1);
assert.equal(homeShelves([],now).offers.length,0);
for (const v of ['Autor no disponible',' No disponible.',undefined]) assert.equal(bibliographicText(v),'');
assert.equal(bibliographicText('  Tapa dura  '),'Tapa dura');
const themed=thematicShelves(picks,now);
assert.equal(themed.length,2);
assert.equal(themed.flatMap(shelf=>shelf.books).length,picks.length);
console.log('Portada verificada: estantes distintos, prioridad de portadas, vigencia y datos bibliográficos.');
