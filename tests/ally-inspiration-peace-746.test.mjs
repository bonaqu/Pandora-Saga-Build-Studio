import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
Function('window',read('pandora-studio-remaked-buffs.js'))(host);
const C=host.PandoraOSCalculator;
const B=host.PandoraRemakedBuffs;
const skills=JSON.parse(read('data/catalog-history/pre-2026-11-15/skills.json'));
const classes=JSON.parse(read('data/catalog-history/pre-2026-11-15/classes.json'));
const currentSkills=JSON.parse(read('data/os/skills.json'));
const currentClasses=JSON.parse(read('data/os/classes.json'));
const peaceId=340003001;
const peaceSource=(catalog=currentSkills,classCatalog=currentClasses)=>
 C.alliedBuffSource({id:peaceId,skillCatalog:catalog,classCatalog});
const peaceChoice=(catalog=currentSkills,classCatalog=currentClasses,recipient={})=>
 B.choices({skills:catalog,classCatalog,jobKey:'WARRIOR',level:1,
  selected:[peaceId],...recipient}).find(row=>row.id===peaceId);
const peacePreview=(catalog=currentSkills,classCatalog=currentClasses,profile={})=>
 C.alliedPeaceSongPreview({spi:134,hymn:30,skills:catalog,classes:classCatalog,...profile});
const inherited=(object,key)=>{
 const value=object[key];delete object[key];
 Object.setPrototypeOf(object,{[key]:value});
};

test('Inspiration: canonical OS 50 means half the normal casting time, not an unknown number',()=>{
 const spell=skills['320006001'];
 assert.equal(spell.name,'Воодушевление');
 assert.deepEqual(spell.funcs.find(f=>f.ep==='EP_SKILL_DELAY_FIN').fv1,[0,0,0,50]);
 assert.deepEqual(C.alliedInspirationPreview({skillCatalog:skills}),{
  id:320006001,castTimePercent:50,castTimeReductionPercent:50,
  speedMultiplier:2,sourceConfirmed:true
 });
 const changed=structuredClone(skills);
 changed['320006001'].funcs[1].fv2[3]=1;
 assert.equal(C.alliedInspirationPreview({skillCatalog:changed}),null);
});

test('Peace Song: only allied Cleric with Healing 61 can provide the source-based magnitude',()=>{
 const spell=skills['340003001'];
 assert.equal(spell.name,'Песнь мира');
 assert.deepEqual(spell.reqs,[
  {branch:'benevolence',amount:61},{branch:'hymn',amount:30}]);
 assert.equal(classes.ENCHANTER.branchCaps.benevolence,55);
 assert.equal(classes.CLERIC.branchCaps.benevolence,90);
 assert.equal(classes.CLERIC.branchCaps.hymn,45);
 const args={spi:134,hymn:30,skills,classes};
 const result=C.alliedPeaceSongPreview(args);
 assert.equal(result?.value,99);
 assert.equal(result?.requiredHealing,61);
 assert.equal(result?.casterClass,'CLERIC');
 assert.equal(C.alliedPeaceSongPreview({...args,spi:135})?.value,100);
 assert.equal(C.alliedPeaceSongPreview({...args,hymn:45})?.value,103);
 assert.equal(C.alliedPeaceSongPreview({...args,hymn:29}),null);
 assert.equal(C.alliedPeaceSongPreview({...args,hymn:46}),null);
 const changed=structuredClone(skills);
 changed['340003003'].funcs.find(f=>f.ep==='EP_DAMAGE_CLEAR').fv1[3]=11;
 assert.equal(C.alliedPeaceSongPreview({...args,skills:changed})?.value,100,
  'a same-shape official coefficient update must replay using Remaked floors');
 const unsupported=structuredClone(changed);
 unsupported['340003003'].funcs.find(f=>f.ep==='EP_DAMAGE_CLEAR').fv1[1]=1;
 assert.equal(C.alliedPeaceSongPreview({...args,skills:unsupported}),null,
  'new level dependency has no model and must fail closed');
});

