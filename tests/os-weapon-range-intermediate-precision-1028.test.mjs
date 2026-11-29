import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;

test('normal source STR weapon multiplier keeps integer floor and exact ATK',()=>{
 const result=C.weaponAttackPreview({str:100,weapon:{W:90}});
 assert.equal(result?.physical,50);
 assert.equal(result?.strengthRate,0.5);
 assert.equal(result?.scaledWeapon,135);
 assert.equal(result?.raw,185);
 assert.equal(result?.known,185);
 assert.equal(result?.verified,false);
});

test('unsafe STR decade-square cannot validate a superficially safe unarmed-looking weapon',()=>{
 const decade=Math.floor(1000000000/10);
 assert.equal(Number.isSafeInteger(decade*decade),false);
 assert.equal(C.weaponAttackPreview({str:1000000000,weapon:{W:0}}),null);
 assert.equal(C.weaponAttackPreview({str:100,weapon:{W:0}})?.raw,50);
});

test('unsafe weapon percent product must fail before division and flooring',()=>{
 const str=400000000,damage=100;
 const strengthPercent=Math.floor(Math.floor(str/10)**2/2);
 const product=damage*(100+strengthPercent);
 assert.equal(Number.isSafeInteger(strengthPercent),true);
 assert.equal(Number.isSafeInteger(product),false);
 assert.ok(Number.isSafeInteger(Math.floor(product/100)+Math.floor(str/2)));
 assert.equal(C.weaponAttackPreview({str,weapon:{W:damage}}),null);
});

test('PEN minimum attack preserves the current two-stage floor for normal weapon data',()=>{
 const x=C.characterSheetPhysicalAttackRange({
  maximum:100,weapon:{kind:'CROSSBOW',PEN:50},
  branchMasteries:{archery:0}});
 assert.deepEqual(x,{minimum:75,maximum:100,rate:25,pen:50,mastery:0,branch:'archery'});
 const withMastery=C.characterSheetPhysicalAttackRange({
  maximum:100,weapon:{kind:'CROSSBOW',PEN:50},
  branchMasteries:{archery:50}});
 assert.ok(withMastery?.minimum>=75);
 assert.equal(withMastery?.maximum,100);
});

test('safe-looking PEN min cannot hide an imprecise intermediate product',()=>{
 const maximum=Number.MAX_SAFE_INTEGER-1,rate=25;
 assert.equal(Number.isSafeInteger(maximum),true);
 assert.equal(Number.isSafeInteger(maximum*rate),false);
 assert.equal(Number.isSafeInteger(Math.floor(maximum*rate/100)),true);
 const preview=C.characterSheetPhysicalAttackRange({
  maximum,weapon:{kind:'CROSSBOW',PEN:50},branchMasteries:{archery:0}});
 assert.equal(preview,null);
});

test('ordinary zero-spread range remains valid at the largest exact maximum',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 const range=C.characterSheetPhysicalAttackRange({
  maximum,weapon:{kind:'CROSSBOW',PEN:0},branchMasteries:{archery:0}});
 assert.equal(range?.minimum,maximum);
 assert.equal(range?.maximum,maximum);
 assert.equal(range?.rate,0);
});
