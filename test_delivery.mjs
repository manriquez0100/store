import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const out={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/services/delivery.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:out});
const expected='Del 6 de enero de 2027 al 19 de febrero de 2027';
assert.equal(out.deliveryEstimate('17 to 48 business days','2026-12-10'),expected);
assert.equal(out.deliveryEstimate('17 a 48 días hábiles','2026-12-10'),expected);
assert.equal(out.deliveryEstimate('1 business day','2026-12-11'),'Del 16 de diciembre de 2026 al 17 de diciembre de 2026');
assert.equal(out.deliveryEstimate('1 mes','2027-01-31'),'Del 2 de marzo de 2027 al 3 de marzo de 2027');
assert.equal(out.deliveryEstimate('2 a 3 semanas','2026-12-10'),'Del 26 de diciembre de 2026 al 3 de enero de 2027');
assert.equal(out.deliveryEstimate('17 to 4 business days','2026-12-10'),'Plazo de llegada por confirmar con la librería');
assert.equal(out.deliveryEstimate('Por confirmar','2026-12-10'),'Por confirmar con la librería');
assert.equal(out.mexicoDate(new Date('2026-12-11T02:00:00Z')),'2026-12-10');
const original=out.withDeliveryBase({delivery:'17 to 48 business days'},new Date('2026-12-10T18:00:00Z'));
const later=out.withDeliveryBase(original,new Date('2027-01-10T18:00:00Z'));
assert.equal(later.deliveryBaseDate,'2026-12-10');
assert.equal(out.deliveryEstimate(later.delivery,later.deliveryBaseDate),expected);
console.log('Llegadas: días hábiles, fines de semana, meses, zona horaria y fecha base fija verificados.');

for(const input of ['5 a 8 días naturales','Llega gratis entre el 4 y el 7/ene']){
  const adjusted=out.deliveryEstimate(input,'2026-12-30');
  assert.equal(adjusted,'Del 6 de enero de 2027 al 10 de enero de 2027');
  assert.equal(out.deliveryEstimate(adjusted,'2027-01-02'),adjusted);
}
assert.equal(out.deliveryEstimate('5 a 8 días hábiles','2026-12-30'),'Del 8 de enero de 2027 al 14 de enero de 2027');
