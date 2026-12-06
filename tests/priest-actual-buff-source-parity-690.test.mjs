import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator,skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const source={enabled:true,spi:134,blessing:90,hymn:30};
const ctx=(selected,modified=skills)=>C.base({
 classData:classes.WARRIOR,
 raceData:{vit:40,str:50,agi:30,dex:20,spi:70,int:15},
 jobData:z,allocation:z,level:45,
 attributeBuffs:{priestEnabled:true,priestGratia:true,
  priestLapisMedio:true,remakedSkillIds:selected},
 combatContext:{jobKey:'WARRIOR',skillCatalog:modified,
  branchMasteries:{},externalPriest:source}
});
test('selected active priest DEF and song bonuses equal same source-gated book previews',()=>{
 const cast=C.priestCastPreviews({...source,skills});
 const act=ctx([340001001,340004001]);
 assert.equal(act.combat.defense.priestBonus,cast.lapisMedio);
 assert.equal(act.combat.attackSpeed.priestBonus,cast.gratia);
 assert.equal(act.combat.priestSong.minstrel,cast.minstrel);
 assert.equal(act.combat.priestSong.sageElementDamage,cast.sage);
 assert.deepEqual([cast.lapisMedio,cast.minstrel,cast.sage],[12,24,16]);
});
test('valid updated OS Lapis FV1 reaches both Hero Book and actual selected DEF buff',()=>{
 const forged=structuredClone(skills);
 forged['320008001'].funcs[0].fv1[0]+=1;
 const applied=ctx([],forged);
 assert.equal(applied.priestCast.lapisMedio,13);
 assert.equal(applied.combat.defense.priestBonus,13);
 assert.equal(applied.priestCast.gratia,22);
 assert.equal(applied.combat.attackSpeed.priestBonus,22);
 const untrusted=structuredClone(forged);
 untrusted['320008001'].funcs[0].fv1[1]=1;
 const rejected=ctx([],untrusted);
 assert.equal(rejected.priestCast.lapisMedio,null);
 assert.equal(rejected.combat.defense.priestBonus,0);
});
test('unexpected second OS vector term fails closed for previews AND selected effects',()=>{
 const forgeries=[
  ['320007001','EP_ATTACKINTERVAL_SCALE','gratia'],
  ['320008001','EP_ARMORCLASS_CONST','lapisMedio'],
  ['320011001','EP_AURADAMAGE_SCALE','enchantAuraRate'],
  ['330051001','EP_AURAHOLY_CONSTANT','holyWeapon'],
  ['340001003','EP_TOHIT_CONST','minstrel'],
  ['340004003','EP_ELEMENT_DAMAGE_SCALE','sage']
 ];
 for(const [id,ep,key] of forgeries){
  const forged=structuredClone(skills),effect=forged[id].funcs.find(f=>f.ep===ep);
  assert.ok(effect,id+' '+ep);
  effect.fv2[0]=1;
  const cast=C.priestCastPreviews({...source,skills:forged});
  assert.equal(cast[key],null,'unsupported OS fv2 must not be silently ignored: '+id);
  const applied=ctx([330051001,320011001,340001001,340004001],forged);
  if(key==='gratia')assert.equal(applied.combat.attackSpeed.priestBonus,0);
  if(key==='lapisMedio')assert.equal(applied.combat.defense.priestBonus,0);
  if(key==='holyWeapon')assert.equal(applied.auraDamage.elements.light,undefined);
  if(key==='enchantAuraRate')assert.equal(applied.priestApplied.priestEnchantment,null);
  if(key==='minstrel')assert.equal(applied.combat.priestSong.minstrel,0);
  if(key==='sage')assert.equal(applied.combat.priestSong.sageElementDamage,0);
 }
});
test('multiple independent priests or altered source cannot change character by preview alone',()=>{
 const original=JSON.stringify(skills);
 const off=C.base({
  classData:classes.WARRIOR,
  raceData:{vit:40,str:50,agi:30,dex:20,spi:70,int:15},
  jobData:z,allocation:z,level:45,
  attributeBuffs:{priestEnabled:true,priestGratia:false,priestLapisMedio:false,
   remakedSkillIds:[]},
  combatContext:{jobKey:'WARRIOR',skillCatalog:skills,
   branchMasteries:{},externalPriest:source}
 });
 assert.equal(off.combat.defense.priestBonus,0);
 assert.equal(off.combat.attackSpeed.priestBonus,0);
 assert.equal(off.combat.priestSong.sageElementDamage,0);
 assert.equal(JSON.stringify(skills),original);
});

