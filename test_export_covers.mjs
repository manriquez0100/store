import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports={}, calls=[];
const imageSource=readFileSync('src/services/ticketImage.ts','utf8');
const code=ts.transpileModule(imageSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let failFirst=false;
class Image {naturalWidth=1200;naturalHeight=1800;async decode(){}}
class TestURL extends URL {static createObjectURL(){return 'blob:test';}static revokeObjectURL(){}}
vm.runInNewContext(code,{exports,require:()=>({coverProxyUrl:async()=>null}),URL:TestURL,Image,AbortSignal,document:{baseURI:'https://shop.example/libro/id/'},fetch:async url=>{calls.push(url);if(failFirst&&calls.length===1)throw Error('unavailable high resolution');return {ok:true,blob:async()=>({type:'image/jpeg'})};}});
assert.deepEqual(Array.from(exports.coverCandidates('/images/books/cover.png')),['https://shop.example/images/books/cover.png']);
assert.equal(exports.coverCandidates('javascript:alert(1)').length,0);
assert.match(exports.coverCandidates('https://m.media-amazon.com/images/I/book._SX200_.jpg')[0],/_SL1500_/);
assert.match(exports.coverCandidates('https://http2.mlstatic.com/D_NQ_NP_123-MLM123-O.webp')[0],/D_NQ_NP_2X_123-MLM123-F.webp/);
await exports.loadCover('/images/books/cover.png');assert.equal(calls[0],'https://shop.example/images/books/cover.png');
calls.length=0;failFirst=true;
assert.ok(await exports.loadCover('https://m.media-amazon.com/images/I/book._SX200_.jpg'));
assert.equal(calls.length,2);assert.match(calls[1],/_SX200_/);
const cardExports={};
const cardCode=ts.transpileModule(readFileSync('src/services/bookCardImage.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(cardCode,{exports:cardExports,document:{fonts:{ready:Promise.resolve()}},require:name=>name==='./ticketImage'?{loadCover:async()=>null}:({})});
await assert.rejects(cardExports.createBookCardImage({imageUrl:'/missing.png'}),/No pudimos cargar la portada/);
const proxied={},requests=[];
vm.runInNewContext(code,{exports:proxied,require:()=>({coverProxyUrl:async url=>'https://proxy.example/cover?url='+encodeURIComponent(url)}),URL:TestURL,Image,AbortSignal,document:{baseURI:'https://shop.example/'},fetch:async url=>{requests.push(url);if(!url.startsWith('https://proxy.example'))throw new TypeError('CORS');return {ok:true,blob:async()=>({type:'image/jpeg'})};}});
assert.ok(await proxied.loadCover('https://m.media-amazon.com/images/I/a.jpg'));
assert.equal(requests.length,2,'CORS failures use the bounded public-cover proxy');
console.log('Export cover checks passed: relative paths, high-resolution variants, original fallback and rejection of placeholder cards.');
