import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, dependencies = {}) {
  const exports = {};
  const source = readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('import.meta.env', '{ VITE_FIREBASE_PROJECT_ID: "test" }');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(compiled, { exports, require: name => dependencies[name] });
  return exports;
}
const promotions=load('./src/services/promotionPrice.ts');
const delivery=load('./src/services/delivery.ts');
const bookSource=load('./src/services/bookSource.ts',{URL});
const money=load('./src/services/money.ts');
const readiness=load('./src/services/purchaseReadiness.ts',{'./delivery':delivery,'./bookSource':bookSource,'./money':money});
const cart = load('./src/services/guestCart.ts',{'./promotionPrice':promotions,'./delivery':delivery});
const checkout = load('./src/services/checkout.ts', { './delivery':delivery, './purchaseReadiness':readiness, './catalogRepository': { getCatalogBook() { throw Error('Unexpected network'); } } });
const a = { id: 'a', title: 'Libro A', author: 'Autora', price: 10.10, stock: 1, delivery:'10 días hábiles', priceIncludesShipping:true, imageUrl: 'https://example.test/a.webp', secret: 'do not persist' };
const b = { ...a, id: 'b', title: 'Libro B', price: 20.20, priceIncludesShipping: false };
const selection = cart.addCartBook(cart.addCartBook([], a), b);
assert.equal(selection.length, 2);
assert.equal(cart.addCartBook(selection, { ...a, price: 15 }).length, 2);
assert.equal(cart.addCartBook(selection, { ...a, price: 15 })[0].price, 15);
assert.equal(cart.addCartBook(selection, a)[0].quantity, 2);
assert.equal(cart.parseCart(JSON.stringify([{...a,quantity:3}]))[0].quantity,3);
assert.ok(!JSON.stringify(selection).includes('do not persist'));
const restored = cart.parseCart(JSON.stringify(selection));
assert.equal(restored.length, 2);
assert.equal(restored[1].priceIncludesShipping, false);
assert.equal(cart.parseCart('broken JSON').length, 0);
assert.equal(cart.parseCart('{"id":"a"}').length, 0);
assert.equal(cart.parseCart(JSON.stringify([a, a, null, {}, { id: 'bad/path', title: 'Bad' }])).length, 1);
assert.equal(cart.cartBook({ ...a, price: NaN }).price, 0);
assert.equal(cart.cartBook({ ...a, imageUrl: 'javascript:alert(1)' }).imageUrl, '');
const fresh = await checkout.refreshCheckoutBooks(selection, async id => ({ ...a, id, price: id === 'a' ? 99.90 : 22.20 }));
assert.equal(Object.keys(fresh.problems).length, 0);
assert.equal(fresh.books[0].price, 99.90, 'checkout uses live prices rather than local snapshots');
const quote=await checkout.refreshCheckoutBooks([a],async()=>({...a,source:'patricksrarebooks'}));
assert.ok(quote.problems.a?.includes('requiere verificar existencia'),'specialist books require a manual quote before checkout');
const mundo={...a,id:'a20917e25f062f1a54ec33a8',title:'Mundo sin dioses 2. La razón y la ira',price:449,source:'gandhi',delivery:'Fecha de llegada por confirmar',priceIncludesShipping:false};
assert.equal(readiness.purchaseReadiness(mundo).action,'Confirmar envío y fecha');
assert.equal(readiness.purchaseReadiness(mundo).ready,false);
const unquoted=await checkout.refreshCheckoutBooks([mundo],async()=>mundo);
assert.match(unquoted.problems[mundo.id],/costo de envío, la fecha de llegada/);
const unavailable = await checkout.refreshCheckoutBooks(selection, async id => {
  if (id === 'a') throw Error('404');
  return { ...b, stock: 0 };
});
assert.equal(Object.keys(unavailable.problems).length, 2, 'missing and sold-out books block checkout');
let active = 0, peak = 0, reads = 0;
await checkout.refreshCheckoutBooks(Array.from({ length: 11 }, (_, i) => ({ ...a, id: String(i) })), async id => {
  reads++; active++; peak = Math.max(peak, active); await Promise.resolve(); active--; return { ...a, id };
});
assert.equal(reads, 11);
assert.ok(peak <= 4);
console.log('Guest cart checks passed: persistence, deduplication, fresh checkout, missing books and bounded reads.');