const priestRoots=[
 [320007001,['gratia']],[320008001,['lapisMedio']],
 [320012001,['encouragement']],[320003001,['groupBarrier']],
 [330051001,['holyWeapon']],
 [320011001,['enchantAuraRate','enchantAuraFlat','enchantElementRate']],
 [340001001,['minstrel']],[340004001,['sage','sageCooldownDelta']]
];
const receiver={vit:40,str:50,agi:30,dex:20,spi:70,int:15};
const currentPriest={...source,jobKey:'ENCHANTER',
 classCaps:classes.ENCHANTER.branchCaps,benevolence:0,exorcism:26};
const selectedPriest={priestEnabled:true,priestEncouragement:true,
 priestGratia:true,priestLapisMedio:true,
 remakedSkillIds:[320003001,330051001,320011001,340001001,340004001]};
const fullPriest=(catalog=skills,priest=currentPriest,extra={},job='WARRIOR',level=45)=>C.base({
 classData:classes[job],raceData:receiver,jobData:z,allocation:z,level,
 attributeBuffs:selectedPriest,combatContext:{jobKey:job,
  skillCatalog:catalog,allyClasses:classes,branchMasteries:{},
  weapon:{kind:'1H_SWORD',W:90},externalPriest:priest,...extra}
});
const appliedPriest=r=>({gratia:r.combat.attackSpeed.priestBonus,
 lapisMedio:r.combat.defense.priestBonus,encouragement:r.stats.str-receiver.str,
 groupBarrier:r.priestApplied.groupBarrier,holyWeapon:r.priestApplied.holyWeapon,
 enchantAuraRate:r.priestApplied.priestEnchantment?.rate??0,
 enchantAuraFlat:r.priestApplied.priestEnchantment?.flat??0,
 enchantElementRate:r.priestApplied.priestEnchantment?.magicRate??0,
 minstrel:r.combat.priestSong.minstrel,sage:r.combat.priestSong.sageElementDamage,
 sageCooldownDelta:r.combat.priestSong.sageCooldownDelta});

test('eight source gates agree with actual effects and reject changed acquisition or effect channels',()=>{
 const baseline=appliedPriest(fullPriest());
 assert.deepEqual(baseline,{gratia:22,lapisMedio:12,encouragement:9,
  groupBarrier:-28,holyWeapon:10,enchantAuraRate:54,enchantAuraFlat:20,
  enchantElementRate:28,minstrel:24,sage:16,sageCooldownDelta:-47});
 const changes=[
  ['branch',s=>{s.branch='darkness'}],
  ['raw branch',s=>{s.branchRaw='PRAYER_DARKNESS'}],
  ['power stat',s=>{s.powerStat='STR'}],
  ['weapon dependency',s=>{s.weaponUse=['STAFF']}],
  ['damage dependency',s=>{s.damage={}}],
  ['acquisition level',s=>{s.reqLevel=999}],
  ['acquisition mode',s=>{s.isLevelBased=!s.isLevelBased}],
  ['extra effect vector',s=>{s.funcs[0].fv3=[9,0,0,0]}],
  ['sparse second vector',s=>{delete s.funcs[0].fv2[0]}],
  ['null effect',s=>{s.funcs[0]=null}],
  ['null side effect',s=>{s.funcs[s.funcs.length-1]=null}]
 ];
 let compared=0;
 for(const [id,fields] of priestRoots)for(const [label,mutate] of changes){
  const changed=structuredClone(skills);mutate(changed[id]);
  const actual=fullPriest(changed),applied=appliedPriest(actual);
  assert.equal(actual.priestAvailability.skills[id],false,id+' '+label);
  for(const field of fields){
   assert.equal(actual.priestCast[field],null,id+' '+label+' preview '+field);
   assert.equal(applied[field],0,id+' '+label+' actual '+field);
  }
  for(const [,otherFields] of priestRoots)for(const field of otherFields){
   if(!fields.includes(field))assert.equal(applied[field],baseline[field],
    id+' '+label+' keeps unrelated '+field);
  }
  compared++;
 }
 assert.equal(compared,88);
});

