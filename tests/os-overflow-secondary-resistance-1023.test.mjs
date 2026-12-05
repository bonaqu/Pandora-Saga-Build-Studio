import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const items=JSON.parse(read('data/os/items.json'));
const six=['vit','str','agi','dex','spi','int'];
const zero=Object.fromEntries(six.map(x=>[x,0]));
const args={classData:classes.CLERIC,
 raceData:{...zero,vit:49,spi:53},jobData:zero,allocation:zero,
 level:45};
const gear=(id,effects)=>['item:'+id,{id,effects},0];

test('secondary effects reject huge values without erasing independently valid channels',()=>{
 const bad=gear(901921,[
  {func:'EP_AURADAMAGE_CONST',a:1e308},
  {func:'EP_ONDAMAGE_FIN_DAMAGE_SCALE',a:-5},
  {func:'EP_HEAL_TIME_SCALE',a:9},
  {func:'EP_BADEFFECT_TIME_SCALE',a:15}
 ]);
 const v=C.secondaryEffectsPreview({records:[bad]});
 assert.equal(v.auraFlat,0);
 assert.equal(v.incomingPhysicalPercent,-5);
 assert.equal(v.manaRecoverySpeed,9);
 assert.equal(v.incomingDebuffDurationReduction,-15);
 assert.equal(v.traces.length,3);
});

test('safe individual secondary effects cannot overflow an accumulated stat',()=>{
 const a=C.secondaryEffectsPreview({records:[gear(901922,[
  {func:'EP_AURADAMAGE_CONST',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_AURADAMAGE_CONST',a:1},
  {func:'EP_HEAL_TIME_SCALE',a:5}
 ])]});
 assert.equal(a.auraFlat,Number.MAX_SAFE_INTEGER);
 assert.equal(a.manaRecoverySpeed,5);
 assert.equal(a.traces.length,2,'overflowed second contribution was not applied');
});

test('aura damage skips an unsafe element but retains a valid neighboring element',()=>{
 const valid=C.auraDamagePreview({
  gemstones:{auras:{fire:10,ice:11}},
  records:[gear(901923,[{func:'EP_AURADAMAGE_CONST',a:2},
   {func:'EP_AURADAMAGE_SCALE',a:20}])]
 });
 assert.equal(valid.elements.fire.known,14);
 assert.equal(valid.elements.ice.known,15,'11 + 2 + trunc(11 * 20 / 100)');
 const mixed=C.auraDamagePreview({
  gemstones:{auras:{fire:Number.MAX_SAFE_INTEGER,ice:11}},
  records:[gear(901923,[{func:'EP_AURADAMAGE_CONST',a:2}])]
 });
 assert.equal(mixed.elements.fire,undefined);
 assert.equal(mixed.elements.ice.known,13);
 assert.equal(mixed.sharedFlat,2);
 const mangled=C.auraDamagePreview({
  gemstones:{auras:{fire:[9],ice:'11',light:7}}
 });
 assert.deepEqual(Object.keys(mangled.elements),['light']);
});

test('resistance aggregation preserves signed fractional bonuses but refuses unsafe totals',()=>{
 const stats={vit:56,spi:28};
 const ok=C.resistancePreview({stats,bonuses:{
  fire:1.5,burn:-2.5,physicalStatus:0.5,mentalStatus:-1.25
 }});
 assert.equal(ok.elements.fire,1.5);
 assert.equal(ok.status.burn,-2.5);
 assert.equal(ok.states.physical,14.5);
 assert.equal(ok.states.mental,5.75);
 assert.equal(C.resistancePreview({stats,bonuses:{
  fire:Number.MAX_SAFE_INTEGER
 },honorTitle:3}),null);
 assert.equal(C.resistancePreview({stats,bonuses:{
  burn:Number.MAX_SAFE_INTEGER
 },honorTitle:3}),null);
 assert.equal(C.resistancePreview({stats:{vit:1e308,spi:28}}),null);
 assert.equal(C.resistancePreview({stats,bonuses:{fire:1e308}}),null);
});

test('standing recovery excludes enormous stats instead of presenting unproven totals',()=>{
 const valid=C.regenerationPreview({stats:{vit:56,spi:84},
  guild:{guildLifeRecovery:2,guildManaRecovery:1,guildHealing:3}});
 assert.equal(valid.hp.total,43);
 assert.equal(valid.mp.total,43);
 assert.equal(C.regenerationPreview({stats:{vit:1e308,spi:84}}),null);
 assert.equal(C.regenerationPreview({stats:{vit:56,spi:1e308}}),null);
});

test('post-aggregation recovery and resistance are checked after equipment additions',()=>{
 const baseline=C.base(args);
 assert.equal(baseline.hp,3145);
 assert.equal(baseline.mp,1279);
 const largeRecovery=C.base({...args,records:[gear(901924,[
  {func:'EP_HEAL_TIME_SCALE',a:Number.MAX_SAFE_INTEGER}
 ])]});
 assert.equal(largeRecovery,null,'added mana recovery speed loses integer precision');
 const largeFire=C.base({...args,attributeBuffs:{honorTitle:3},
  records:[gear(901925,[
   {func:'EP_FIRE_RESISTANCE_CONST',a:Number.MAX_SAFE_INTEGER}
  ])]});
 assert.equal(largeFire,null,'equipment fire resistance plus honor exceeds safe range');
 const validGear=C.base({...args,records:[
  ['item:22051',items[22051],0]
 ]});
 assert.equal(validGear?.hp,baseline.hp);
 assert.equal(validGear?.mp,baseline.mp);
});
