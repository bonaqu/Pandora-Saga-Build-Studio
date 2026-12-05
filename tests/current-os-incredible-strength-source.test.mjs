import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const window={};Function('window',read('pandora-os-character-calculator.js'))(window);
const C=window.PandoraOSCalculator,skills=JSON.parse(read('data/os/skills.json'));
const items=JSON.parse(read('data/os/items.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const stats={vit:10,str:72,agi:72,dex:40,spi:5,int:1};
const options={stats,level:45,jobKey:'DRAGOON',skillCatalog:skills,weapon:items[1483]};

test('Incredible Strength is an available melee on-hit effect for Dragoon 45, not ATK',()=>{
 const skill=skills['910110001'];
 assert.equal(skill.name,'Невероятная сила');
 assert.equal(skill.funcs.length,1);
 assert.equal(skill.funcs[0].ep,'EP_ONHIT_FIN_DAMAGE_CONST');
 assert.deepEqual(skill.funcs[0].fv1,[0,0,10,5]);
 const passive=C.incredibleStrengthPreview(options);
 assert.deepEqual([passive.id,passive.applies,passive.addsAttack],
  [910110001,true,0]);
 assert.deepEqual(passive.sourceParameters,[0,0,10,5]);
 const preview=C.combatPreview(options);
 assert.deepEqual(preview.incredibleStrength,passive);
 assert.equal(preview.attack.known,C.combatPreview({
  ...options,skillCatalog:{...skills,910110001:undefined}
 }).attack.known,'On-hit damage cannot be added to character-sheet ATK');
});
test('class, level and exact OS source gate this passive',()=>{
 assert.equal(C.incredibleStrengthPreview({...options,level:19}),null);
 assert.equal(C.incredibleStrengthPreview({...options,jobKey:'WARRIOR'}),null);
 assert.equal(C.incredibleStrengthPreview({...options,skillCatalog:{}}),null);
 const damage=structuredClone(skills['910110001']);
 damage.funcs[0].ep='EP_DAMAGERATE_CONST';
 assert.equal(C.incredibleStrengthPreview({...options,
  skillCatalog:{...skills,910110001:damage}}),null);
});
test('passive on-hit effect remains in combat preview but is not a castable Skill Effects row',()=>{
 const book=read('pandora-studio-hero-book.js');
 const effects=book.slice(book.indexOf('function skillEffectsPage('),
  book.indexOf('// Remaked uses three DISTINCT source matrices'));
 assert.doesNotMatch(effects,/hitPassive|incredibleStrength/);
 assert.match(effects,/scalingSkillPreview/);
 assert.match(read('pandora-os-character-calculator.js'),/incredibleStrengthPreview/);
});
// #386 was fixed in 0.596.0. Its complete equipment, racial and War Cry
// vectors live in actual-game-client-enkidu-dragoon-attack.test.mjs.
// These controls cover the separate passive/class boundary and the current
// primary kernel, without repeating that historical character fixture.
test('all 28 jobs keep refined ATK independent of Incredible Strength availability',()=>{
 const eligible=new Set(['GLADIATOR','JUGGERNAUT','DRAGOON']);
 assert.deepEqual(Object.keys(skills[910110001].classes).sort(),[...eligible].sort());
 assert.equal(skills[910110001].charLevel,20);
 assert.equal(Object.keys(classes).length,28);
 const withoutPassive={...skills,910110001:undefined};
 for(const jobKey of Object.keys(classes))for(const level of [19,20,45,55]){
  // Explicit numerical planning inputs: this tests the level/source gate,
  // not whether every advanced profession can be reached at level 19.
  const context={...options,jobKey,level,weaponGrade:8,
   weaponPlus:tables.weaponPlus};
  const active=C.combatPreview(context);
  const absent=C.combatPreview({...context,skillCatalog:withoutPassive});
  const label=jobKey+' level '+level;
  assert.ok(active,label);
  assert.ok(absent,label+' without passive source');
  assert.equal(active.incredibleStrength!==null,
   eligible.has(jobKey)&&level>=20,label);
  assert.equal(absent.incredibleStrength,null,label);
  assert.equal(active.attack.known,186,label+' STR72, W90, physical +8');
  assert.equal(absent.attack.known,186,label+' on-hit effect adds no ATK');
  assert.equal(active.attack.verified,false,label+' is not a new server observation');
 }
});

test('STR and physical refinement match independently replayed current OS primary values',()=>{
 // Fixed answers replayed from BuildCalculator-B87CSUEA.js, SHA-256
 // 1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455.
 // See docs/PHYSICAL_ATTACK_SOURCE_AUDIT_2026-12-05_1096.md for the
 // independent 72,853-vector replay. No production module supplies these
 // expected values, and no copy of its equation is used as the test oracle.
 const vectors=[
  [1483,69,0,140],[1483,70,0,146],[1483,72,8,186],
  [1483,79,8,189],[1483,80,8,197],[1483,120,8,253],
  [1483,130,8,269],[1483,200,10,424],
  [1,50,5,93],[1,50,7,104],[2602,30,2,23],[2802,30,2,48]
 ];
 for(const [id,str,grade,expected] of vectors){
  const result=C.weaponAttackPreview({str,weapon:items[id],grade,
   weaponPlus:tables.weaponPlus});
  assert.ok(result,'weapon '+id);
  assert.equal(result.known,expected,'weapon '+id+', STR '+str+', +'+grade);
 }
});
