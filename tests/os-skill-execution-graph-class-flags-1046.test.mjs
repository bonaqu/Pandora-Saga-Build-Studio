import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsSkillExecutionGraph} from '../scripts/audit-os-skill-execution-graph.mjs';
const catalog=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
const link=to=>({ep:'EP_SKILL_EXEC',dir:'TARGET',fv1:[0,0,0,to],fv2:[0,0,0,0]});
const skill=(id,classes={},funcs=[])=>({id,name:'Fixture',learnable:true,classes,funcs});
const chain=target=>({1:skill(1,{WARRIOR:1},[link(2)]),2:skill(2,target)});

test('entire 571-skill execution catalog has 5700 canonical class flags',()=>{
 const original=JSON.stringify(catalog);
 const r=auditOsSkillExecutionGraph(catalog);
 assert.equal(r.summary.skillCount,571);
 assert.equal(r.summary.sourceClassFlags,5700);
 assert.equal(r.summary.referenceEdges,112);
 assert.equal(r.summary.classAssignedLearnableRoots,234);
 assert.equal(r.summary.classlessTargets,86);
 assert.equal(JSON.stringify(catalog),original);
});
test('exact numeric source membership preserves roots and referenced target',()=>{
 const r=auditOsSkillExecutionGraph(chain({WIZARD:1}));
 assert.equal(r.summary.sourceClassFlags,2);
 assert.deepEqual(r.roots,[1,2]);
 assert.equal(r.edges[0].targetClassAssigned,true);
});
test('empty map is still classless, never a guess about gameplay access',()=>{
 const r=auditOsSkillExecutionGraph(chain({}));
 assert.equal(r.summary.sourceClassFlags,1);
 assert.deepEqual(r.roots,[1]);
 assert.equal(r.edges[0].targetClassAssigned,false);
 assert.deepEqual(r.classlessTargets,[2]);
});
test('forged truthy and falsy class flags both fail closed',()=>{
 for(const bad of [true,false,'1','',2,0,0.5,-1,null,undefined,
  NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
  assert.throws(()=>auditOsSkillExecutionGraph(chain({WIZARD:bad})),
   /Malformed execution-graph source class assignment/);
});
test('even a disconnected unused malformed record invalidates source report',()=>{
 for(const bad of ['1',false,2]){
  const source={...chain({}),3:skill(3,{MAGE:bad},[
   {ep:'EP_FUTURE_UNKNOWN',dir:'SELF',fv1:[0,0,0,0],fv2:[0,0,0,0]}])};
  assert.throws(()=>auditOsSkillExecutionGraph(source),
   /Malformed execution-graph source class assignment/);
 }
});
test('prototype, lowercase and delimiter keys fail instead of polluting report',()=>{
 for(const key of ['__proto__','constructor','WARRIOR;exec=2','warrior',
  'WARRIOR SPACE']){
  const source=chain(Object.fromEntries([[key,1]]));
  assert.throws(()=>auditOsSkillExecutionGraph(source),
   /Malformed execution-graph source class assignment/);
 }
});
test('absent/array/nonobject class maps cannot impersonate empty assignment',()=>{
 for(const val of [null,undefined,[],[1],'WIZARD',true]){
  assert.throws(()=>auditOsSkillExecutionGraph(chain(val)),
   /Malformed execution-graph source class assignment/);
 }
});
test('class-source guards do not invent runtime execution or remove cycles',()=>{
 const src={1:skill(1,{WARRIOR:1},[link(2)]),
  2:skill(2,{},[link(1)])};
 const r=auditOsSkillExecutionGraph(src);
 assert.equal(r.summary.referenceEdges,2);
 assert.equal(r.summary.cycleCount,1);
 assert.deepEqual(r.cycles,[[1,2,1]]);
 assert.equal(r.summary.sourceClassFlags,1);
 assert.match(r.certainty,/NOT proof/);
});
