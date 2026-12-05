import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
const W=host.PandoraWikiSkillInsights;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
test('Composite encyclopedia evidence rejects drift in direct and linked status source actions',()=>{
 const inspect=(id,skillCatalog)=>W.inspect({skillCatalog,classes,id,calculator:{}});
 for(const [id,nodes] of [[410002001,[410002001,500000005]],
  [430053001,[430053001,430053002]], [410004001,[410004001]]]){
  for(const nodeId of nodes){
   for(const slot of [0,1]){
    const changed=structuredClone(skills);
    const effect=changed[String(nodeId)].funcs[slot];
    if(!effect)continue;
    effect.fv1[0]+=1;
    assert.equal(inspect(id,changed),null,id+' changed action '+nodeId+' slot '+slot);
   }
   const missing=structuredClone(skills);
   delete missing[String(nodeId)];
   assert.equal(inspect(id,missing),null,id+' missing action '+nodeId);
  }
 }
});
test('Encyclopedia shows verified linked actions; Book does not import reference notes',()=>{
 const wiki=id=>W.inspect({skillCatalog:skills,classes,id,calculator:{}});
 const fire=wiki(410002001),rot=wiki(430053001),bomb=wiki(410004001);
 assert.deepEqual(fire.paths,[[410002001,500000005]]);
 assert.deepEqual(rot.paths,[[430053001,430053002]]);
 assert.deepEqual(bomb.paths,[]);
 assert.match(fire.notes[0].ru,/ожог/);
 assert.match(rot.notes[0].ru,/восстановление ОЗ/);
 assert.match(bomb.notes[0].en,/delayed/);
 assert.equal(fire.sourceOnly,true);
 for(const evidence of [fire,rot,bomb])assert.equal(evidence.finalAmount,null);
 const broken=structuredClone(skills);
 broken['430053002'].funcs[1].fv2[3]=6;
 assert.equal(W.inspect({skillCatalog:broken,classes,id:430053001,calculator:{}}),null);
 const book=read('pandora-studio-hero-book.js');
 assert.doesNotMatch(book,/прямой удар|Средний прямой урон по цели|targetMonsterId/);
 assert.doesNotMatch(book,/stage-target-damage-row|stageBookDamageTarget|damageTargetSearchQuery|targetMonsterChoices|damageAgainstEnemy/);
 assert.doesNotMatch(book,/nextHitImprovements|nextHitParts|hitResult|targetMagicResistance|targetSkillDamages|targetMaxLife|targetAverageLifePercent/);
 const app=read('pandora-studio-app.js');
 assert.doesNotMatch(app,/currentDamageTargetChoices|selectedDamageTargetId|ensureOgreSource|targetSkillDamages|supportedSkillHits/);
 assert.match(book,/scalingSkillPreview\?\.\(/);
 assert.match(book,/function skillEffectsPage\(/);
 assert.match(book,/Усиления от союзников/);
 assert.match(book,/gameTerms\.branchLabels/);
 assert.match(book,/gameTerms\.englishBranches/);
 assert.doesNotMatch(book,/stage-material-actions|function materialSkillResults\(/);
});