test('priest source availability exposes validated external caster caps independently of saved profile',()=>{
 const before=JSON.stringify({skills,classes});
 const got=C.priestSourceAvailability({skillCatalog:skills,classCatalog:classes});
 assert.equal(got.casterClass,'ENCHANTER');
 assert.equal(got.valid,true);
 assert.deepEqual(got.classCaps,{blessing:90,hymn:65,exorcism:30,benevolence:55});
 assert.deepEqual(got.skills,Object.fromEntries(priestRoots.map(([id])=>[id,true])));
 assert.deepEqual(got.requirements[320012001],[{branch:'blessing',amount:61}]);
 assert.deepEqual(got.requirements[340004001],[
  {branch:'blessing',amount:71},{branch:'hymn',amount:30}]);
 assert.deepEqual(got.requirements[320011001],[]);
 assert.deepEqual(JSON.parse(JSON.stringify(got)),got);
 got.classCaps.blessing=500;got.requirements[320012001][0].amount=0;
 assert.equal(JSON.stringify({skills,classes}),before,'returned caps/requirements are owned copies');
 const onlyEnchanter=Object.assign(Object.create(null),{ENCHANTER:classes.ENCHANTER});
 assert.deepEqual(C.priestSourceAvailability({skillCatalog:skills,
  classCatalog:onlyEnchanter}).skills,
  Object.fromEntries(priestRoots.map(([id])=>[id,true])));
 for(const [branch,cap,unavailable] of [
  ['blessing',60,[320012001,340004001]],['hymn',29,[340004001]],
  ['exorcism',25,[330051001]]
 ]){
  const changed=structuredClone(classes);changed.ENCHANTER.branchCaps[branch]=cap;
  const available=C.priestSourceAvailability({skillCatalog:skills,classCatalog:changed});
  assert.equal(available.valid,true,'numeric source cap stays editable');
  for(const [id] of priestRoots)assert.equal(available.skills[id],!unavailable.includes(id),
   branch+' '+cap+' '+id);
 }
 for(const invalid of [null,false,'134',[],{},501,90.5]){
  const profile={...currentPriest,spi:invalid};
  const actual=fullPriest(skills,profile);
  assert.equal(actual.priestAvailability.valid,false);
  assert.ok(Object.values(appliedPriest(actual)).every(value=>value===0));
  assert.deepEqual(C.priestSourceAvailability({skillCatalog:skills,classCatalog:classes}).skills,
   Object.fromEntries(priestRoots.map(([id])=>[id,true])),
   'raw profile validity is separate from the source-only contract');
 }
});

