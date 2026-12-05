import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const itemForth=JSON.parse(read('data/os/itemForth.json'));
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const holy=330051001,enchant=320011001;
const caster={enabled:true,jobKey:'ENCHANTER',
 classCaps:classes.ENCHANTER.branchCaps,
 spi:134,blessing:90,hymn:30,benevolence:0,exorcism:26};
const gearFx=(flat,rate)=>['fixture:aura',{effects:[
 {func:'EP_AURADAMAGE_CONST',a:flat},
 {func:'EP_AURADAMAGE_SCALE',a:rate}
]},0];
function build({selected=[holy],earring=true,gem=null,grade=5,
 source=skills,priest=caster,weapon=items[1483],extra=[],
 recipient={vit:45,str:50,agi:50,dex:40,spi:70,int:25}}={}){
 return C.base({classData:classes.DRAGOON,raceData:recipient,
  jobData:zero,allocation:zero,level:45,itemForth,
  records:[...(weapon?[['item:1483',weapon,gem?grade:0]]:[]),
   ...(earring?[['item:22051',items[22051],0]]:[]),...extra],
  gemSelections:gem&&weapon?[{slot:'weapon',itemId:weapon.id,grade,
   gem:{type:'physical',element:gem}}]:[],
  attributeBuffs:{priestEnabled:priest.enabled,remakedSkillIds:selected},
  combatContext:{jobKey:'DRAGOON',skillCatalog:source,branchMasteries:{},
   weapon,weaponGrade:gem?grade:0,externalPriest:priest}});
}
const magnitude=(result,element='light')=>result.auraDamage.elements[element]?.known;

test('real Priest Earring applies once to an aura supplied by an external Holy Weapon',()=>{
 assert.equal(items[22051].effects[0].func,'EP_AURADAMAGE_CONST');
 assert.equal(items[22051].effects[0].a,2);
 assert.equal(items[1483].level,40);
 assert.equal(items[1483].classes.DRAGOON,1);
 const bare=build({earring:false}),decorated=build();
 assert.equal(bare.priestApplied.holyWeapon,10);
 assert.equal(magnitude(bare),10);
 assert.equal(magnitude(decorated),12,
  'an existing external Holy aura must receive the real shared flat bonus');
 assert.equal(decorated.auraDamage.elements.light.flat,2);
 assert.equal(decorated.auraDamage.elements.light.priestHoly,10);
 assert.equal(decorated.auraDamage.sharedFlat,2);
 assert.equal(decorated.auraDamage.verified,false);
});

test('Holy, elemental gem, equipment and Enchantment use one base and one shared flat stage',()=>{
 const cases=[
  {selected:[holy],earring:false,expected:{light:10}},
  {selected:[holy],expected:{light:12}},
  {selected:[holy,enchant],earring:false,expected:{light:35}},
  {selected:[holy,enchant],expected:{light:37}},
  {selected:[holy],gem:'light',expected:{light:24}},
  {selected:[holy,enchant],gem:'light',expected:{light:55}},
  {selected:[enchant],gem:'fire',expected:{fire:35}},
  {selected:[holy,enchant],gem:'fire',expected:{fire:35,light:37}}
 ];
 for(const {expected,...options} of cases){
  const result=build(options);
  assert.deepEqual(Object.fromEntries(Object.entries(result.auraDamage.elements)
   .map(([key,row])=>[key,row.known])),expected,JSON.stringify(options));
  assert.equal(result.priestCast.enchantAuraRate,54);
  assert.equal(result.priestCast.enchantAuraFlat,20);
 }
});

test('equipment and priest rates pool before one truncation without scaling their shared flat bonuses',()=>{
 // This additional equipment percentage is a numerical boundary fixture,
 // not an assertion that the current catalogue contains this item.
 const result=build({selected:[enchant],gem:'light',extra:[gearFx(0,4)]});
 const row=result.auraDamage.elements.light;
 assert.equal(row.base,12,'the existing historical +5 light gem is unchanged');
 assert.equal(row.flat,2);
 assert.equal(row.percent,0,'equipment-only counterfactual is retained');
 assert.equal(row.priestEnhanceFlat,20);
 assert.equal(row.priestEnhanceRate,54);
 assert.equal(row.known,40,'12 + (2 + 20) + trunc(12 * (4 + 54) / 100)');
 assert.equal(row.priestEnhanceBonus,26,'40 minus the equipment-only value 14');
});

