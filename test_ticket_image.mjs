import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, globals = {}, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, ...globals, require: name => dependencies[name] });
  return exports;
}
const money=load('./src/services/money.ts');
const delivery=load('./src/services/delivery.ts');
const source=load('./src/services/bookSource.ts',{URL});
const readiness=load('./src/services/purchaseReadiness.ts',{}, {'./money':money,'./delivery':delivery,'./bookSource':source});
const payment = load('./src/services/paymentInstructions.ts',{}, {'./money':money,'./delivery':delivery,'./purchaseReadiness':readiness});
let texts = [], canvas, scale = 1;
const context = {
  font: '', fillStyle: '', textBaseline: '',
  measureText: text => ({ width: text.length * 6 }),
  fillText(text, x, y) { texts.push({ text, x, y }); },
  beginPath() {}, roundRect() {}, fill() {}, fillRect() {}, drawImage() {},
  scale(value) { scale = value; },
};
const document = { baseURI:'https://store.example/', fonts: { ready: Promise.resolve() }, createElement() {
  canvas = { width: 0, height: 0, getContext: () => context, toBlob: callback => callback(new Blob(['png-test'], { type: 'image/png' })) };
  return canvas;
} };
const { createTicketImage } = load('./src/services/ticketImage.ts', { document, Blob, URL, AbortSignal, fetch: async () => { throw Error('CORS'); } }, { './paymentInstructions': payment, './coverProxy':{coverProxyUrl:async()=>null} });
const book = { id: 'a', title: 'Libro A', author: 'Autora', price: 849.9, stock: 1, priceIncludesShipping:true, delivery: '10 días', imageUrl: 'https://example.test/blocked.jpg' };
const result = await createTicketImage([book, { ...book, id: 'b', title: 'Libro B', price: 1390.02 }]);
assert.equal(result.blob.type, 'image/png');
assert.equal(result.missingCovers, 2);
assert.ok(texts.some(item => item.text === '$2,239.92'));
assert.ok(texts.some(item => item.text.includes('Juan José Manrique Santos')));
assert.ok(texts.some(item => item.text === payment.OXXO_DEPOSIT_DISPLAY));
assert.ok(texts.some(item => item.text.includes('única cuenta autorizada')));
texts = [];
await createTicketImage([book, { ...book, id: 'b', priceIncludesShipping: false }]);
assert.ok(!texts.some(item => item.text === payment.OXXO_DEPOSIT_DISPLAY), 'pending shipping must not export bank instructions');
assert.ok(texts.some(item => item.text === 'Por confirmar'));
texts = [];
await createTicketImage([{...book, source:'gandhi',price:289,priceIncludesShipping:false,delivery:'Fecha de llegada por confirmar'}]);
assert.ok(texts.some(item=>item.text === '$289'));
assert.ok(texts.some(item=>item.text.includes('Gastos de envío por confirmar')));
assert.ok(texts.some(item=>item.text === payment.OXXO_DEPOSIT_DISPLAY));
texts = [];
await createTicketImage(Array.from({ length: 200 }, (_, index) => ({ ...book, id: String(index), title: `Título ${index}`, imageUrl: '' })));
assert.equal(texts.filter(item => item.text.startsWith('Título ')).length, 200, 'include every selected book');
assert.ok(canvas.height <= 16001 && canvas.width * canvas.height <= 12_020_000);
assert.ok(Math.max(...texts.map(item => item.y)) < canvas.height / scale, 'the image must include the entire footer');
await assert.rejects(createTicketImage([]));
console.log('Ticket PNG checks passed: complete rows, exact totals, CORS fallback, bank guard and large-ticket bounds.');
