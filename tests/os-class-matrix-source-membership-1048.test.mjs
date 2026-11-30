import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsClassLevelSkillMatrix} from
 '../scripts/audit-os-class-level-skill-matrix-476.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const noPreview={scalingSkillPreview:()=>({
 verified:false,offense:[],defense:[],movement:[],utility:[]
})};
const skill=(id,assigned={WIZARD:1})=>({
 id,name:'Synthetic',learnable:true,classes:assigned,funcs:[]
});
const audit=(rows,jobs={WIZARD:{branchCaps:{element:80}}},calc=noPreview)=>
 auditOsClassLevelSkillMatrix({skills:rows,classes:jobs,
  calculator:calc,maxLevel:1});

test('entire current source class matrix retains exact flags, without mutation',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 let flags=0;
 for(const source of Object.values(skills))
  for(const flag of Object.values(source.classes)){
   assert.equal(flag,1);flags++;
  }
 assert.equal(flags,5700);
 const report=audit(skills,classes);
 assert.equal(report.sourceCounts.skillRecords,571);
 assert.equal(report.parameters.classes,28);
 assert.equal(report.totals.errors,0,JSON.stringify(report.problems));
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('truthy class coercions are not source identities',()=>{
 for(const bad of [true,'1','yes',[],[1],{},2,0.5,-1,
  Number.MAX_SAFE_INTEGER+1,Infinity]){
  assert.throws(()=>audit({1:skill(1,{WIZARD:bad})}),
   /Invalid source class assignment/,String(bad));
 }
});

test('falsy and missing class flags do not silently erase assignments',()=>{
 for(const bad of [false,0,'',null,undefined,NaN]){
  assert.throws(()=>audit({1:skill(1,{WIZARD:bad})}),
   /Invalid source class assignment/,String(bad));
 }
});

test('invalid class maps fail instead of appearing classless',()=>{
 for(const bad of [null,undefined,[],[1],'WIZARD',true]){
  const source=skill(1);source.classes=bad;
  assert.throws(()=>audit({1:source}),
   /Invalid source class assignment/,String(bad));
 }
});

test('unknown, uncanonical and injected class names fail closed',()=>{
 for(const key of ['UNKNOWN_CLASS','__proto__','wizard',
  'WIZARD;skill=1','WIZARD SPACE']){
  const assigned=Object.fromEntries([[key,1]]);
  assert.throws(()=>audit({1:skill(1,assigned)}),
   /Invalid source class assignment/,key);
 }
});

test('classless source is legitimate but never grants a self-class preview',()=>{
 const ok=audit({1:skill(1,{})});
 assert.equal(ok.totals.errors,0);
 const exposed={scalingSkillPreview:()=>({
  verified:false,offense:[{id:1,available:true,recipient:false,
   amount:null,modelOnly:false,uncertain:true}],defense:[],
  movement:[],utility:[]
 })};
 const wrong=audit({1:skill(1,{})},undefined,exposed);
 assert.equal(wrong.totals.errors,1);
 assert.match(wrong.problems[0].reason,/Foreign class skill/);
});

test('an unused malformed skill fails preflight before running previews',()=>{
 let called=0;
 const calc={scalingSkillPreview:()=>{called++;return {
  verified:false,offense:[],defense:[],movement:[],utility:[]
 };}};
 assert.throws(()=>audit({1:skill(1),2:skill(2,{WIZARD:'1'})},
  undefined,calc),/Invalid source class assignment for skill 2/);
 assert.equal(called,0);
});

test('recipient flag must be boolean when present',()=>{
 const calc={scalingSkillPreview:()=>({
  verified:false,offense:[{id:1,available:true,recipient:'false',
   amount:null,modelOnly:false,uncertain:true}],defense:[],
  movement:[],utility:[]
 })};
 const report=audit({1:skill(1)},undefined,calc);
 assert.equal(report.totals.errors,1);
 assert.match(report.problems[0].reason,/Invalid recipient flag/);
});

test('valid source maps are deterministic and immutable',()=>{
 const source={1:skill(1,{WIZARD:1}),2:skill(2,{})};
 const original=JSON.stringify(source);
 const a=audit(source),b=audit(source);
 assert.deepEqual(a,b);
 assert.equal(a.totals.errors,0);
 assert.equal(JSON.stringify(source),original);
});
