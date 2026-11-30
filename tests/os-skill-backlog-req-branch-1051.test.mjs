import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOsSkillCoverageBacklog,auditOsSkillCoverageBacklog} from
 '../scripts/audit-os-skill-coverage-backlog.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(env);
const skill=reqs=>({
 id:1,name:'Synthetic',learnable:true,classes:{WIZARD:1},
 skillType:'ENEMY',branch:'element',charLevel:1,prereq:null,reqs,
 funcs:[{ep:'EP_FUTURE_UNKNOWN',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const audit=reqs=>buildOsSkillCoverageBacklog({
 skills:{1:skill(reqs)},classes:{WIZARD:{branchCaps:{element:80,warding:50}}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});

test('all current source requirement branch labels are canonical and read-only',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 let reqs=0;
 for(const row of Object.values(skills))
  for(const req of row.reqs){
   assert.match(req.branch,/^[a-z][a-z0-9_]*$/);
   reqs++;
  }
 assert.equal(reqs,180);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:env.PandoraOSCalculator,
  wikiInsights:env.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('canonical requirements retain precise class cap candidates',()=>{
 const report=audit([{branch:'element',amount:20}]);
 assert.equal(report.rows[0].classification,'source-cap-candidate');
 assert.deepEqual(report.rows[0].requirements,[{branch:'element',amount:20}]);
});

test('capitalization and whitespace cannot forge a source mastery branch',()=>{
 for(const bad of ['Element','ELEMENT','element ',' element',
  'element\t','element\n']){
  assert.throws(()=>audit([{branch:bad,amount:20}]),
   /Malformed source skill requirement/,JSON.stringify(bad));
 }
});

test('proto pollution and delimiter injections fail source verification',()=>{
 for(const bad of ['__proto__','constructor','element;level=0',
  'element]','element.space','element:other','element/name']){
  // constructor is well-formed syntax and treated as unknown, not as prototype.
  if(bad==='constructor'){
   const report=audit([{branch:bad,amount:20}]);
   assert.equal(report.rows[0].classification,'source-cap-limited');
  }else{
   assert.throws(()=>audit([{branch:bad,amount:20}]),
    /Malformed source skill requirement/,bad);
  }
 }
});

test('malformed branch types cannot be implicitly stringified',()=>{
 for(const bad of [null,undefined,0,false,true,[],['element'],{}]){
  assert.throws(()=>audit([{branch:bad,amount:20}]),
   /Malformed source skill requirement/,String(bad));
 }
});

test('empty mastery branch and non-Latin forged branches fail closed',()=>{
 for(const bad of ['', ' ', 'ветка','élément']){
  assert.throws(()=>audit([{branch:bad,amount:20}]),
   /Malformed source skill requirement/,bad);
 }
});

test('valid mixed-source branch requirements preserve both thresholds',()=>{
 const report=audit([{branch:'element',amount:20},
  {branch:'warding',amount:40}]);
 assert.deepEqual(report.rows[0].requirements,[
  {branch:'element',amount:20},{branch:'warding',amount:40}
 ]);
 assert.equal(report.rows[0].classification,'source-cap-candidate');
});

test('valid but absent canonical branch is limited, not invented',()=>{
 const report=audit([{branch:'unavailable_source_branch',amount:0}]);
 assert.equal(report.rows[0].classification,'source-cap-limited');
});

test('empty valid requirements remain candidates only with verified caps',()=>{
 const report=audit([]);
 assert.equal(report.rows[0].classification,'source-cap-candidate');
 assert.match(report.certainty,/source-coverage backlog only/);
});

test('all malformed requirement errors precede coverage classification',()=>{
 const entries=[{branch:'element',amount:20},{branch:'element;',amount:0}];
 assert.throws(()=>audit(entries),/Malformed source skill requirement/);
 const source=JSON.stringify(entries);
 assert.throws(()=>audit(entries),/Malformed source skill requirement/);
 assert.equal(JSON.stringify(entries),source);
});