test('ordinary external caster catalog and supplied class caps must have owned identity and bounds',()=>{
 const mutations=[
  ['missing class',c=>{delete c.ENCHANTER}],
  ['wrong class id',c=>{c.ENCHANTER.id='CLERIC'}],
  ['missing class id',c=>{delete c.ENCHANTER.id}],
  ['inherited class',c=>{const row=c.ENCHANTER;delete c.ENCHANTER;
   Object.setPrototypeOf(c,{ENCHANTER:row})}],
  ['inherited class id',c=>{delete c.ENCHANTER.id;
   Object.setPrototypeOf(c.ENCHANTER,{id:'ENCHANTER'})}],
  ['inherited caps',c=>{const caps=c.ENCHANTER.branchCaps;
   delete c.ENCHANTER.branchCaps;Object.setPrototypeOf(c.ENCHANTER,{branchCaps:caps})}],
  ['inherited cap',c=>{delete c.ENCHANTER.branchCaps.blessing;
   Object.setPrototypeOf(c.ENCHANTER.branchCaps,{blessing:90})}],
  ['string cap',c=>{c.ENCHANTER.branchCaps.blessing='90'}]
 ];
 for(const [label,mutate] of mutations){
  const changed=structuredClone(classes);mutate(changed);
  const available=C.priestSourceAvailability({skillCatalog:skills,classCatalog:changed});
  assert.equal(available.valid,false,label);
  assert.equal(available.classCaps,null,label);
  assert.ok(Object.values(available.skills).every(value=>value===false),label);
  const actual=fullPriest(skills,currentPriest,{allyClasses:changed});
  assert.equal(actual.priestAvailability.valid,false,label);
  assert.ok(Object.values(appliedPriest(actual)).every(value=>value===0),label);
 }
 for(const classCatalog of [undefined,null,false,[],{},'ENCHANTER']){
  assert.equal(C.priestSourceAvailability({skillCatalog:skills,classCatalog}).valid,false);
  assert.ok(Object.values(appliedPriest(fullPriest(skills,currentPriest,
   {allyClasses:classCatalog}))).every(value=>value===0),
   'explicit malformed class catalog is not legacy omission');
 }
 const inherited={...currentPriest,blessing:500};delete inherited.classCaps;
 Object.setPrototypeOf(inherited,{classCaps:classes.ENCHANTER.branchCaps});
 const legacyArgs={classData:classes.WARRIOR,raceData:receiver,
  jobData:z,allocation:z,level:45,attributeBuffs:selectedPriest,
  combatContext:{jobKey:'WARRIOR',skillCatalog:skills,
   weapon:{kind:'1H_SWORD',W:90},externalPriest:inherited}};
 const rejected=C.base(legacyArgs);
 assert.equal(rejected.priestAvailability.valid,false,'inherited caps are supplied, not absent');
 assert.ok(Object.values(appliedPriest(rejected)).every(value=>value===0));
 const legacy=C.base({...legacyArgs,combatContext:{...legacyArgs.combatContext,
  externalPriest:source}});
 assert.deepEqual(appliedPriest(legacy),appliedPriest(fullPriest()),
  'genuinely omitted class catalog and caps preserve the established direct API');
});

