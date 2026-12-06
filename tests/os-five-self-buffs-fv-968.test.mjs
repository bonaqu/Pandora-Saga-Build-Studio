import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const host={};
Function('window',read('pandora-studio-remaked-buffs.js'))(host);
const B=host.PandoraRemakedBuffs;
const candidates=[
 {id:142051001,key:'coldBlood',field:'critical',ep:'EP_CRITICALRATE_CONST',
  ctx:{jobKey:'JUGGERNAUT',level:45,weapon:{kind:'1H_AXE'},
   branchMasteries:{brush:40}}},
 {id:260005001,key:'quickStep',field:'dodge',ep:'EP_AVOIDANCE_CONST',
  ctx:{jobKey:'SNIPER',level:45,branchMasteries:{warding:50},stats:{agi:100}}},
 {id:260008001,key:'avoidance',field:'dodge',ep:'EP_AVOIDANCE_CONST',
  ctx:{jobKey:'SNIPER',level:45,branchMasteries:{warding:50}}},
 {id:260002001,key:'lightness',field:'movement',ep:'EP_MOVESPEED_SCALE',
  ctx:{jobKey:'SNIPER',level:45,branchMasteries:{}}},
 {id:213702001,key:'swiftArrow',field:'attackSpeed',ep:'EP_ATTACKINTERVAL_SCALE',
  ctx:{jobKey:'SNIPER',level:45,weapon:{kind:'CROSSBOW'},branchMasteries:{}}}
];
const selected=({id,ctx:options},source=skills)=>B.applied({skills:source,
 branchCaps:classes[options.jobKey].branchCaps,selected:[id],...options});
const chosen=({id,ctx:options},source=skills)=>B.choices({skills:source,
 branchCaps:classes[options.jobKey].branchCaps,...options}).find(row=>row.id===id);
const modify=(id,ep,fn)=>{
 const copy=structuredClone(skills);
 const fx=copy[id].funcs.find(f=>f.ep===ep);
 assert.ok(fx,id+' '+ep);
 fn(fx,copy[id]);
 return copy;
};

// Test the existing independent entrypoints and both supported script orders.
// The actual application loads B before C; standalone callers still need the
// same source decision without installing a new runtime dependency.
const runtimes=[
 ['B only',['pandora-studio-remaked-buffs.js']],
 ['C only',['pandora-os-character-calculator.js']],
 ['B then C',['pandora-studio-remaked-buffs.js','pandora-os-character-calculator.js']],
 ['C then B',['pandora-os-character-calculator.js','pandora-studio-remaked-buffs.js']]
].map(([label,files])=>{
 const runtime={};
 for(const file of files)Function('window',read(file))(runtime);
 return {label,B:runtime.PandoraRemakedBuffs,C:runtime.PandoraOSCalculator};
});
const catalogHost={};
Function('window',read('pandora-studio-encyclopedia-catalog.js'))(catalogHost);
const characterCatalog=Object.fromEntries(['items','souls','racialPassives','meta']
 .map(key=>[key,JSON.parse(read('data/os/'+key+'.json'))]));
const fullStats={vit:40,str:50,agi:70,dex:35,spi:30,int:50};
const previewCombat={attack:{walkingBase:160},defense:{directRaw:80},
 accuracy:{base:80},dodge:{base:100}};
const optionsFor=(candidate,source=skills)=>({
 skills:source,branchCaps:classes[candidate.ctx.jobKey].branchCaps,
 selected:[candidate.id],...candidate.ctx,
 stats:{...fullStats,...candidate.ctx.stats}
});
const sourcePreview=(C,candidate,source=skills)=>{
 const options=optionsFor(candidate,source),context={...options,skillCatalog:source,
  weaponKind:options.weapon?.kind||'BARE_HAND',combat:previewCombat};
 if(candidate.id===260008001){
  const row=C.defensiveSkillPreview(context).find(row=>row.id===candidate.id);
  return row?{available:row.available,
   amount:row.effects.find(effect=>effect.ep===candidate.ep)?.amount}:null;
 }
 const result=C.scalingSkillPreview(context);
 return Object.values(result).filter(Array.isArray).flat()
  .find(row=>row.id===candidate.id)||null;
};

