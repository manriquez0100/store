import assert from 'node:assert/strict';
import fs from 'node:fs';
function luminance(hex){const values=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return values[0]*.2126+values[1]*.7152+values[2]*.0722;}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
for(const file of ['src/services/bookCardImage.ts','src/services/ticketImage.ts']){
 const source=fs.readFileSync(file,'utf8');
 const colors=[...source.matchAll(/\btext\([^\n;]*?['"](#[0-9a-fA-F]{6})['"]/g)].map(m=>m[1]);
 assert.ok(colors.length>8);
 for(const fg of colors){const bg=['#ffffff','#bed4e8','#e3eff8'].includes(fg)?'#103b6b':fg==='#f6f2df'?'#293e23':'#fcf8eb';assert.ok(contrast(fg,bg)>=4.5,`${file}: ${fg} on ${bg} contrast ${contrast(fg,bg).toFixed(2)}`);}
}
for(const [fg,bg] of [['#3f583e','#e8f1dd'],['#c6d7bd','#193727'],['#e3eedb','#193727'],['#ffccc1','#492b28']])assert.ok(contrast(fg,bg)>=4.5);
console.log('Contraste: textos de tarjetas y tickets PNG, y tokens claro/oscuro, superan 4.5:1.');
