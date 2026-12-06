import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const scope={};
for(const p of ['pandora-studio-remaked-buffs.js','pandora-os-character-calculator.js'])
 Function('window',read(p))(scope);
const C=scope.PandoraOSCalculator;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const originalCaster={enabled:true,jobKey:'ENCHANTER',
 classCaps:classes.ENCHANTER.branchCaps,
 spi:134,blessing:90,hymn:30,exorcism:26};
function hero({selected=[],caster=originalCaster,skillCatalog=skills,
 buffs={},raceData=null}={}){
 return C.base({
  classData:classes.WARRIOR,
  raceData:raceData||{vit:40,str:50,agi:30,dex:20,spi:70,int:15},
  jobData:zero,allocation:zero,level:45,
  attributeBuffs:{priestEnabled:true,remakedSkillIds:selected,...buffs},
  combatContext:{jobKey:'WARRIOR',skillCatalog,
   branchMasteries:{},externalPriest:caster}});
}
test('Sage Song reduces recipient cooldown INDEX, not cast speed or speculative seconds',()=>{
 const a=hero(),b=hero({selected:[340004001]});
 const source=C.priestCastPreviews({...originalCaster,skills});
 assert.ok(a?.combat&&b?.combat);
 assert.equal(source.sageCooldownDelta,-47);
 assert.equal(source.sage,16);
 assert.equal(b.combat.priestSong.sageElementDamage,source.sage);
 assert.equal(b.combat.priestSong.sageCooldownDelta,source.sageCooldownDelta);
 assert.equal(b.combat.cooldownParts.base,a.combat.cooldown);
 assert.equal(b.combat.cooldownParts.sageSong,source.sageCooldownDelta);
 assert.equal(b.combat.cooldown,a.combat.cooldown+source.sageCooldownDelta);
 assert.equal(b.combat.castTime.known,a.combat.castTime.known);
 assert.equal(b.combat.castingSpeed.known,a.combat.castingSpeed.known);
 assert.equal(b.combat.cooldownParts.verified,false);
 assert.ok(b.combat.cooldownParts.excluded.includes('final per-skill cooldown seconds'));
});
test('caster SPR and Hymn affect Sage Song on same recipient; inactive or ineligible caster does not',()=>{
 const low=hero({selected:[340004001],caster:{...originalCaster,spi:80,hymn:30}});
 const high=hero({selected:[340004001],caster:{...originalCaster,spi:180,hymn:60}});
 assert.ok(high.combat.priestSong.sageElementDamage>
  low.combat.priestSong.sageElementDamage);
 assert.ok(high.combat.cooldown<low.combat.cooldown);
 for(const caster of [
  {...originalCaster,enabled:false},
  {...originalCaster,blessing:70},
  {...originalCaster,hymn:29},
  {...originalCaster,jobKey:'WARRIOR',classCaps:classes.WARRIOR.branchCaps}
 ]){
  const none=hero(),testResult=hero({selected:[340004001],caster});
  assert.equal(testResult.combat.cooldown,none.combat.cooldown);
  assert.equal(testResult.combat.priestSong.sageElementDamage,0);
 }
});
test('updated OS BENCH vector replays a new cooldown model; unknown channels fail closed',()=>{
 const forged=structuredClone(skills);
 const row=forged['340004003'].funcs.find(x=>x.ep==='EP_SKILL_BENCH_FIN');
 row.fv1[2]++;
 const check=C.priestCastPreviews({...originalCaster,skills:forged});
 const previous=C.priestCastPreviews({...originalCaster,skills});
 assert.equal(check.sageCooldownDelta,previous.sageCooldownDelta+1);
 assert.equal(check.sage,previous.sage);
 const baseline=hero();
 const result=hero({selected:[340004001],skillCatalog:forged});
 assert.equal(result.combat.cooldown,
  baseline.combat.cooldown+check.sageCooldownDelta);
 assert.equal(result.combat.priestSong.sageCooldownDelta,check.sageCooldownDelta);
 const unsupported=structuredClone(forged);
 unsupported['340004003'].funcs.find(x=>x.ep==='EP_SKILL_BENCH_FIN').fv2[0]=1;
 assert.equal(C.priestCastPreviews({...originalCaster,skills:unsupported})
  .sageCooldownDelta,null);
 const rejected=hero({selected:[340004001],skillCatalog:unsupported});
 assert.equal(rejected.combat.cooldown,baseline.combat.cooldown);
 assert.equal(rejected.combat.priestSong.sageCooldownDelta,0);
});
test('Enchantment modifies current weapon aura and elemental spell damage, NOT general physical attack',()=>{
 const buff=hero({selected:[320011001]});
 const none=hero();
 const preview=C.priestCastPreviews({...originalCaster,skills});
 assert.ok(preview.enchantAuraRate>0);
 assert.ok(preview.enchantAuraFlat>0);
 assert.ok(preview.enchantElementRate>0);
 assert.equal(buff.priestApplied.priestEnchantment?.rate,preview.enchantAuraRate);
 assert.equal(buff.priestApplied.priestEnchantment?.flat,preview.enchantAuraFlat);
 assert.equal(buff.priestApplied.priestEnchantment?.magicRate,preview.enchantElementRate);
 assert.equal(buff.combat.attack?.known,none.combat.attack?.known);
 assert.equal(buff.combat.magicAttack?.known,none.combat.magicAttack?.known);
 const funcs=skills['320011001'].funcs.map(x=>x.ep);
 assert.deepEqual(funcs,['EP_AURADAMAGE_SCALE','EP_AURADAMAGE_CONST',
  'EP_ELEMENT_DAMAGE_SCALE']);
 assert.ok(!funcs.some(ep=>ep==='EP_DAMAGERATE_CONST'||ep==='EP_DAMAGERATE_SCALE'));
});
test('supported OS Enchantment FV1 changes replay in active buffs; unknown FV2 fails closed',()=>{
 const base=C.priestCastPreviews({...originalCaster,skills});
 for(const [ep,key] of [
  ['EP_AURADAMAGE_SCALE','rate'],
  ['EP_AURADAMAGE_CONST','flat'],
  ['EP_ELEMENT_DAMAGE_SCALE','magicRate']
 ]){
  const modified=structuredClone(skills);
  modified['320011001'].funcs.find(x=>x.ep===ep).fv1[3]+=1;
  const result=hero({selected:[320011001],skillCatalog:modified});
  const enhanced=result.priestApplied.priestEnchantment;
  assert.ok(enhanced,ep+' remains a complete source-backed modeled buff');
  const label={rate:'enchantAuraRate',flat:'enchantAuraFlat',
   magicRate:'enchantElementRate'}[key];
  assert.equal(enhanced[key],base[label]+1,
   ep+' new confirmed source value must reach the selected buff');
  assert.equal(enhanced.verified,false,'server-stage parity remains unverified');
  const unknown=structuredClone(modified);
  unknown['320011001'].funcs.find(x=>x.ep===ep).fv2[0]=1;
  const rejected=hero({selected:[320011001],skillCatalog:unknown});
  assert.equal(rejected.priestApplied.priestEnchantment,null,
   ep+' unknown extra channel must not leave partial Enchantment');
 }
});
test('recipient base, NOT caster attack, drives War Cry, Mass Focus and Speedy Gale',()=>{
 const basic=hero();
 const altered=hero({raceData:{vit:40,str:90,agi:100,dex:75,spi:70,int:15}});
 assert.ok(basic?.combat&&altered?.combat);
 const get=value=>C.alliedRecipientPreviews({skillCatalog:skills,combat:value.combat});
 const before=get(basic),after=get(altered);
 for(const key of ['warCry','massConcentration','windAssist']){
  assert.ok(before[key]&&after[key],key);
  assert.ok(after[key].base>before[key].base,key);
  assert.ok(after[key].bonus>before[key].bonus,key);
 }
 assert.equal(before.warCry.bonus,10+Math.floor(before.warCry.base*.2));
 assert.equal(before.massConcentration.bonus,Math.floor(20+before.massConcentration.base*.15));
 assert.equal(before.windAssist.bonus,Math.floor(15+before.windAssist.base*.15));
 assert.deepEqual(before.divineBlessing,{bonus:25});
 assert.deepEqual(after.divineBlessing,{bonus:25});
});
test('selected received allies apply only to current character and Book keeps six separate pages',()=>{
 const base=hero();
 const cry=hero({buffs:{combatWarCry:true}});
 const focus=hero({selected:[100055001]});
 const wind=hero({buffs:{combatWindAssist:true}});
 const magic=hero({selected:[330004001]});
 assert.ok(cry.combat.attack.known>base.combat.attack.known);
 assert.ok(focus.combat.accuracy.known>base.combat.accuracy.known);
 assert.ok(wind.combat.dodge.known>base.combat.dodge.known);
 assert.ok(magic.resistances.elements.magic>base.resistances.elements.magic);
 const book=read('pandora-studio-hero-book.js');
 const app=read('pandora-studio-app.js');
 assert.match(book,/\['buffs','Усиления'\],\['effects','Эффекты умений'\]/);
 assert.match(book,/section\('Усиления от союзников','Ally buffs','party'\)/);
 assert.match(book,/section\('Усиления жреца','Priest buffs'\)/);
 const start=book.indexOf('function skillEffectsPage('),end=book.indexOf('function attackChapterGroups(',start);
 const effects=book.slice(start,end);
 assert.doesNotMatch(effects,/stage-skill-party-effects|Усиления союзников для этого героя/);
 assert.doesNotMatch(effects,/damageAgainstEnemy|stageBookDamageTarget|targetMonster/);
 assert.doesNotMatch(app,/ensureOgreSource|selectedDamageTargetId|targetSkillDamages/);
 assert.match(effects,/scalingSkillPreview\?\.\(/);
});

test('real fixed-party setter rejects unsupported new sources and removes either saved Divine alias without changing neighbours',()=>{
 const app=read('pandora-studio-app.js'),from=app.indexOf('function setAttributeBuff(key,value){'),
  to=app.indexOf('\nfunction budgetSummary(){',from);
 assert.ok(from>=0&&to>from);
 const ids=[100055001,320002001,330004001];
 const create=(id,mode,selected=false,alias=false)=>{
  const catalog={skills:structuredClone(skills),classes:structuredClone(classes)};
  if(mode==='level')catalog.skills[id].charLevel++;
  if(mode==='fv2')catalog.skills[id].funcs[0].fv2[3]=1;
  if(mode==='power')catalog.skills[id].powerStat='VIT';
  if(mode==='missing')delete catalog.skills[id];
  if(mode==='caster')for(const key of Object.keys(catalog.skills[id].classes))
   delete catalog.classes[key];
  if(mode==='classes')catalog.classes={};
  const attributeBuffs={guildAll:0,honorCuriosity:false,honorTitle:null,proelium:false,
   proeliumPotency:0,potionEffectsEnabled:false,guildLifeRecovery:0,guildManaRecovery:0,guildHealing:0,
   priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,priestBlessing:500,priestHymn:66,
   priestGratia:true,priestLapisMedio:true,priestEncouragement:true,
   allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
   remakedSkillIds:[320006001,330005001,340003001,...(selected&&!alias?[id]:[])].sort((a,b)=>a-b),
   resistanceSkillIds:alias?[330004001,410003001]:[410003001]};
  const state={attributeBuffs},calls={persist:0,preview:0};
  const setter=Function('state','window','catalog','persist','previewBaseStats',
   'renderOriginStats','renderOriginVitals',app.slice(from,to)+';return setAttributeBuff;')(
    state,scope,catalog,()=>calls.persist++,()=>{calls.preview++;return{}},()=>{},()=>{});
  return{state,calls,setter};
 };
 for(const id of ids)for(const mode of ['level','fv2','power','missing','caster','classes']){
  const {state,calls,setter}=create(id,mode),before=structuredClone(state);
  setter('legacySkill:'+id,true);
  assert.deepEqual(state,before,id+' '+mode+' cannot select an unavailable source');
  assert.deepEqual(calls,{persist:0,preview:0},'Rejected enable performs no write or recalculation');
  for(const alias of id===330004001?[false,true]:[false]){
   const fixture=create(id,mode,true,alias),expected=structuredClone(fixture.state);
   expected.attributeBuffs.remakedSkillIds=expected.attributeBuffs.remakedSkillIds.filter(x=>x!==id);
   if(id===330004001)expected.attributeBuffs.resistanceSkillIds=
    expected.attributeBuffs.resistanceSkillIds.filter(x=>x!==id);
   fixture.setter('legacySkill:'+id,false);
   assert.deepEqual(fixture.state,expected,id+' '+mode+' removes only the requested saved selection');
   assert.deepEqual(fixture.calls,{persist:1,preview:1});
  }
 }
 for(const id of ids){
  const {state,calls,setter}=create(id,'current'),before=structuredClone(state);
  setter('legacySkill:'+id,true);
  before.attributeBuffs.remakedSkillIds.push(id);before.attributeBuffs.remakedSkillIds.sort((a,b)=>a-b);
  assert.deepEqual(state,before,'A current source enables without changing caster profiles or neighbours');
  assert.deepEqual(calls,{persist:1,preview:1});
 }
});
