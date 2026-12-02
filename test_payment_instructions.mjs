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
  vm.runInNewContext(code, { exports, require: name => dependencies[name] ?? require(name) });
  return exports;
}
const payment = load('./src/services/paymentInstructions.ts');
const { OxxoTicket } = load('./src/OxxoTicket.tsx', { './services/paymentInstructions': payment });
const book = { id: 'test-book', title: 'El pájaro espino', author: 'Colleen McCullough', price: 849.9,
  delivery: '10 a 14 días hábiles', imageUrl: 'https://example.test/book.jpg' };
assert.equal(payment.OXXO_DEPOSIT_NUMBER, '4152314360776135');
assert.equal(payment.OXXO_DEPOSIT_DISPLAY.replaceAll(' ', ''), payment.OXXO_DEPOSIT_NUMBER);
assert.equal(payment.paymentAmount(book), '$849.90');
assert.equal(payment.paymentAmount({ ...book, price: 1390.02 }), '$1,390.02');
for (const price of [0, -10, NaN, Infinity]) assert.equal(payment.paymentAmount({ ...book, price }), null);
assert.equal(payment.paymentAmount({ ...book, priceIncludesShipping: false }), null);
assert.equal(payment.estimatedArrival({ ...book, delivery: 'No disponible' }), 'Por confirmar con la librería');
assert.equal(payment.estimatedArrival(book), book.delivery);
const ticket = renderToStaticMarkup(createElement(OxxoTicket, { book, onClose() {} }));
assert.ok(ticket.includes('El pájaro espino'));
assert.ok(ticket.includes('$849.90'));
assert.ok(ticket.includes('4152 3143 6077 6135'));
assert.ok(ticket.includes('No te pedimos tu tarjeta, NIP, CVV ni contraseñas'));
assert.ok(ticket.includes('https://example.test/book.jpg'));
assert.ok(!ticket.includes('<input'), 'payment instructions never collect banking credentials');
const pending = renderToStaticMarkup(createElement(OxxoTicket, { book: { ...book, priceIncludesShipping: false }, onClose() {} }));
assert.ok(pending.includes('Por confirmar'));
assert.ok(!pending.includes('4152 3143 6077 6135'), 'do not instruct a deposit while shipping is unquoted');
assert.ok(pending.includes('Confirmar total por WhatsApp'));
console.log('OXXO ticket checks passed: exact cents, deposit number, arrival and unquoted shipping.');
