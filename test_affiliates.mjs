import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=readFileSync(new URL('./src/services/affiliates.ts',import.meta.url),'utf8');
const exports={},calls=[],session=new Map(),local=new Map();
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  exports,URLSearchParams,sessionStorage:{getItem:k=>session.get(k)},localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},
  require:name=>{assert.equal(name,'./mercadoPago');return {cloudCall:async(path,data)=>{calls.push({path,data});if(path.endsWith('/recover')&&data.value==='missing@example.test')throw Object.assign(new Error('No encontramos un código activo con ese dato.'),{status:404});if(data.code==='MISS')throw Object.assign(new Error('Ruta no encontrada.'),{status:404});return path.endsWith('/me')?{affiliate:null}:{code:data.code||'LIBRO',name:'Creadora'};}};},
});
for(const code of ['A','AB12','LIBRO'])assert.ok(exports.validAffiliateCode(code));
for(const code of ['','lower','TOOLONG','../x','A-B','ÁBC'])assert.equal(exports.validAffiliateCode(code),false);
const home={pathname:'/',search:'',hash:''};
assert.equal(exports.shouldInviteAffiliate(home),true);
assert.equal(exports.shouldInviteAffiliate({...home,search:'?pedido=123'}),false);
assert.equal(exports.shouldInviteAffiliate({...home,hash:'#/carrito'}),true);
assert.equal(exports.shouldInviteAffiliate({...home,pathname:'/libro/id/'}),true);
session.set('lbm-affiliate-invite','dismissed');assert.equal(exports.shouldInviteAffiliate(home),true);
local.set('lbm-affiliate-code','LIBRO');assert.equal(exports.shouldInviteAffiliate(home),true);
assert.equal(exports.shouldInviteAffiliate({...home,search:'?pedido=123'}),false);
assert.equal(exports.hideAffiliatePopup(),true);
assert.equal(local.get(exports.affiliatePopupHiddenKey),'true');
assert.equal(exports.shouldInviteAffiliate(home),false);
assert.equal(exports.shouldInviteAffiliate({...home,pathname:'/libro/id/'}),false);
await exports.registerAffiliate({name:'Creadora',email:'qa@example.test',phone:'4771234567',code:'LIBRO',consent:true});
assert.equal(calls[0].data.termsVersion,'referrals-v2');
const result=await exports.lookupAffiliate('LIBRO');assert.equal(result.name,'Creadora');
assert.equal((await exports.myAffiliate()).affiliate,null);
assert.throws(()=>exports.lookupAffiliate('BADCODE'));
await assert.rejects(exports.lookupAffiliate('MISS'),/El servicio de afiliados no está disponible/);
assert.equal((await exports.recoverAffiliate('email','  creadora@example.test  ')).code,'LIBRO');
assert.equal(calls.at(-1).path,'/affiliates/recover');assert.equal(calls.at(-1).data.value,'creadora@example.test');
assert.throws(()=>exports.recoverAffiliate('email','  '));
await assert.rejects(exports.recoverAffiliate('email','missing@example.test'),/No encontramos un código activo/);
console.log('Afiliados: códigos, consentimiento, privacidad e invitación sin lecturas automáticas verificados.');
