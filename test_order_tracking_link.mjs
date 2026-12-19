import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('./src/services/orderTrackingLink.ts', import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, URL });
const { orderTrackingLink, readOrderTrackingFolio } = exports;

const link = orderTrackingLink('lbm-1a2b3c4d5e', 'https://tienda.example');
assert.equal(link, 'https://tienda.example/#/seguimiento/LBM-1A2B3C4D5E');
assert.equal(readOrderTrackingFolio(new URL(link).hash), 'LBM-1A2B3C4D5E');
assert.equal(readOrderTrackingFolio('#/seguimiento/LBM-1A2B3C4D5E/'), 'LBM-1A2B3C4D5E');
assert.equal(readOrderTrackingFolio('#/seguimiento/LBM-1A2B3C4D5E/otro'), null);
assert.equal(readOrderTrackingFolio('#/seguimiento/Maria%20Perez'), null);
assert.throws(() => orderTrackingLink('María Pérez', 'https://tienda.example'));
console.log('Order tracking links passed');