test('buff selection, caster availability and weapon still gate recipient aura creation',()=>{
 for(const options of [
  {selected:[]},{selected:[enchant]},
  {selected:[holy,enchant],weapon:null},
  {selected:[holy,enchant],priest:{...caster,enabled:false}},
  {selected:[holy],priest:{...caster,exorcism:25}},
  {selected:[holy],priest:{...caster,spi:'134'}},
  {selected:[holy,enchant],source:null}
 ])assert.deepEqual(build(options).auraDamage.elements,{},JSON.stringify(options));
 const inactive=build({selected:[holy,enchant],gem:'light',
  priest:{...caster,enabled:false}});
 assert.equal(magnitude(inactive),14,'the genuine gem and equipment survive');
});

test('current OS FV mutations reach the composition and unknown channels fail closed independently',()=>{
 const altered=structuredClone(skills);
 altered[holy].funcs[0].fv1[3]+=1;
 assert.equal(magnitude(build({selected:[holy,enchant],source:altered})),38);
 const noHoly=structuredClone(skills);
 noHoly[holy].funcs[0].fv2[3]=1;
 assert.equal(magnitude(build({selected:[holy,enchant],source:noHoly})),undefined);
 assert.equal(magnitude(build({selected:[holy,enchant],source:noHoly,gem:'light'})),40,
  'an invalid Holy source does not erase the separately valid gem and Enchantment');
 const noEnchant=structuredClone(skills);
 noEnchant[enchant].funcs.find(f=>f.ep==='EP_AURADAMAGE_SCALE').fv1[1]=1;
 const rejected=build({selected:[holy,enchant],source:noEnchant});
 assert.equal(rejected.priestApplied.priestEnchantment,null);
 assert.equal(magnitude(rejected),12,'the independently valid Holy and earring survive');
});

test('recipient stats, physical attack and max HP/MP do not enter external aura composition',()=>{
 const off=build({selected:[]}),on=build({selected:[holy,enchant]});
 for(const key of ['hp','mp'])assert.equal(on[key],off[key]);
 assert.deepEqual(on.stats,off.stats);
 assert.deepEqual(on.combat.attack,off.combat.attack);
 assert.equal(magnitude(build({selected:[holy,enchant],
  recipient:{vit:1,str:1,agi:1,dex:1,spi:1,int:1}})),37);
 const before=JSON.stringify({items,skills,classes,caster});
 build({selected:[holy,enchant],gem:'light'});
 assert.equal(JSON.stringify({items,skills,classes,caster}),before);
});

test('signed equipment modifiers share the current truncation and are not multiplied by priest rates',()=>{
 const result=build({selected:[holy,enchant],gem:'light',extra:[gearFx(-3,-2)]});
 assert.equal(magnitude(result),52,
  '(12 + 10) + (2 - 3 + 20) + trunc((12 + 10) * (-2 + 54) / 100)');
 const isolated=C.auraDamagePreview({gemstones:{auras:{light:11,fire:10}},
  records:[gearFx(-2,-25)]});
 assert.equal(isolated.elements.light.known,7);
 assert.equal(isolated.elements.fire.known,6);
});

test('new composition inputs reject numeric coercion and preserve unrelated genuine elements',()=>{
 for(const bad of ['10',[10],true,{},NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1]){
  const result=C.auraDamagePreview({gemstones:{auras:{fire:9}},
   records:[gearFx(2,0)],holyWeapon:bad});
  assert.equal(result.elements.light,undefined);
  assert.equal(result.elements.fire.known,11);
 }
 for(const bad of ['54',[54],true,{},NaN,Infinity,-1]){
  const result=C.auraDamagePreview({gemstones:{auras:{fire:9}},
   records:[gearFx(2,0)],enchantment:{rate:bad,flat:20}});
  assert.equal(result.elements.fire.known,11);
 }
 const overflow=C.auraDamagePreview({
  gemstones:{auras:{light:Number.MAX_SAFE_INTEGER,fire:9}},holyWeapon:1});
 assert.equal(overflow.elements.light,undefined);
 assert.equal(overflow.elements.fire.known,9);
 const multiplication=C.auraDamagePreview({
  gemstones:{auras:{light:2**52,fire:9}},
  enchantment:{rate:2,flat:0}});
 assert.equal(multiplication.elements.light,undefined);
 assert.equal(multiplication.elements.fire.known,9);
});