function ordinarySourceChanges(candidate){
 // Every mutation survives JSON transport and the unchanged character
 // catalog validator. No prototype manipulation or class-catalog mutation
 // is needed to reproduce the availability/applied/preview divergence.
 const changes=[
  ['power stat',source=>{source.powerStat='INT'}],
  ['string ID',source=>{source.id=String(candidate.id)}],
  ['missing ID',source=>{delete source.id}],
  ['skill type',source=>{source.skillType='ALLY'}],
  ['learnability',source=>{source.learnable=false}],
  ['prerequisite',source=>{source.prereq=0}],
  ['level',source=>{source.charLevel+=1}],
  ['mastery threshold',source=>{source.reqLevel+=1}],
  ['acquisition kind',source=>{source.isLevelBased=!source.isLevelBased}],
  ['branch',source=>{source.branch='slash'}],
  ['raw branch',source=>{source.branchRaw='MELEE'}],
  ['additional requirement',source=>{source.reqs.push({branch:'slash',amount:0})}],
  ['element',source=>{source.element='FIRE'}],
  ['damage channel',source=>{source.damage={kernel:'physical',slotIndex:1}}],
  ['class removal',source=>{
   delete source.classes[Object.keys(source.classes).find(key=>key!==candidate.ctx.jobKey)];
  }],
  ['class key replacement',source=>{
   const key=Object.keys(source.classes).find(key=>key!==candidate.ctx.jobKey);
   delete source.classes[key];source.classes[key+'_OTHER']=1;
  }],
  ['class flag',source=>{source.classes[candidate.ctx.jobKey]=2}],
  ['weapon restriction',source=>{source.weaponUse=source.weaponUse===null?['BARE_HAND']:null}],
  ['primary channel',source=>{source.funcs[0].ep='EP_HEAL_LIFE_CONST'}],
  ['primary direction',source=>{source.funcs[0].dir='CASTER'}],
  ['reserved FV1 lane',source=>{source.funcs[0].fv1[1]=1}],
  ['outside flat domain',source=>{source.funcs[0].fv1[3]=201}],
  ['fractional coefficient',source=>{source.funcs[0].fv1[3]+=0.5}],
  ['incomplete FV1',source=>{source.funcs[0].fv1.pop()}],
  ['unknown FV2',source=>{source.funcs[0].fv2[0]=1}],
  ['additional effect field',source=>{source.funcs[0].unknownChannel=1}],
  ['additional effect',source=>{source.funcs.push(structuredClone(source.funcs[0]))}]
 ];
 if(skills[candidate.id].funcs.length===2)changes.push(
  ['changed loss channel',source=>{source.funcs[1].ep='EP_LOST_ATK_END'}],
  ['changed loss direction',source=>{source.funcs[1].dir='CASTER'}],
  ['changed loss FV1',source=>{source.funcs[1].fv1[3]+=1}],
  ['changed loss FV2',source=>{source.funcs[1].fv2[3]=1}],
  ['missing loss action',source=>{source.funcs.pop()}]
 );
 return changes;
}

test('five current OS self effects preserve old Remaked models and eligibility',()=>{
 const snapshot=JSON.stringify(skills);
 const expected=[18,22,100,30,30];
 for(const [index,c] of candidates.entries()){
  assert.equal(chosen(c).available,true,c.key);
  assert.equal(chosen(c).counted,true,c.key);
  const effect=selected(c)[c.key];
  assert.ok(effect,c.key+' is opt-in');
  assert.equal(effect[c.field],expected[index],c.key+' matches current OS source');
  const source=skills[String(c.id)];
  assert.ok(source.funcs.some(f=>f.ep===c.ep&&f.dir==='TARGET'));
 }
 assert.equal(JSON.stringify(skills),snapshot);
});

test('same-shape current OS coefficients update selected hero preview without code literals',()=>{
 for(const c of candidates){
  const base=selected(c)[c.key][c.field];
  const next=modify(c.id,c.ep,fx=>{fx.fv1[3]+=1});
  assert.equal(selected(c,next)[c.key][c.field],base+1,c.key+' current FV1 flat');
  assert.equal(chosen(c,next).counted,true,c.key+' recognizable source');
 }
 for(const c of candidates.slice(0,2)){
  const source=modify(c.id,c.ep,fx=>{fx.fv1[2]+=3});
  const base=selected(c)[c.key][c.field],changed=selected(c,source)[c.key][c.field];
  assert.ok(changed>base,c.key+' mastery channel is dynamic');
 }
 const quick=candidates[1],stat=modify(quick.id,quick.ep,fx=>{fx.fv1[0]+=2});
 assert.equal(selected(quick,stat).quickStep.dodge,
  selected(quick).quickStep.dodge+2,'AGI channel follows source');
});

