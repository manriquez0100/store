import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports={},urls=[],draws=[];let width=1600,height=900,fail=false,attempt=0;
const encoded='data:image/jpeg;base64,'+fs.readFileSync('test-fixtures/affiliate-avatar.jpg').toString('base64');
class Image{constructor(){this.naturalWidth=width;this.naturalHeight=height;}async decode(){if(fail)throw new Error('decode failed');}}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/services/affiliatePhoto.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Image,URL:{createObjectURL:()=> 'blob:photo',revokeObjectURL:value=>urls.push(value)},document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage:(...args)=>draws.push(args)}),toDataURL:()=>++attempt===1?'data:image/jpeg;base64,'+'A'.repeat(50000):encoded})}});
assert.equal(await exports.prepareAffiliatePhoto({type:'image/jpeg',size:1000}),encoded);
assert.equal(urls.length,1);assert.equal(attempt,2);assert.equal(draws[0][1],350);assert.equal(draws[0][2],0);assert.equal(draws[0][3],900);assert.equal(draws[0][4],900);
await assert.rejects(exports.prepareAffiliatePhoto({type:'image/svg+xml',size:100}));
await assert.rejects(exports.prepareAffiliatePhoto({type:'image/jpeg',size:11*1024*1024}));
assert.equal(exports.validAffiliatePhoto('https://example.test/photo.jpg'),false);
assert.equal(exports.validAffiliatePhoto('data:image/svg+xml;base64,AA=='),false);
assert.equal(exports.validAffiliatePhoto(encoded),true);
width=512;height=512;assert.ok(await exports.loadAffiliatePhoto(encoded));
width=2048;await assert.rejects(exports.loadAffiliatePhoto(encoded));
fail=true;await assert.rejects(exports.prepareAffiliatePhoto({type:'image/jpeg',size:100}));assert.equal(urls.length,2,'failed decodes release temporary URLs');
console.log('Foto de afiliado: formatos, límite de tamaño, compresión, recorte centrado y limpieza de recursos verificados.');
