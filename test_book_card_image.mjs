import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, globals = {}, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, ...globals, require: name => dependencies[name] });
  return exports;
}
const money=load('./src/services/money.ts');
const promotion=load('./src/services/promotionPrice.ts');
const delivery=load('./src/services/delivery.ts');
const source = load('./src/services/bookSource.ts', { URL });
const payment = load('./src/services/paymentInstructions.ts',{}, {'./money':money,'./delivery':delivery,'./bookSource':source});
const helpers = load('./src/services/ticketImage.ts', {}, { './paymentInstructions': payment, './coverProxy':{coverProxyUrl:async()=>null} });
let texts = [], canvas;
const context = { font: '', measureText: text => ({ width: text.length * 6 }), fillText(text, x, y) { texts.push({ text, x, y }); }, fillRect() {}, drawImage() {}, scale() {} };
const document = { fonts: { ready: Promise.resolve() }, createElement() {
  canvas = { width: 0, height: 0, getContext: () => context, toBlob: callback => callback(new Blob(['test'], { type: 'image/png' })) }; return canvas;
} };
const { createBookCardImage, shortSummary } = load('./src/services/bookCardImage.ts', { document, Blob }, { './promotionPrice':promotion, './money':money, './paymentInstructions': payment, './bookSource': source, './ticketImage': { wrap: helpers.wrap, loadCover: async () => ({naturalWidth:600,naturalHeight:900}) } });
assert.equal(shortSummary('Descripción no disponible.'), '');
assert.equal(shortSummary('  '), '');
assert.equal(shortSummary('<p>Una novela &amp; una historia.</p>'), 'Una novela & una historia.');
assert.ok(shortSummary('Una historia inolvidable. '.repeat(40)).length <= 220);
assert.ok(shortSummary('Una historia inolvidable. '.repeat(40)).endsWith('…'));
const book = { id: 'a', title: 'Calígula', author: 'Maria Grazia Siliato', price: 849.9, delivery: '11 a 15 días', deliveryBaseDate:'2026-12-10', description: 'Una novela histórica.', source: 'abebooks' };
const image = await createBookCardImage(book);
assert.equal(image.blob.type, 'image/png');
assert.equal(image.missingCover, false);
for (const text of ['Calígula', 'Maria Grazia Siliato', '$849.90', 'Una novela histórica.', 'Llegada estimada: Del 21 de diciembre de 2026 al 25 de diciembre de 2026']) assert.ok(texts.some(line => line.text === text), text);
assert.ok(!texts.some(line => line.text.includes('4152') || line.text === 'AbeBooks'), 'book cards omit deposit details and provider labels');
texts = [];
await createBookCardImage({ ...book, priceIncludesShipping: false, description: 'Descripción no disponible.' });
assert.ok(texts.some(line => line.text === 'REFERENCIA ESTIMADA · MXN'));
assert.ok(!texts.some(line => line.text === 'SOBRE ESTE LIBRO'));
texts=[];
await createBookCardImage({...book,source:'buscalibre',price:539,priceIncludesShipping:undefined});
assert.ok(texts.some(line=>line.text==='PRECIO · MXN'));
assert.ok(!texts.some(line=>line.text==='Confirma disponibilidad y precio total con envío antes de pagar.'));
assert.ok(Math.max(...texts.map(line => line.y)) < canvas.height / 3);
console.log('Book card PNG checks passed: cover fallback, exact price, arrival, concise optional summary and pending shipping.');

texts=[];
const now=Date.now();
const offer={...book,source:'buscalibre',price:699,supplierListPrice:1000,supplierOfferPrice:699,supplierOfferStartedAt:new Date(now-60000).toISOString(),supplierOfferExpiresAt:new Date(now+5*86400000).toISOString()};
await createBookCardImage(offer);
assert.ok(texts.some(t=>t.text==='30% DE DESCUENTO'));
assert.ok(texts.some(t=>t.text==='$1,000'));
assert.ok(texts.some(t=>t.text==='$699'));
assert.ok(texts.some(t=>t.text.includes('promoción finaliza')),'shared PNG includes an absolute deadline');
texts=[];
await createBookCardImage({...offer,supplierOfferExpiresAt:new Date(now-1).toISOString()});
assert.ok(!texts.some(t=>/DESCUENTO|promoción finaliza|referencia/.test(t.text)));
console.log('PNG: genuine discount, reference, final marked-up price and fixed deadline; expired offers omitted.');
for(const source of ['amazon','mercadolibre','valhalla']){
  texts=[];
  const own={...book,source,price:700,retailOfferPrice:700,retailRegularPrice:800,retailOfferStartedAt:new Date(now-60000).toISOString(),retailOfferExpiresAt:new Date(now+7*86400000).toISOString()};
  await createBookCardImage(own);
  for(const value of ['$700','$800','Precio regular','12% DE DESCUENTO'])assert.ok(texts.some(t=>t.text===value),value);
  assert.ok(texts.some(t=>t.text.includes('promoción finaliza')));
  texts=[];
  await createBookCardImage({...own,retailOfferExpiresAt:new Date(now-1).toISOString()});
  assert.ok(texts.some(t=>t.text==='$800'));
  assert.ok(!texts.some(t=>/DESCUENTO|promoción finaliza|Precio regular/.test(t.text)));
}
console.log('PNG Amazon/Mercado Libre: precio regular basado en costo, venta con margen, fecha y vuelta al precio regular.');
texts=[];
await createBookCardImage({...book,source:'amazon',price:700,retailOfferPrice:700,retailRegularPrice:705,retailOfferStartedAt:new Date(now-60000).toISOString(),retailOfferExpiresAt:new Date(now+7*86400000).toISOString()});
assert.ok(texts.some(t=>t.text==='<1% DE DESCUENTO'));
