import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, { exports, URL, require: name => dependencies[name] ?? require(name) });
  return exports;
}
const money = load('./src/services/money.ts');
const delivery=load('./src/services/delivery.ts');
const source = load('./src/services/bookSource.ts');
const readiness=load('./src/services/purchaseReadiness.ts',{'./money':money,'./delivery':delivery,'./bookSource':source});
const payment = load('./src/services/paymentInstructions.ts', { './money': money, './delivery':delivery, './purchaseReadiness':readiness });
const ticketImage = load('./src/services/ticketImage.ts', { './paymentInstructions': payment, './coverProxy':{coverProxyUrl:async()=>null} });
const shelf=load('./src/services/readingShelf.ts',{'./promotionPrice':{}});
const trust=load('./src/Trust.tsx',{'./trust.css':{},'./services/readingShelf':shelf,'./services/paymentInstructions':payment,'./services/money':money,'./services/bookSource':source});
const { OxxoTicket } = load('./src/OxxoTicket.tsx', { './Trust':trust, './services/paymentInstructions': payment, './services/bookSource': source, './services/ticketImage': ticketImage, './services/delivery':delivery, './services/cardDownload':{browserDownload(){}} });
const book = { id: 'test-book', title: 'El pájaro espino', author: 'Colleen McCullough', price: 849.9, stock:1, priceIncludesShipping:true,
  delivery: '10 a 14 días hábiles', imageUrl: 'https://example.test/book.jpg' };
assert.equal(payment.OXXO_DEPOSIT_NUMBER, '4152314360776135');
assert.equal(payment.OXXO_DEPOSIT_DISPLAY.replaceAll(' ', ''), payment.OXXO_DEPOSIT_NUMBER);
assert.equal(payment.paymentAmount(book), '$849.90');
assert.equal(payment.paymentAmount({ ...book, price: 1390.02 }), '$1,390.02');
for (const price of [0, -10, NaN, Infinity]) assert.equal(payment.paymentAmount({ ...book, price }), null);
assert.equal(payment.paymentAmount({ ...book, priceIncludesShipping: false }), null);
const buscalibre={...book,source:'buscalibre',price:539,priceIncludesShipping:undefined};
assert.equal(readiness.purchaseReadiness(buscalibre).ready,true,'BuscaLibre prices include the shipping allowance even on legacy records');
assert.equal(payment.paymentAmount(buscalibre),'$539');
assert.equal(payment.paymentAmount({...buscalibre,priceIncludesShipping:false}),'$539');
assert.equal(readiness.purchaseReadiness({...buscalibre,delivery:'Fecha de llegada por confirmar'}).action,'Confirmar fecha de llegada');
const mercadoLibre={...book,id:'dba6016e553cb9d4ef7faf7c',source:'mercadolibre',price:999,
  priceIncludesShipping:undefined,delivery:'Llega el sábado Más detalles y formas de entrega'};