test('Peace source gate is shared with choices and profile preview for current and archived catalogs',()=>{
 for(const [catalog,classCatalog] of [[currentSkills,currentClasses],[skills,classes]]){
  const before=JSON.stringify({catalog,classCatalog});
  const source=peaceSource(catalog,classCatalog);
  assert.equal(source?.id,peaceId);
  assert.equal(source?.record,catalog[String(peaceId)]);
  assert.equal(source?.fv1,catalog['340003003'].funcs[0].fv1);
  assert.equal(source?.casterClass,'CLERIC');
  assert.equal(source?.requiredHealing,61);
  assert.equal(source?.minimumHymn,30);
  assert.equal(source?.maximumHymn,45);
  assert.equal(peaceChoice(catalog,classCatalog).available,true);
  assert.equal(peacePreview(catalog,classCatalog)?.value,99);
  for(const profile of [{spi:null},{spi:'134'},{spi:[]},{spi:NaN},{spi:501},
   {spi:-1},{spi:1.5},{hymn:null},{hymn:'30'},{hymn:29},{hymn:46}]){
   assert.equal(peacePreview(catalog,classCatalog,profile),null);
   assert.ok(peaceSource(catalog,classCatalog),
    'invalid saved profile cannot hide its valid source or prevent correcting the field');
   assert.equal(peaceChoice(catalog,classCatalog).available,true);
  }
  assert.equal(JSON.stringify({catalog,classCatalog}),before);
 }
 for(const classCatalog of [undefined,null,{},[],true,'classes']){
  assert.equal(C.alliedBuffSource({id:peaceId,skillCatalog:currentSkills,classCatalog}),null);
  assert.equal(B.choices({skills:currentSkills,classCatalog})
   .find(row=>row.id===peaceId).available,false);
  assert.equal(C.alliedPeaceSongPreview({spi:134,hymn:30,
   skills:currentSkills,classes:classCatalog}),null);
 }
 assert.equal(C.alliedPeaceSongPreview({spi:134,hymn:30,skills:currentSkills}),null);
 for(const id of [330005001,320006001,320001001,260006001,320004001])
  assert.ok(C.alliedBuffSource({id,skillCatalog:currentSkills}),
   'the five existing direct helper contracts retain omitted-catalog compatibility');
});

test('Peace rejects nonexistent, inherited and infeasible allied Cleric identities without borrowing recipient caps',()=>{
 const cases=[
  ['missing Cleric',c=>delete c.CLERIC],
  ['wrong Cleric id',c=>c.CLERIC.id='WARRIOR'],
  ['missing Cleric id',c=>delete c.CLERIC.id],
  ['inherited Cleric',c=>inherited(c,'CLERIC')],
  ['inherited Cleric id',c=>inherited(c.CLERIC,'id')],
  ['array Cleric',c=>c.CLERIC=Object.assign([],{...c.CLERIC})],
  ['null Cleric',c=>c.CLERIC=null],
  ['inherited caps',c=>inherited(c.CLERIC,'branchCaps')],
  ['missing caps',c=>delete c.CLERIC.branchCaps],
  ['array caps',c=>c.CLERIC.branchCaps=Object.assign([],{...c.CLERIC.branchCaps})],
  ['inherited Healing',c=>inherited(c.CLERIC.branchCaps,'benevolence')],
  ['inherited Hymn',c=>inherited(c.CLERIC.branchCaps,'hymn')],
  ['Healing cap 60',c=>c.CLERIC.branchCaps.benevolence=60],
  ['Hymn cap 29',c=>c.CLERIC.branchCaps.hymn=29],
  ['string Healing cap',c=>c.CLERIC.branchCaps.benevolence='90'],
  ['fractional Hymn cap',c=>c.CLERIC.branchCaps.hymn=45.5],
  ['NaN Healing cap',c=>c.CLERIC.branchCaps.benevolence=NaN],
  ['infinite Hymn cap',c=>c.CLERIC.branchCaps.hymn=Infinity],
  ['wrong Cleric plus feasible other class',c=>{
   c.CLERIC.id='WARRIOR';c.ENCHANTER.branchCaps.benevolence=90;
  }]
 ];
 for(const [name,mutate] of cases){
  const classCatalog=structuredClone(currentClasses);mutate(classCatalog);
  assert.equal(peaceSource(currentSkills,classCatalog),null,name);
  assert.equal(peacePreview(currentSkills,classCatalog),null,name);
  const choice=peaceChoice(currentSkills,classCatalog,{
   jobKey:'CLERIC',level:55,branchMasteries:{benevolence:90,hymn:45},
   branchCaps:{benevolence:90,hymn:45}});
  assert.equal(choice.available,false,name);
  assert.equal(choice.selected,true,name+' preserves the saved selection');
 }
 for(const hymn of [30,31,45,65]){
  const classCatalog=structuredClone(currentClasses);
  classCatalog.CLERIC.branchCaps.benevolence=61;
  classCatalog.CLERIC.branchCaps.hymn=hymn;
  assert.equal(peaceSource(currentSkills,classCatalog)?.maximumHymn,hymn);
  assert.equal(peacePreview(currentSkills,classCatalog,{hymn})?.hymn,hymn,
   'source cap controls the hypothetical profile without a frozen maximum');
  assert.equal(peacePreview(currentSkills,classCatalog,{hymn:hymn+1}),null);
 }
});

