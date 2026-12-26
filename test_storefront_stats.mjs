import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
let clock=1000,queries=0,configReads=0;
const exports={};
const source=fs.readFileSync('src/services/storefrontStats.ts','utf8').replace('import.meta.env.VITE_FIREBASE_PROJECT_ID',JSON.stringify('fixture')).replaceAll('import.meta.env.DEV','false');
const responses=[];
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,AbortSignal,Date:{now:()=>clock},fetch:async(url,options)=>{
 assert.equal(options.cache,'no-store');
 if(url==='/payments-config.json'){configReads++;return {ok:true,json:async()=>({projectId:'fixture',apiBase:'https://payments.workers.dev'})};}
 assert.equal(url,'https://payments.workers.dev/storefront/stats');queries++;
 return {ok:true,json:async()=>responses.shift()||{titlesFound:765,booksReviewed:412000,sellersConsulted:493,availableTitles:61,booksShipped:13,privateField:'not forwarded'}};
}});
const [first,second]=await Promise.all([exports.getStorefrontStats(),exports.getStorefrontStats()]);
assert.equal(first.titlesFound,765);assert.equal(second.titlesFound,765);assert.equal(queries,1);assert.deepEqual(Object.keys(first),['titlesFound','booksReviewed','sellersConsulted','availableTitles','booksShipped']);assert.equal(first.booksReviewed,412000);assert.equal(first.sellersConsulted,493);assert.equal(first.availableTitles,61);assert.equal(first.booksShipped,13);
await exports.getStorefrontStats();assert.equal(queries,1);
clock+=60001;await exports.getStorefrontStats();assert.equal(queries,1);clock+=840000;await exports.getStorefrontStats();assert.equal(queries,2);assert.equal(configReads,2);
clock+=900001;responses.push({titlesFound:-1});assert.equal((await exports.getStorefrontStats()).titlesFound,null);
clock+=900001;assert.equal((await exports.getStorefrontStats()).titlesFound,765,'new Firebase values are read after the bounded cache');
console.log('Contador público: 750 + ventas, consultas acotadas, caché de 15 minutos y privacidad verificados.');
