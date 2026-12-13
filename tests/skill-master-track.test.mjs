import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,base),'utf8');
test('mastery, potential and skill icon milestones share a single visual track',()=>{
 const ui=read('pandora-studio-hero-path.js'),css=read('pandora-studio-theme.css');
 assert.match(ui,/class:'inline-mastery-track path-integrated-track'/);
 assert.match(ui,/class:'inline-mastery-fill'/);
 assert.match(ui,/class:'inline-mastery-green'/);
 assert.match(ui,/track\.append\(bed,gold,green,locked\)/);
 assert.match(ui,/track\.append\(range\);paint\(\)/);
 assert.match(css,/\.inline-mastery-track \.inline-mastery-green/);
});
test('right side exposes free/spent/total budget and immediate branch allocation',()=>{
 const html=read('index.html'),app=read('pandora-studio-app.js'),ui=read('pandora-studio-hero-path.js');
 assert.match(html,/id="budgetState"/);
 for(const text of ['Свободно','Вложено','Всего'])assert.ok(app.includes(text));
 assert.match(ui,/onAllocate\(key,requested,final,preserveGrowth\)/);
 assert.match(app,/model\.canAllocate\(gameTables\?\.abilityPoint/);
 assert.match(ui,/const raw=input\.value\.trim\(\),requested=raw===''\?0:Number\(raw\)/);
 assert.match(ui,/!Number\.isInteger\(requested\)\|\|requested<0\|\|/);
 assert.match(ui,/!api\.onMastery\(key,requested,true,true\)/);
});
test('path has gallery with available/grey skill cards and both pages',()=>{
 const html=read('index.html'),ui=read('pandora-studio-hero-path.js');
 assert.match(html,/id="pathSkillsPage"/);
 assert.match(html,/id="pathAutoMastery"/);
 assert.match(html,/id="pathSkillGallery"/);
 assert.doesNotMatch(html,/id="allSkills"/);
 assert.match(ui,/path-skill-card/);
 assert.match(ui,/readiness\(previous,api,chain,byId\)/);
});

test('blue, amber, green are the SAME track rather than a second green bar',()=>{
 const css=read('pandora-studio-theme.css'),ui=read('pandora-studio-hero-path.js');
 assert.match(css,/\.inline-mastery-track \.inline-mastery-green\{[^}]*top:76px;height:6px/);
 assert.match(css,/\.inline-mastery-fill\{[^}]*top:76px;height:6px/);
 assert.doesNotMatch(css,/\.inline-mastery-track \.inline-mastery-green\{[^}]*top:88px/);
 assert.match(ui,/track\.append\(bed,gold,green,locked\)/);
 assert.match(ui,/const invested=M\.potential\(state,key\),level=M\.branchPotential\(state,key,innate,caps\)/);
});

test('one class-capped 90-point skill bar shows an unavailable red segment',()=>{
 const ui=read('pandora-studio-hero-path.js'),css=read('pandora-studio-theme.css'),html=read('index.html'),app=read('pandora-studio-app.js');
 assert.match(ui,/const visualMax=90/);
 assert.match(ui,/class:'inline-mastery-locked'/);
 assert.match(ui,/track\.append\(bed,gold,green,locked\)/);
 assert.match(css,/\.inline-mastery-track \.inline-mastery-locked/);
 assert.match(html,/id="pathResetPoints"/);
 assert.match(app,/\$\('pathResetPoints'\)\.onclick/);
 assert.doesNotMatch(ui,/for\(const \[title,step\]of\[\['−5'/);
});

test('skill-unlock icons use the full 90-point track scale even for low class caps',()=>{
 const ui=read('pandora-studio-hero-path.js');
 assert.match(ui,/threshold\/visualMax\*100/);
 assert.doesNotMatch(ui,/button\.style\.left='clamp\(0px, '\+mark\.percent/);
});

test('one bar uses standard CSS calc and correctly centered milestone markers',()=>{
 const ui=read('pandora-studio-hero-path.js'),css=read('pandora-studio-theme.css');
 assert.match(ui,/const railInset=21/);
 assert.match(ui,/locked\.style\.left=positionOnRail\(Math\.max\(0,Math\.min\(1,cap\/visualMax\)\)\)/);
 assert.doesNotMatch(ui,/calc\(12px \+ \(100% - 24px\) \*/);
 assert.match(ui,/gold\.style\.width=widthOnRail\(goldFraction\)/);
 assert.match(ui,/green\.style\.width=widthOnRail\(greenFraction\)/);
 assert.doesNotMatch(ui,/innateFill/);
 assert.match(ui,/tick\.style\.left=\(threshold\/visualMax\*100\)\.toFixed\(4\)/);
 assert.match(css,/\.path-integrated-track \.path-unlock-notch\{[\s\S]*?transform:translateX\(-50%\)/);
});
test('skill editor preserves keyboard focus across state re-render',()=>{
 const app=read('pandora-studio-app.js'),ui=read('pandora-studio-hero-path.js');
 for(const key of ['potential-range','potential-number','mastery-number'])
  assert.ok(ui.includes(':'+key),key);
 assert.match(app,/document\.activeElement\?\.getAttribute\?\.\('data-branch-control'\)/);
 assert.match(app,/focus\(\{preventScroll:true\}\)/);
});

test('skill details include source-backed mana, cast, cooldown and exact branch requirements',()=>{
 const ui=read('pandora-studio-hero-path.js'),app=read('pandora-studio-app.js');
 for(const field of ['skill.mana','skill.cast','skill.cooldown','skill.range',
  'skill.element','skill.powerStat'])
  assert.ok(ui.includes(field),field);
 assert.match(ui,/Требования по веткам/);
 assert.match(ui,/reqList\.append\(requirementRow\(api,api\.branchName\(req\.branch\)/);
 assert.match(ui,/'pathReqPotential','доступно','potential',value/);
 assert.match(ui,/'pathReqTrained','освоено','trained',green/);
 assert.match(ui,/path-requirement-value',text:String\(value\)/,
  'The number remains a separate, source-derived DOM node');
 assert.match(app,/skillWiki:skill=>wikiLink/);
 assert.match(ui,/api\.skillWiki\(skill\)/);
});

test('bug regression: range must not receive disabled="false" as a HTML boolean attribute',()=>{
 const hero=read('pandora-studio-hero-path.js'),app=read('pandora-studio-app.js');
 assert.match(hero,/e\[key\]=Boolean\(val\)/);
 // Non-boolean attributes must still be set normally.
 assert.match(hero,/else if\(val!==undefined&&val!==null\)e\.setAttribute\(key,String\(val\)\)/);
 assert.match(app,/el\[k\]=Boolean\(v\)/);
 assert.match(hero,/budget\.total!==null&&api\.allocationReady/);
 assert.match(app,/allocationReady:Boolean\(gameTables\?\.abilityPoint&&catalog\.classes\?\.\[klass\]\)/);
});
test('group headers are toggleable and can be completely collapsed',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/const collapse=selectedSkillGroup===key/);
 assert.match(app,/selectedSkillGroup=collapse\?null:key/);
 assert.match(app,/const selected=groups\.find\(g=>g\.id===selectedSkillGroup\)\|\|null/);
 assert.match(app,/if\(selected&&\(inlineBranchId===null/);
 assert.match(app,/bootView\.groupTouched&&bootView\.skillGroup===null\?null/);
});

test('new job selects a usable group without deleting previous invested points',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('function selectJob(index){'),pickerStart=app.indexOf('function renderJobs(',start);
 const end=app.indexOf('let workbenchReturnFocus',pickerStart);
 assert.ok(start>0&&pickerStart>start&&end>pickerStart);
 const select=app.slice(start,pickerStart),picker=app.slice(pickerStart,end);
 assert.match(select,/selectedSkillGroup=null;inlineBranchId=null/);
 assert.match(select,/pathGroupTouched=false;selectedSkill=null/);
 assert.doesNotMatch(select,/state\.(points|mastery|stats|equipment)\s*=/,
  'Changing profession must retain existing allocations and gear');
 assert.equal((picker.match(/selectJob\(/g)||[]).length,1,
  'Opening a branch or preview cannot commit the profession');
 assert.match(picker,/id:'originClassApply'[\s\S]*?onclick:\(\)=>selectJob\(preview\.i\)/);
 assert.match(app,/!pathGroupTouched&&catalog\.classes\?\.\[jobKeys\[state\.job\]\]/);
 assert.match(app,/\.sort\(\(a,b\)=>b\.total-a\.total\)/);
});
test('red locked region shows OS skills beyond the class skill cap',()=>{
 const app=read('pandora-studio-app.js'),ui=read('pandora-studio-hero-path.js'),css=read('pandora-studio-theme.css');
 assert.match(app,/const \{milestones,above\}=window\.PandoraSkillMilestones\.forBranch/);
 assert.match(app,/locked:true/);
 assert.match(ui,/mark\.locked\?' unreachable'/);
 assert.match(ui,/if\(marks\.length\)\{/);
 assert.match(css,/path-unlock-notch\.unreachable/);
});
test('branch count, green mastery and group totals update on input, without a new header row',()=>{
 const ui=read('pandora-studio-hero-path.js');
 for(const part of ['refreshGroupSummary();',
  "branchCount.textContent=cap>0?",
  'input.value=String(M.branchMastery(state,key,innate,caps))'])
  assert.ok(ui.includes(part),part);
 assert.doesNotMatch(ui,/groupCount\.textContent=groupSummary\(\)/,
  'Live D1 captions must survive changing a branch allocation');
});

test('milestones are bounded vertical ticks in one shared bar with hover descriptions',()=>{
 const ui=read('pandora-studio-hero-path.js'),app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.match(ui,/path-unlock-notch/);
 assert.match(ui,/const byThreshold=new Map\(\)/);
 assert.match(ui,/if\(!Number\.isFinite\(threshold\)\|\|threshold<0\|\|threshold>visualMax\)continue/);
 assert.match(ui,/const preview=make\('div',\{class:'path-milestone-tooltip',role:'tooltip'\}\)/);
 assert.match(app,/path-skill-preview-item/);
 assert.match(css,/\.path-integrated-track \.path-unlock-notch\{/);
 assert.match(ui,/track\.addEventListener\('pointermove'/);
});

// The former document-scroll contract is superseded by the approved 0.1132
// layout. runCompactHomeLayoutAudit verifies actual local scrolling, reachable
// controls, both skill pages and an unclipped document in real Chromium.
