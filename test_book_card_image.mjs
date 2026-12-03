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
const payment = load('./src/services/paymentInstructions.ts');
const source = load('./src/services/bookSource.ts', { URL });
const helpers = load('./src/services/ticketImage.ts', {}, { './paymentInstructions': payment });
let texts = [], canvas;
const context = { font: '', measureText: text => ({ width: text.length * 6 }), fillText(text, x, y) { texts.push({ text, x, y }); }, fillRect() {}, drawImage() {}, scale() {} };
const document = { fonts: { ready: Promise.resolve() }, createElement() {
  canvas = { width: 0, height: 0, getContext: () => context, toBlob: callback => callback(new Blob(['test'], { type: 'image/png' })) }; return canvas;
} };
const { createBookCardImage, shortSummary } = load('./src/services/bookCardImage.ts', { document }, { './paymentInstructions': payment, './bookSource': source, './ticketImage': { wrap: helpers.wrap, loadCover: async () => null } });
assert.equal(shortSummary('Descripción no disponible.'), '');
assert.equal(shortSummary('  '), '');
assert.equal(shortSummary('<p>Una novela &amp; una historia.</p>'), 'Una novela & una historia.');
assert.ok(shortSummary('Una historia inolvidable. '.repeat(40)).length <= 220);
assert.ok(shortSummary('Una historia inolvidable. '.repeat(40)).endsWith('…'));
const book = { id: 'a', title: 'Calígula', author: 'Maria Grazia Siliato', price: 849.9, delivery: '11 a 15 días', description: 'Una novela histórica.', source: 'abebooks' };
const image = await createBookCardImage(book);
assert.equal(image.blob.type, 'image/png');
assert.equal(image.missingCover, true);
for (const text of ['Calígula', 'Maria Grazia Siliato', '$849.90', 'Una novela histórica.', 'Llegada estimada: 11 a 15 días']) assert.ok(texts.some(line => line.text === text), text);
assert.ok(!texts.some(line => line.text.includes('4152') || line.text === 'AbeBooks'), 'book cards omit deposit details and provider labels');
texts = [];
await createBookCardImage({ ...book, priceIncludesShipping: false, description: 'Descripción no disponible.' });
assert.ok(texts.some(line => line.text === 'PRECIO ESTIMADO · MXN'));
assert.ok(!texts.some(line => line.text === 'SOBRE ESTE LIBRO'));
assert.ok(Math.max(...texts.map(line => line.y)) < canvas.height / 2);
console.log('Book card PNG checks passed: cover fallback, exact price, arrival, concise optional summary and pending shipping.');