assert.equal(readiness.purchaseReadiness(mercadoLibre).ready,true,'Mercado Libre legacy records keep payment methods available');
assert.equal(readiness.purchaseReadiness(mercadoLibre).arrival,'Por confirmar con la librería');
assert.equal(payment.paymentAmount(mercadoLibre),'$999');
assert.equal(payment.paymentAmount({...mercadoLibre,priceIncludesShipping:false}),null,'explicitly unquoted shipping still blocks payment');
assert.equal(payment.paymentAmount({...mercadoLibre,stock:0}),null,'an unavailable copy still blocks payment');
const mundo={...book,id:'a20917e25f062f1a54ec33a8',title:'Mundo sin dioses 2. La razón y la ira',source:'gandhi',price:449,delivery:'Fecha de llegada por confirmar',priceIncludesShipping:false};
assert.equal(readiness.purchaseReadiness(mundo).ready,true);
assert.equal(payment.paymentAmount(mundo),'$449');
const dante={...mundo,id:'cc830529730d303a73148626',title:'LA DIVINA COMEDIA',price:289};
assert.equal(payment.paymentAmount(dante),'$289');
assert.equal(payment.paymentAmount({...dante,stock:0}),null);
assert.equal(payment.paymentAmount({...dante,price:0}),null);
const danteTicket=renderToStaticMarkup(createElement(OxxoTicket,{book:dante,onClose(){}}));
assert.ok(danteTicket.includes('$289')&&danteTicket.includes(payment.OXXO_DEPOSIT_DISPLAY));
assert.ok(danteTicket.includes('gastos de envío por confirmar')&&!danteTicket.includes('El envío está incluido.'));
const danteReview=renderToStaticMarkup(createElement(trust.Review,{books:[dante]}));
assert.ok(danteReview.includes('Total $289 MXN')&&danteReview.includes('por confirmar'));
assert.equal(payment.paymentAmount({...mundo,priceIncludesShipping:true,delivery:'10 días hábiles'}),'$449');
assert.equal(payment.paymentAmount({ ...book, source:'abebooks' }), null,'manual quotes never expose deposit instructions');
assert.equal(payment.estimatedArrival({ ...book, delivery: 'No disponible' }), 'Por confirmar con la librería');
assert.equal(payment.estimatedArrival({...book,deliveryBaseDate:'2026-12-10'}), 'Del 28 de diciembre de 2026 al 4 de enero de 2027');
const ticket = renderToStaticMarkup(createElement(OxxoTicket, { book, onClose() {} }));
assert.ok(ticket.includes('El pájaro espino'));
assert.match(ticket,/15 días naturales/);
const review=renderToStaticMarkup(createElement(trust.Review,{books:[{...book,quantity:2,edition:'2ª edición',year:'1998'}]}));
assert.match(review,/2ª edición · 1998/);
assert.ok(review.includes('$1,699.80')&&review.includes('required')&&review.includes('incluido'));
const buscalibreReview=renderToStaticMarkup(createElement(trust.Review,{books:[buscalibre]}));
assert.ok(buscalibreReview.includes('incluido en el total')&&!buscalibreReview.includes('por confirmar con la librería'));
assert.ok(ticket.includes('$849.90'));
assert.ok(ticket.includes('4152 3143 6077 6135'));
assert.ok(ticket.includes('No te pedimos tu tarjeta, NIP, CVV ni contraseñas'));
assert.ok(ticket.includes('https://example.test/book.jpg'));
assert.ok(!ticket.includes('<input'), 'payment instructions never collect banking credentials');
const pending = renderToStaticMarkup(createElement(OxxoTicket, { book: { ...book, priceIncludesShipping: false }, onClose() {} }));
assert.ok(pending.includes('Por confirmar'));
assert.ok(!pending.includes('4152 3143 6077 6135'), 'do not instruct a deposit while shipping is unquoted');
assert.ok(pending.includes('Confirmar total por WhatsApp'));
const secondBook = { ...book, id: 'second-book', title: 'Al este del paraíso', price: 1390.02, stock: 1 };
assert.equal(payment.paymentTotal([book, secondBook]), '$2,239.92');
assert.equal(payment.paymentTotal([{...book,quantity:2}]), payment.paymentAmount({...book,price:book.price*2}));
assert.equal(payment.paymentTotal([]), null);
assert.equal(payment.paymentTotal([book, { ...secondBook, stock: 0 }]), null);
const combined = renderToStaticMarkup(createElement(OxxoTicket, { books: [book, secondBook], onClose() {} }));
assert.ok(combined.includes('El pájaro espino') && combined.includes('Al este del paraíso'));
assert.equal((combined.match(/class="ticket-line"/g) || []).length, 2);
assert.ok(combined.includes('$2,239.92'));
assert.ok(combined.includes('Juan José Manrique Santos') && combined.includes('única cuenta autorizada'));
const mixed = renderToStaticMarkup(createElement(OxxoTicket, { books: [book, { ...secondBook, priceIncludesShipping: false }], onClose() {} }));
assert.ok(!mixed.includes('4152 3143 6077 6135'), 'one unquoted shipping cost blocks deposit instructions for the whole order');
assert.ok(mixed.includes('Confirmar total por WhatsApp'));
for (const [input, id] of [['Amazon', 'amazon'], ['buscalibre.com.mx', 'buscalibre'], ['AbeBooks', 'abebooks'], ['tobeiradeoza', 'tobeiradeoza'], ['tobeiredeoza', 'tobeiradeoza'], ['Mercado Libre', 'mercadolibre']]) {
  assert.equal(source.bookSource(input).id, id);
}
assert.equal(source.bookSource('https://www.abebooks.com/books-amazonas').id, 'abebooks');
assert.equal(source.bookSource('https://example.test/amazon-book').id, 'other');
for (const input of ['Gandhi', 'https://www.gandhi.com.mx/el-principito/p']) {
  assert.equal(source.bookSource(input).id, 'gandhi');
}
for (const input of ['Librero en Andanzas', 'libreroenandanzas', 'https://libreroenandanzas.com/products/historia']) {
  assert.equal(source.bookSource(input).id, 'libreroenandanzas');
}
console.log('OXXO ticket checks passed: exact cents, deposit number, arrival and unquoted shipping.');

assert.equal(money.formatMoney(499), '$499');
assert.equal(money.formatMoney(429), '$429');
assert.equal(money.formatMoney(849.9), '$849.90', 'historical exact amounts are not disguised');

const verifiedManual = {...book,source:'manual',delivery:'7 a 9 días naturales'};
assert.equal(readiness.purchaseReadiness(verifiedManual).arrival,'En 7 a 9 días naturales desde el registro del pedido');
assert.equal(readiness.purchaseReadiness({...verifiedManual,stock:0}).ready,false);