test('Peace validates owned source records and the full linked action graph before any numerical preview',()=>{
 const cases=[];
 for(const id of [340003001,340003002,340003003]){
  for(const [label,mutate] of [
   ['missing',s=>delete s[id]],
   ['inherited record',s=>inherited(s,String(id))],
   ['array record',s=>s[id]=Object.assign([],{...s[id]})],
   ['wrong id',s=>s[id].id=id+1],
   ['inherited id',s=>inherited(s[id],'id')],
   ['branch',s=>s[id].branch='blessing'],
   ['raw branch',s=>s[id].branchRaw='PRAYER_BLESS'],
   ['power stat',s=>s[id].powerStat='STR'],
   ['weapon',s=>s[id].weaponUse=['STAFF']],
   ['damage',s=>s[id].damage=1],
   ['prerequisite',s=>s[id].prereq=1],
   ['level',s=>s[id].charLevel=1],
   ['inherited classes',s=>inherited(s[id],'classes')],
   ['inherited requirements',s=>inherited(s[id],'reqs')],
   ['inherited funcs',s=>inherited(s[id],'funcs')],
   ['null funcs',s=>s[id].funcs=null],
   ['null action',s=>s[id].funcs[0]=null],
   ['inherited action ep',s=>inherited(s[id].funcs[0],'ep')],
   ['extra action field',s=>s[id].funcs[0].unknown=1],
   ['sparse FV1',s=>delete s[id].funcs[0].fv1[0]],
   ['inherited FV1 element',s=>{
    const vector=s[id].funcs[0].fv1;
    delete vector[0];Object.setPrototypeOf(vector,Object.assign(Object.create(Array.prototype),{0:0}));
   }],
   ['sparse FV2',s=>delete s[id].funcs[0].fv2[0]],
   ['inherited FV2',s=>inherited(s[id].funcs[0],'fv2')]
  ])cases.push([id+' '+label,mutate]);
 }
 cases.push(
  ['root only Cleric',s=>s[peaceId].classes={CLERIC:1}],
  ['root inherited class flag',s=>s[peaceId].classes=Object.create({CLERIC:1})],
  ['root class flag zero',s=>s[peaceId].classes.CLERIC=0],
  ['root unknown class',s=>s[peaceId].classes.UNKNOWN=1],
  ['root bad requirement',s=>s[peaceId].reqs[0].amount=60],
  ['root inherited requirement',s=>inherited(s[peaceId].reqs[0],'amount')],
  ['root extra requirement field',s=>s[peaceId].reqs[0].unknown=1],
  ['root inherited requirement element',s=>{
   const req=s[peaceId].reqs[0];delete s[peaceId].reqs[0];
   Object.setPrototypeOf(s[peaceId].reqs,Object.assign(Object.create(Array.prototype),{0:req}));
  }],
  ['root changed link',s=>s[peaceId].funcs[0].fv1[3]=340004002],
  ['middle changed link',s=>s['340003002'].funcs[0].fv1[3]=340004003],
  ['middle classes',s=>s['340003002'].classes={CLERIC:1}],
  ['terminal classes',s=>s['340003003'].classes={CLERIC:1}],
  ['terminal level channel',s=>s['340003003'].funcs[0].fv1[1]=1],
  ['terminal signed coefficient',s=>s['340003003'].funcs[0].fv1[0]=-1],
  ['terminal fractional coefficient',s=>s['340003003'].funcs[0].fv1[0]=60.5],
  ['terminal unsupported FV2',s=>s['340003003'].funcs[0].fv2[3]=1],
  ['terminal duplicate action',s=>s['340003003'].funcs.push(structuredClone(s['340003003'].funcs[0]))]
 );
 for(const [name,mutate] of cases){
  const catalog=structuredClone(currentSkills);mutate(catalog);
  assert.equal(peaceSource(catalog),null,name);
  assert.equal(peacePreview(catalog),null,name);
  const row=peaceChoice(catalog);
  assert.equal(row.available,false,name);
  assert.equal(row.selected,true,name+' keeps removal possible');
 }
});