test('five numerical models fail closed on unknown FV2, target, reqs and extra effects',()=>{
 let rejected=0;
 for(const c of candidates){
  const changes=[
   (fx)=>{fx.fv2[0]=1},
   (fx)=>{fx.dir='CASTER'},
   (fx,root)=>{root.funcs.push({ep:'EP_NEW_UNVERIFIED',dir:'TARGET',
    fv1:[0,0,0,8],fv2:[0,0,0,0]})},
   (fx,root)=>{root.reqs=[{branch:'unknown',amount:3}]},
   (fx,root)=>{root.prereq=9876543},
   (fx,root)=>{root.skillType='ALLY'}
  ];
  for(const mutate of changes){
   const bad=modify(c.id,c.ep,mutate);
   assert.equal(selected(c,bad)[c.key],undefined,c.key+' unknown source');
   assert.equal(chosen(c,bad).counted,false,c.key+' not counted');
   assert.equal(chosen(c,bad).available,false,c.key+' cannot newly select an unknown source');
   rejected++;
  }
  if(skills[c.id].funcs.length===2){
   const side=structuredClone(skills);
   side[c.id].funcs.find(f=>f.ep!==c.ep).fv1[3]+=1;
   assert.equal(selected(c,side)[c.key],undefined,c.key+' changed loss trigger');
   rejected++;
  }
 }
 assert.equal(rejected,33);
});

test('ordinary JSON source changes cannot disagree between SELF selection, real totals and read-only previews',()=>{
 const original=JSON.stringify(skills);
 let sourceCopies=0;
 for(const candidate of candidates)for(const [change,mutate] of ordinarySourceChanges(candidate)){
  const altered=structuredClone(skills);mutate(altered[candidate.id]);
  const source=JSON.parse(JSON.stringify(altered));
  assert.equal(catalogHost.PandoraWikiCatalog.validateCharacterCatalog({
   ...characterCatalog,skills:source}),true,candidate.id+' '+change+' loads as ordinary JSON');
  const before=JSON.stringify(source),options=optionsFor(candidate,source);
  for(const runtime of runtimes){
   const label=candidate.id+' '+change+' '+runtime.label;
   if(runtime.B){
    const choice=runtime.B.choices(options).find(row=>row.id===candidate.id);
    assert.equal(choice.available,false,label+' refuses a new selection');
    assert.equal(choice.counted,false,label+' has no recognized numeric source');
    assert.equal(choice.selected,true,label+' retains the separately saved choice');
    assert.equal(runtime.B.applied(options)[candidate.key],undefined,label+' adds no bonus');
    if([260008001,260002001,213702001].includes(candidate.id))
     assert.equal(runtime.B.selfBuffSourcePreview({id:candidate.id,...options}),null,
      label+' cannot return an obsolete Book summary');
   }
   if(runtime.C){
    assert.equal(runtime.C.selfBuffSource({id:candidate.id,skillCatalog:source}),null,
     label+' rejects the source independently');
    assert.equal(sourcePreview(runtime.C,candidate,source),null,
     label+' has no read-only numeric preview');
    if([260005001,260008001].includes(candidate.id))
     assert.equal(runtime.C.defensiveSkillPreview({...options,skillCatalog:source})
      .some(row=>row.id===candidate.id),false,label+' has no stale defensive source row');
    if(runtime.B){
     const combat=runtime.C.combatPreview({...options,skillCatalog:source,
      combatBuffs:{remakedSkillIds:[candidate.id]}});
     assert.ok(combat,label+' unrelated hero calculation remains available');
     assert.equal(combat.otherBuffs[candidate.key],undefined,label+' changes no actual combat stat');
    }
   }
  }
  assert.equal(JSON.stringify(source),before,'Source checks never rewrite '+candidate.id+' '+change);
  sourceCopies++;
 }
 assert.equal(sourceCopies,150);
 assert.equal(JSON.stringify(skills),original);
});

