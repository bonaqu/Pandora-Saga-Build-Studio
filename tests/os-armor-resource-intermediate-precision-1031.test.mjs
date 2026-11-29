import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const gear=(id,effects=[],AC=0,grade=0)=>['item:'+id,{
 id,name:'Regression armor',slot:'body',AC,effects},grade];
const resources=(flat=0,rates=[])=>({
 health:{hp:flat,mp:0},
 percent:{hp:rates.map((value,i)=>({source:'regression:'+i,value})),mp:[]}
});

test('ordinary OS resource percentage and guild values preserve independent floors',()=>{
 const preview=C.bonusFor('hp',3145,resources(5,[15,-2]),{guildHp:1});
 assert.ok(preview);
 assert.deepEqual(preview.percentParts.map(x=>x.amount),[471,-63]);
 assert.equal(preview.guild,62);
 assert.equal(preview.total,475);
 assert.equal(C.bonusFor('mp',100,resources(),{})?.total,0);
});

test('unsafe percent multiplications cannot cancel into an apparently exact HP total',()=>{
 const base=Number.MAX_SAFE_INTEGER;
 assert.equal(Number.isSafeInteger(base*100),false);
 assert.equal(C.bonusFor('hp',base,resources(0,[100,-100]),{}),null);
 assert.equal(C.bonusFor('hp',base,resources(),{})?.total,0);
});

test('unsafe guild percentage multiplication cannot be concealed by signed flat HP',()=>{
 const base=Number.MAX_SAFE_INTEGER;
 const guild=Math.floor(base*2/100);
 assert.ok(Number.isSafeInteger(guild));
 assert.equal(C.bonusFor('hp',base,resources(-guild),{guildHp:1}),null);
});

test('signed equipment armor cannot cross precision boundary and cancel back',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 const result=C.defensePreview({records:[gear(960001,[
  {func:'EP_ARMORCLASS_CONST',a:maximum},
  {func:'EP_ARMORCLASS_CONST',a:2},
  {func:'EP_ARMORCLASS_CONST',a:-maximum}
 ])]});
 assert.equal(result,null);
 assert.equal(C.defensePreview({records:[gear(960001,[
  {func:'EP_ARMORCLASS_CONST',a:12},
  {func:'EP_ARMORCLASS_CONST',a:-7}
 ])]})?.known,5);
});

test('armor percent source product is checked before division and cancellation',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 const result=C.defensePreview({records:[gear(960002,[
  {func:'EP_ARMORCLASS_SCALE',a:maximum},
  {func:'EP_ARMORCLASS_SCALE',a:-maximum}
 ],10)]});
 assert.equal(result,null);
 assert.equal(C.defensePreview({records:[gear(960002,[
  {func:'EP_ARMORCLASS_SCALE',a:10}
 ],10)]})?.known,11);
});

test('weapon refinement cannot compensate an unsafe multiplication with opposite flat',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 assert.equal(C.weaponAttackPreview({str:0,weapon:{W:100},grade:1,
  weaponPlus:{1:{ratio:maximum,flat:-maximum}}}),null);
 const actual=C.weaponAttackPreview({str:100,weapon:{W:90},grade:1,
  weaponPlus:tables.weaponPlus});
 assert.equal(actual?.refinement,3);
 assert.equal(actual?.known,188);
});

test('actual armor identity and grade-dependent defense are preserved',()=>{
 const real=C.defensePreview({records:[
  ['item:12001',items[12001],0],['item:13001',items[13001],0]
 ]});
 assert.equal(real?.armor,11);
 assert.equal(real?.known,11);
 const enhanced=C.defensePreview({records:[
  ['item:12001',items[12001],1],['item:13001',items[13001],1]
 ]});
 assert.ok(Number.isSafeInteger(enhanced?.known));
 assert.equal(enhanced?.verified,false);
});