test('owned source records and dense three-stage graphs are required by previews and real priest effects',()=>{
 const inherit=(value,key)=>{
  const inherited=value[key];delete value[key];
  Object.setPrototypeOf(value,Object.assign(Object.create(Object.getPrototypeOf(value)),
   {[key]:inherited}));
 };
 const roots=[
  ['missing root',(c,id)=>{delete c[id]}],
  ['inherited root',(c,id)=>{inherit(c,id)}],
  ['inherited id',(c,id)=>{inherit(c[id],'id')}],
  ['inherited source classes',(c,id)=>{inherit(c[id],'classes')}],
  ['inherited class flags',(c,id)=>{c[id].classes=Object.create(c[id].classes)}],
  ['inherited requirements',(c,id)=>{inherit(c[id],'reqs')}],
  ['inherited functions',(c,id)=>{inherit(c[id],'funcs')}],
  ['sparse functions',(c,id)=>{delete c[id].funcs[0]}],
  ['inherited effect',(c,id)=>{inherit(c[id].funcs,0)}],
  ['inherited first vector',(c,id)=>{inherit(c[id].funcs[0],'fv1')}],
  ['sparse first vector',(c,id)=>{delete c[id].funcs[0].fv1[0]}],
  ['inherited first coefficient',(c,id)=>{inherit(c[id].funcs[0].fv1,0)}]
 ];
 const cases=priestRoots.flatMap(([id,fields])=>roots.map(([label,change])=>
  ({id,fields,label,change:c=>change(c,id)})));
 for(const [root,fields] of priestRoots.filter(([id])=>[340001001,340004001].includes(id)))
 for(const id of [root+1,root+2])for(const [label,change] of [
  ['missing child',c=>{delete c[id]}],
  ['inherited child',c=>{inherit(c,id)}],
  ['child branch',c=>{c[id].branch='blessing'}],
  ['child raw branch',c=>{c[id].branchRaw='PRAYER_BLESS'}],
  ['child power stat',c=>{c[id].powerStat='STR'}],
  ['child prerequisite',c=>{c[id].prereq=root}],
  ['child classes',c=>{c[id].classes.ENCHANTER=1}],
  ['sparse child vector',c=>{delete c[id].funcs[0].fv1[0]}],
  ['sparse child second vector',c=>{delete c[id].funcs[0].fv2[0]}]
 ])cases.push({id:root,fields,label:id+' '+label,change});
 let checked=0;
 for(const {id,fields,label,change} of cases){
  const modified=structuredClone(skills);change(modified);
  const available=C.priestSourceAvailability({skillCatalog:modified,classCatalog:classes});
  assert.equal(available.skills[id],false,id+' '+label+' source-only gate');
  assert.deepEqual(available.requirements[id],[],id+' '+label+' untrusted requirements');
  const actual=fullPriest(modified),amounts=appliedPriest(actual);
  for(const field of fields){
   assert.equal(actual.priestCast[field],null,id+' '+label+' preview '+field);
   assert.equal(amounts[field],0,id+' '+label+' applied '+field);
  }
  checked++;
 }
 assert.equal(checked,132);
});

test('current external priest profile remains independent of recipient class and preserves raw invalid inputs',()=>{
 const baseline=appliedPriest(fullPriest());
 let receivers=0;
 for(const job of Object.keys(classes))for(const level of [1,45,55]){
  assert.deepEqual(appliedPriest(fullPriest(skills,currentPriest,{},job,level)),baseline,
   job+' level '+level+' receives the same independent caster effect');
  receivers++;
 }
 assert.equal(receivers,84);
 const inherit=(value,key)=>{
  const inherited=value[key];delete value[key];
  Object.setPrototypeOf(value,{[key]:inherited});
 };
 for(const field of ['spi','blessing','hymn'])for(const raw of [
  null,false,'',String(currentPriest[field]),[],[currentPriest[field]],{},
  NaN,Infinity,-1,1.5,501
 ]){
  const profile={...currentPriest,[field]:raw};
  const actual=fullPriest(skills,profile);
  assert.equal(actual.priestAvailability.valid,false,field+' '+String(raw));
  assert.ok(Object.values(appliedPriest(actual)).every(value=>value===0));
  assert.equal(profile[field],raw,'model never normalizes saved '+field);
 }
 for(const field of ['enabled','spi','blessing','hymn']){
  const profile={...currentPriest};inherit(profile,field);
  const actual=fullPriest(skills,profile);
  assert.equal(actual.priestAvailability.valid,false,'inherited '+field);
  assert.ok(Object.values(appliedPriest(actual)).every(value=>value===0));
 }
 const modified=structuredClone(skills);
 for(const [id] of priestRoots){
  modified[id].name='Updated label '+id;modified[id].mana++;
  modified[id].cooldown++;
 }
 assert.deepEqual(appliedPriest(fullPriest(modified)),baseline,
  'descriptive and unused resource metadata do not change known recipient formulas');
});
