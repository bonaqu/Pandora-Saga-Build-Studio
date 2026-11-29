import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const tables=JSON.parse(read('data/os/tables.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const items=JSON.parse(read('data/os/items.json'));
test('current published STR source step values remain stable without a guessed cap',()=>{
 const w={W:90};
 for(const [str,rate,known] of [
  [20,2,101],[71,24,146],[100,50,185],[110,60,199],
  [120,72,214],[130,84,230],[140,98,248],[150,112,265],[200,200,370]
 ]){
  const r=C.weaponAttackPreview({str,weapon:w,grade:0,weaponPlus:tables.weaponPlus});
  assert.equal(r.strengthRate,rate/100,'STR '+str);
  assert.equal(r.known,known,'STR '+str);
  assert.equal(r.verified,false,'calculation is a local preview, not a server hit');
 }
});
test('all ten source physical refinement rows use the actual table, separately from STR scaling',()=>{
 const w={W:90},str=100,plain=C.weaponAttackPreview({str,weapon:w,weaponPlus:tables.weaponPlus});
 assert.equal(plain.known,185);
 for(let grade=1;grade<=10;grade++){
  const tier=tables.weaponPlus[grade];
  const r=C.weaponAttackPreview({str,weapon:w,grade,weaponPlus:tables.weaponPlus});
  const refinement=Math.floor(90*tier.ratio/100)+tier.flat;
  assert.equal(r.refinement,refinement,'source physical enhancement +'+grade);
  assert.equal(r.known,185+refinement,'STR factor must exclude refinement');
 }
 assert.ok(Object.values(items).some(item=>item.W===90),
  'the shared fixture W=90 must remain a real known weapon value');
});
test('invalid finite-but-unsafe source magnitudes cannot become non-finite or imprecise attack',()=>{
 const args={weapon:{W:90},weaponPlus:tables.weaponPlus};
 for(const str of [1.1,NaN,Infinity,-1,Number.MAX_SAFE_INTEGER,1e308]){
  assert.equal(C.weaponAttackPreview({str,...args}),null,'invalid STR '+str);
 }
 for(const W of [1.5,NaN,Infinity,-5,1e308]){
  assert.equal(C.weaponAttackPreview({str:100,weapon:{W},weaponPlus:tables.weaponPlus}),
   null,'invalid source W '+W);
 }
 assert.equal(C.weaponAttackPreview({str:100,weapon:{W:90},
  grade:10,weaponPlus:{10:{ratio:1e308,flat:1}}}),null);
 assert.equal(C.weaponAttackPreview({str:0,weapon:null}).known,1);
});
test('class HP/MP numeric cents preserve all canonical coefficients and reject overflow',()=>{
 const c=classes.WARRIOR,level=45;
 for(const [field,statKey,stat] of [['hp','vit',80],['mp','spi',110]]){
  const part=c[field];
  const expected=Math.floor((Math.round(part.base*100)+
   level*Math.round(part.lv*100)+stat*Math.round(part[statKey]*100))/100);
  assert.equal(C.classBase(part,level,stat,statKey),expected);
  assert.equal(C.classBaseComponents(part,level,stat,statKey)?.rawCents,
   Math.round(part.base*100)+level*Math.round(part.lv*100)+
   stat*Math.round(part[statKey]*100));
  assert.equal(C.classBase(part,level,1e308,statKey),null);
 }
});