test('Peace preserves source-driven coefficient floors and separates profile bounds from source validity',()=>{
 for(const [a,c,d] of [[60,30,10],[61,30,10],[60,31,10],[60,30,11],
  [0,0,0],[500,500,5000]]){
  const catalog=structuredClone(currentSkills);
  catalog['340003003'].funcs[0].fv1=[a,0,c,d];
  assert.ok(peaceSource(catalog));
  assert.equal(peaceChoice(catalog).available,true);
  for(const spi of [0,1,99,134,135,500])for(const hymn of [30,31,45]){
   assert.equal(peacePreview(catalog,currentClasses,{spi,hymn})?.value,
    d+Math.floor(spi*a/100)+Math.floor(hymn*c/100));
  }
 }
});

test('Peace remains external to every recipient and never introduces a character-sheet defense bonus',()=>{
 const zeros={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
 const stats={vit:40,str:50,agi:30,dex:20,spi:70,int:15};
 for(const [jobKey,classData] of Object.entries(currentClasses))for(const level of [1,20,45,55]){
  const recipient={jobKey,level,branchMasteries:{},branchCaps:classData.branchCaps,
   weapon:{id:1001,kind:'1H_SWORD',W:90}};
  assert.equal(peaceChoice(currentSkills,currentClasses,recipient).available,true);
  const args={classData,raceData:stats,jobData:zeros,allocation:zeros,level,
   combatContext:{...recipient,skillCatalog:currentSkills,allyClasses:currentClasses}};
  const plain=C.base({...args,attributeBuffs:{remakedSkillIds:[]}});
  const selected=C.base({...args,attributeBuffs:{remakedSkillIds:[peaceId],
   allyPeaceSpi:134,allyPeaceHymn:30}});
  assert.ok(plain);
  assert.deepEqual(selected,plain,jobKey+' '+level);
 }
});

test('Book keeps independent ally and priest setters with no redundant exorcism field',()=>{
 const book=read('pandora-studio-hero-book.js');
 const app=read('pandora-studio-app.js');
 const fields=book.slice(book.indexOf('const priestFields=make('),
  book.indexOf('priest.append(priestFields);'));
 for(const key of ['priestSpi','priestBlessing','priestHymn'])
  assert.match(fields,new RegExp(key));
 assert.doesNotMatch(fields,/\['priestExorcism'|\['priestBenevolence'/);
 assert.match(book,/const externalPriestSkill=\[320003001,320011001,330051001,/);
 assert.doesNotMatch(book,/340001001,340003001,340004001\]\.includes\(row\.id\)/);
 assert.match(book,/stage-ally-peace-fields/);
 assert.match(book,/selectedPriestIds\.has\(340003001\)/);
 assert.match(app,/exorcism:26/);
 assert.match(app,/allyPeaceHymn/);
});
