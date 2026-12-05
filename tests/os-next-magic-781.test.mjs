import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const root={};
Function('window',read('pandora-os-character-calculator.js'))(root);
const C=root.PandoraOSCalculator;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const options=(jobKey='WARLOCK',overrides={})=>({
 skillCatalog:skills,classes,jobKey,level:45,
 masteries:{element:50,darkness:25},branchCaps:classes[jobKey].branchCaps,
 ...overrides
});
test('Source-locked next-attack Concentration requires Warlock Lv45 and its OS action chain',()=>{
 assert.deepEqual(C.nextMagicConcentrationPreview(options()),
  {skillId:410000101,damageRate:35,penetration:30,mastery:50});
 assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{level:44})),null);
 assert.equal(C.nextMagicConcentrationPreview(options('WIZARD')),null);
 const bad=structuredClone(skills);
 bad['410000101'].funcs[2].ep='EP_ALWAYS_ON';
 assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{skillCatalog:bad})),null);
});
test('Concentration reports only current-hero coefficients at the source mastery boundaries',()=>{
 for(const [mastery,damageRate] of [[0,20],[3,20],[4,21],[50,35],[90,47]]){
  assert.deepEqual(C.nextMagicConcentrationPreview(options('WARLOCK',{
   masteries:{element:mastery},level:55
  })),{skillId:410000101,damageRate,penetration:30,mastery});
 }
 assert.deepEqual(C.nextMagicConcentrationPreview(options('WARLOCK',{masteries:{}})),
  {skillId:410000101,damageRate:20,penetration:30,mastery:0});
});
test('Unsupported class, level or source cap cannot produce Concentration modifiers',()=>{
 assert.equal(C.nextMagicConcentrationPreview(),null);
 for(const level of [0,44,56,-1,45.5,NaN,Infinity,'45'])
  assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{level})),null);
 for(const mastery of [-1,91,50.5,NaN,Infinity,'50'])
  assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{
   masteries:{element:mastery}
  })),null);
 for(const branchCaps of [{},{element:89},{element:101},{element:'90'}])
  assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{branchCaps})),null);
 const otherClass=structuredClone(classes);
 otherClass.WARLOCK.id='WIZARD';
 assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{classes:otherClass})),null);
 assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{classes:{}})),null);
});
test('Concentration rejects drift in every pinned source field and in all three effects',()=>{
 const mutations={id:410000102,learnable:false,skillType:'PASSIVE',branch:'darkness',
  branchRaw:'SORCERY_DARKNESS',element:'FIRE',charLevel:44,powerStat:'SPI',
  prereq:410001001,damage:{kernel:'element',slotIndex:0},weaponUse:['WAND'],
  reqs:[{branch:'element',amount:1}],classes:{WARLOCK:1,WIZARD:1}};
 for(const [key,value] of Object.entries(mutations)){
  const changed=structuredClone(skills);
  changed['410000101'][key]=value;
  assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{
   skillCatalog:changed
  })),null,key);
 }
 for(let index=0;index<3;index++)for(const mutation of [
  fx=>{fx.ep='EP_ALWAYS_ON';},fx=>{fx.dir='CASTER';},
  fx=>{fx.fv1[0]+=1;},fx=>{fx.fv1[3]+=1;},fx=>{fx.fv2[3]+=1;}
 ]){
  const changed=structuredClone(skills);
  mutation(changed['410000101'].funcs[index]);
  assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{
   skillCatalog:changed
  })),null,'effect '+index);
 }
 const removed=structuredClone(skills);
 removed['410000101'].funcs.pop();
 assert.equal(C.nextMagicConcentrationPreview(options('WARLOCK',{skillCatalog:removed})),null);
});
test('Saved buff flows to the existing RU/EN Book without materials or new cards',()=>{
 const app=read('pandora-studio-app.js'),book=read('pandora-studio-hero-book.js');
 assert.match(app,/nextMagicConcentration:false/);
 assert.match(app,/PandoraOSCalculator\?\.nextMagicConcentrationPreview/);
 assert.doesNotMatch(app,/supportedSkillHits\(/);
 assert.match(book,/toggle\(skills,'Сосредоточенность','nextMagicConcentration'/);
 assert.doesNotMatch(book,/nextMagicAverageGain/);
 assert.doesNotMatch(book,/stage-material-actions|function materialSkillResults\(/);
});