test('standalone and mixed loads preserve supported SELF coefficients, floor stages and source-only status',()=>{
 const original=JSON.stringify(skills);
 let sourceCopies=0;
 for(const candidate of candidates){
  const primary=skills[candidate.id].funcs[0],vectors=[];
  for(const amount of [0,1,primary.fv1[3]-1,primary.fv1[3],primary.fv1[3]+1,200]){
   const vector=primary.fv1.slice();vector[3]=amount;vectors.push(vector);
  }
  if(candidate.id===142051001)
   for(const coefficient of [0,1,19,21,100])vectors.push([0,0,coefficient,10]);
  if(candidate.id===260005001)
   for(const [stat,mastery] of [[0,0],[1,1],[4,14],[6,16],[100,100]])
    vectors.push([stat,0,mastery,10]);
  for(const vector of vectors){
   const source=structuredClone(skills);source[candidate.id].funcs[0].fv1=vector;
   // Display wording and JSON object ordering are not gameplay identity.
   source[candidate.id].name+=' · source label';
   source[candidate.id].desc='Updated source description';
   source[candidate.id].classes=Object.fromEntries(Object.entries(source[candidate.id].classes).reverse());
   const before=JSON.stringify(source),options=optionsFor(candidate,source),
    expected=vector[3]+(candidate.id===260005001?Math.floor(options.stats.agi*vector[0]/100):0)+
     ([142051001,260005001].includes(candidate.id)?
      Math.floor(options.branchMasteries[source[candidate.id].branch]*vector[2]/100):0);
   for(const runtime of runtimes){
    const label=candidate.id+' '+JSON.stringify(vector)+' '+runtime.label;
    if(runtime.B){
     const choice=runtime.B.choices(options).find(row=>row.id===candidate.id);
     assert.equal(choice.available,true,label+' remains selectable');
     assert.equal(choice.counted,true,label+' keeps its numeric model');
     assert.equal(runtime.B.applied(options)[candidate.key]?.[candidate.field],expected,
      label+' retains the existing arithmetic');
     if([260008001,260002001,213702001].includes(candidate.id)){
      const summary=runtime.B.selfBuffSourcePreview({id:candidate.id,...options});
      assert.equal(summary?.amount,expected,label+' Book coefficient matches');
      assert.equal(summary?.verified,false);assert.equal(summary?.modelOnly,true);
     }
    }
    if(runtime.C){
     const proof=runtime.C.selfBuffSource({id:candidate.id,skillCatalog:source});
     assert.equal(proof?.id,candidate.id,label+' source identity');
     assert.equal(proof?.record,source[candidate.id],label+' source record');
     assert.equal(proof?.ep,candidate.ep,label+' source channel');
     assert.deepEqual(proof?.vector,vector,label+' current coefficients');
     const preview=sourcePreview(runtime.C,candidate,source);
     assert.equal(preview?.available,true,label+' current hero can use the preview');
     assert.equal(preview?.amount,expected,label+' read-only amount matches the applied model');
     if(candidate.id!==260008001)assert.equal(preview.modelOnly,true,label+' remains a model');
     if(runtime.B){
      const combat=runtime.C.combatPreview({...options,skillCatalog:source,
       combatBuffs:{remakedSkillIds:[candidate.id]}});
      assert.equal(combat?.otherBuffs[candidate.key]?.[candidate.field],expected,
       label+' actual combat uses the same amount');
     }
    }
   }
   assert.equal(JSON.stringify(source),before,'Neither load order mutates the source');
   sourceCopies++;
  }
 }
 assert.equal(sourceCopies,40);
 assert.equal(JSON.stringify(skills),original);
});

test('five self effects require the actual hero class, mastery and equipment',()=>{
 for(const c of candidates){
  const s=skills[c.id],invalid=Object.keys(classes).find(key=>
   !s.classes?.[key]||(s.reqs||[]).some(req=>
    Number(classes[key].branchCaps?.[req.branch]??0)<req.amount));
  assert.ok(invalid,'at least one class cannot satisfy '+c.id+' requirements');
  const changed=B.applied({skills,selected:[c.id],jobKey:invalid,
   branchCaps:classes[invalid].branchCaps,
   level:55,branchMasteries:c.ctx.branchMasteries,weapon:c.ctx.weapon,
   stats:c.ctx.stats});
  assert.equal(changed[c.key],undefined);
  assert.equal(B.applied({skills,selected:[],...c.ctx})[c.key],undefined);
 }
});

test('28 jobs × Lv1–55 recognize OS root but never invent active self buffs',()=>{
 let n=0;
 const source=JSON.stringify(skills);
 for(const [job,record] of Object.entries(classes))for(let level=1;level<=55;level++){
  for(const c of candidates){
   const opts={skills,jobKey:job,level,branchCaps:record.branchCaps,
    branchMasteries:Object.fromEntries(Object.entries(record.branchCaps).map(([k,v])=>[k,v])),
    weapon:{kind:'CROSSBOW'},stats:{agi:100}};
   const card=B.choices(opts).find(x=>x.id===c.id);
   assert.equal(card.counted,true,'source-model exists independently of hero');
   if(!card.available)
    assert.equal(B.applied({...opts,selected:[c.id]})[c.key],undefined);
  }
  n++;
 }
 assert.equal(n,1540);
 assert.equal(JSON.stringify(skills),source);
});
