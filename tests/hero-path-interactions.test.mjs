import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sources=Object.fromEntries(['pandora-studio-hero-path.js','pandora-studio-skill-progression.js','pandora-studio-navigation.js','pandora-studio-app.js'].map(p=>[p,read(p)]));
const classes=JSON.parse(read('data/os/classes.json')),tables=JSON.parse(read('data/os/tables.json'));
class BrowserElement {
 constructor(tag){
  this.tag=tag;this.children=[];this.attributes={};this.listeners={};this.style={};
  this.className='';this.textContent='';this.value='';this._disabled=false;this._checked=false;
  this.hidden=false;this.scrollTop=0;this.dataset={};
  const setClass=(name,on)=>{
    const parts=new Set(this.className.split(/\s+/).filter(Boolean));
    if(on)parts.add(name);else parts.delete(name);
    this.className=[...parts].join(' ');
    return Boolean(on);
   };
   this.classList={toggle:setClass,add:name=>setClass(name,true),
    remove:name=>setClass(name,false),
    contains:name=>this.className.split(/\s+/).includes(name)};
 }
 append(...parts){this.children.push(...parts)}
 replaceChildren(...parts){this.children=[...parts]}
 setAttribute(name,value){
  this.attributes[name]=String(value);
  if(name==='disabled')this._disabled=true;
  if(name==='value')this.value=String(value);
 }
 get disabled(){return this._disabled}
 set disabled(value){
  this._disabled=Boolean(value);
  if(value)this.attributes.disabled='';else delete this.attributes.disabled;
 }
 get checked(){return this._checked}
 set checked(value){this._checked=Boolean(value)}
 addEventListener(name,callback){this.listeners[name]=callback}
 removeAttribute(name){delete this.attributes[name]}
 querySelector(tag){return walk(this).find(item=>item.tag===tag)||null}
 focus(){this.focused=true}
 prepend(...items){this.children.unshift(...items)}
 remove(){}
 replaceWith(){}
}
const doc={createElement:tag=>new BrowserElement(tag),createTextNode:text=>({tag:'#text',textContent:text})};
const walk=node=>[node,...(node.children||[]).flatMap(x=>x.tag==='#text'?[x]:walk(x))];
const root={};
Function('window',read('pandora-studio-search-field.js'))(root);
for(const path of ['pandora-studio-skill-progression.js','pandora-studio-navigation.js'])Function('window',sources[path])(root);
Function('window','document',sources['pandora-studio-hero-path.js'])(root,doc);
const points=root.PandoraSkillProgression;
function fixture(job='CLERIC',section='prayer',branch='benevolence'){
 const state={level:45,points:{},masteryAuto:true,mastery:{},masteryFormat:2};
 const budget=()=>points.spending(tables.abilityPoint,state.level,state.points);
 const api={
  state,job,groups:root.PandoraGameNavigation.groups,selectedGroup:section,
  expandedBranch:branch,skillCatalog:[],catalogReady:false,allocationReady:true,
  budget:budget(),lang:'ru',branchName:key=>key,
  innate:tables.jobInit[classes[job].baseClass||job]?.branches||{},
  branchCaps:classes[job].branchCaps,
  cap:key=>classes[job].branchCaps[key]??0,
  milestones:()=>[],icon:()=>null,hover:()=>{},
  onGroup:()=>{},onExpand:()=>{},onSkill:()=>{},onMastery:()=>{},
  onAllocate:(key,requested)=>{
   const current=points.potential(state,key),b=budget(),cap=classes[job].branchCaps[key]??0;
   const base=points.branchBase(api.innate,key);
   const target=requested<=current?Math.max(0,requested):
    Math.min(requested,Math.max(0,cap>0?b.total-b.spent+current:0),Math.max(0,cap-base));
   if(!points.canAllocate(tables.abilityPoint,state.level,state.points,key,
    cap>0?Number.MAX_SAFE_INTEGER:0,target))return current;
   return points.setPotential(state,key,target,api.innate,api.branchCaps)?target:current;
  }
 };
 const target=new BrowserElement('root');
 root.PandoraHeroPath.viewGrowth(target,api);
 const range=walk(target).find(x=>x.tag==='input'&&x.attributes.type==='range');
 return {state,api,target,range,budget};
}
test('Hero Path owner group has one disclosure and directly editable caption',()=>{
 const {target,api}=fixture();api.canEdit=true;
 api.copyLabel=(key,ru)=>ru;
 const keys=[];api.editLabel=(node,key)=>keys.push({node,key});
 root.PandoraHeroPath.viewGrowth(target,api);
 const headers=walk(target).filter(x=>x.className==='game-tree-head-row');
 assert.ok(headers.length>0);
 for(const header of headers){
  const buttons=header.children.filter(x=>x.tag==='button');
  assert.equal(buttons.length,1,'A separate caption pencil must not be rendered');
  const disclosure=buttons[0];
  assert.match(disclosure.className,/game-tree-head/);
  assert.equal(typeof disclosure.listeners.click,'function');
  assert.equal(disclosure.attributes['data-path-group']?.length>0,true);
  assert.ok(walk(disclosure).some(x=>x.tag==='strong'));
  assert.equal(header.children.some(x=>x.className==='path-group-pencil'),false);
 }
 assert.ok(keys.some(x=>x.key.startsWith('group.')));
});

test('#390 Hero Path delegates every owner action caption to one shared app guard',()=>{
 const {target,api}=fixture();api.canEdit=true;
 const edits=[],guards=[];
 api.editLabel=(node,key)=>edits.push({node,key});
 api.guardAction=(button,caption)=>guards.push({button,caption});
 root.PandoraHeroPath.viewGrowth(target,api);
 const groups=walk(target).filter(node=>node.attributes?.['data-path-group']);
 assert.equal(groups.length,5);
 for(const group of groups){
  const registered=guards.filter(row=>row.button===group);
  assert.equal(registered.length,4,'One group title and three metric captions');
  assert.equal(new Set(registered.map(row=>row.caption)).size,4);
  assert.ok(registered.every(row=>edits.some(edit=>edit.node===row.caption)));
 }
 const app=sources['pandora-studio-app.js'];
 assert.match(app,/guardAction:\(button,caption\)=>ownerCaptionActionGuard\(button,caption\)/);
 assert.match(app,/onStarted:\(\)=>\{\s*pendingOwnerCaptionAction\?\.cancel\(\)/);
 assert.match(app,/const sameCaption=queuedCaption===activeCaption/);
 assert.doesNotMatch(sources['pandora-studio-hero-path.js'],/const guardCaptionAction=/);
});

test('45-level Cleric with 104 available points has actually ENABLED skill range',()=>{
 const {range,budget}=fixture();
 assert.equal(budget().remaining,104);assert.ok(range);
 assert.equal(range.disabled,false);
 assert.equal(Object.hasOwn(range.attributes,'disabled'),false);
 assert.equal(range.attributes.max,'90');
});
test('range input spends 10, 30 points and refunds all back to 104',()=>{
 const {range,state,budget}=fixture();
 range.value='15';range.listeners.input();
 assert.equal(state.points.benevolence,10);assert.equal(budget().remaining,94);
 range.value='35';range.listeners.input();
 assert.equal(state.points.benevolence,30);assert.equal(budget().remaining,74);
 range.value='5';range.listeners.input();
 assert.equal(state.points.benevolence,0);assert.equal(budget().remaining,104);
});
test('zero class-cap cannot be spent',()=>{
 const {range,budget}=fixture('CLERIC','melee','slash');
 assert.ok(range);assert.equal(range.disabled,true);assert.equal(budget().remaining,104);
});
test('actual app category handler collapses and reopens on repeated click',()=>{
 const match=sources['pandora-studio-app.js'].match(/onGroup:(key=>\{[\s\S]*?\n  \}),\n  onExpand:/);
 assert.ok(match,'handler not found');
 const run='let selectedSkillGroup="prayer",inlineBranchId="benevolence",pathGroupTouched=false;'+
  'const branchCap=k=>k==="benevolence"?90:0,renderBranches=()=>{},saveView=()=>{};'+
  'const onGroup='+match[1]+';'+
  'return {onGroup,read:()=>({selectedSkillGroup,inlineBranchId,pathGroupTouched})};';
 const x=Function('groups','document',run)(root.PandoraGameNavigation.groups,{querySelector:()=>null});
 x.onGroup('prayer');
 assert.equal(x.read().selectedSkillGroup,null);
 assert.equal(x.read().inlineBranchId,'');
 x.onGroup('prayer');
 assert.equal(x.read().selectedSkillGroup,'prayer');
 assert.equal(x.read().inlineBranchId,'');
});
test('HTML boolean attributes in app factory use actual property semantics',()=>{
 const app=sources['pandora-studio-app.js'],begin=app.indexOf('function h('),end=app.indexOf('\nfunction imageUrl',begin);
 assert.ok(begin>=0&&end>begin);
 const factoryStart=app.indexOf('const controlGlyphIcon=');
 assert.ok(factoryStart>=0&&factoryStart<begin,'Shared icon mapping is part of the app factory');
 const h=Function('document',app.slice(factoryStart,end)+'\nreturn h;')(doc);
 const enabled=h('button',{disabled:false,text:'Enabled'});
 const disabled=h('button',{disabled:true,text:'Disabled'});
 assert.equal(enabled.disabled,false);
 assert.equal(Object.hasOwn(enabled.attributes,'disabled'),false);
 assert.equal(disabled.disabled,true);
});

test('automatic category selection prioritizes real class branch caps over arbitrary first group',()=>{
 const nav=root.PandoraGameNavigation.groups;
 const classGroup=job=>nav.map(group=>({
  id:group.id,
  total:group.branches.filter(key=>key!=='race')
   .reduce((sum,key)=>sum+(classes[job]?.branchCaps[key]??0),0)
 })).sort((a,b)=>b.total-a.total)[0]?.id;
 assert.equal(classGroup('CLERIC'),'prayer');
 assert.equal(classGroup('MAGE'),'magic');
 assert.equal(classGroup('WARRIOR'),'melee');
 assert.equal(classGroup('PREDATOR'),'tactics');
 assert.match(sources['pandora-studio-app.js'],/const ranked=groups\.map\(group=>/);
 assert.match(sources['pandora-studio-app.js'],/selectedSkillGroup=ranked\[0\]\.id/);
});

test('real class change handler preserves all invested points and resets only navigation',()=>{
 const source=sources['pandora-studio-app.js'];
 const match=source.match(/function selectJob\(index\)\{[\s\S]*?\n\}\nfunction renderJobs/);
 assert.ok(match,'selectJob implementation is missing');
 const body=match[0].replace(/\nfunction renderJobs$/,'');
 const state={job:16,points:{benevolence:31,blessing:9},mastery:{benevolence:27}};
 let renderCount=0,persistCount=0,saveCount=0;
 const runtime=Function('state','jobKeys','render','persist','saveView',
  "let selectedSkillGroup='prayer',inlineBranchId='benevolence',pathGroupTouched=true,selectedSkill={id:2};\n"+
  body+
  "\nreturn {selectJob,view:()=>({selectedSkillGroup,inlineBranchId,pathGroupTouched,selectedSkill})};"
 )(state,Array.from({length:28},(_,i)=>String(i)),()=>renderCount++,()=>persistCount++,()=>saveCount++);
 runtime.selectJob(21);
 assert.equal(state.job,21);
 assert.deepEqual(state.points,{benevolence:31,blessing:9});
 assert.equal(state.mastery.benevolence,27);
 assert.equal(runtime.view().selectedSkillGroup,null);
 assert.equal(runtime.view().inlineBranchId,null);
 assert.equal(runtime.view().pathGroupTouched,false);
 assert.equal(runtime.view().selectedSkill,null);
 assert.equal(renderCount,1);assert.equal(persistCount,1);assert.equal(saveCount,1);
});
test('OS skills above class cap stay visible as locked milestone data',()=>{
 const catalog=Object.values(JSON.parse(read('data/os/skills.json')));
 const library={};
 Function('window',read('pandora-studio-skill-milestones.js'))(library);
 const source=sources['pandora-studio-app.js'];
 const m=source.match(/milestones:(\(skills,key,cap\)=>\{[\s\S]*?\n  \}),\n  onGroup:/);
 assert.ok(m,'Hero Path milestone adapter missing');
 const adapter=Function('window','return ('+m[1]+')')({PandoraSkillMilestones:library.PandoraSkillMilestones});
 const skills=catalog.filter(s=>s.classes?.CLERIC&&s.reqs?.some(r=>r.branch==='brush'));
 const cap=classes.CLERIC.branchCaps.brush;
 assert.equal(cap,15);
 const marks=adapter(skills,'brush',cap);
 const beyond=marks.find(m=>m.threshold===41);
 assert.ok(beyond,'known source threshold 41 is missing');
 assert.equal(beyond.locked,true);
 assert.ok(beyond.skills.some(s=>s.name==='Раскол'));
 assert.ok(marks.every(mark=>mark.locked?mark.threshold>cap:mark.threshold<=cap));
});

test('closing a group clears child expansion and reopening leaves all branches folded',()=>{
 const app=sources['pandora-studio-app.js'];
 assert.match(app,/inlineBranchId='';\s*renderBranches\(\)/);
 assert.match(app,/bootView\.groupTouched&&bootView\.expandedBranch===''/);
 assert.match(app,/if\(selected&&\(inlineBranchId===null/);
});

test('real class milestone markers have preview tooltips without blocking the range',()=>{
 Function('window',read('pandora-studio-skill-milestones.js'))(root);
 const app=sources['pandora-studio-app.js'];
 const m=app.match(/milestones:(\(skills,key,cap\)=>\{[\s\S]*?\n  \}),\n  onGroup:/);
 assert.ok(m);
 const adapter=Function('window','return ('+m[1]+')')({PandoraSkillMilestones:root.PandoraSkillMilestones});
 const f=fixture('CLERIC','melee','brush');
 f.api.milestones=adapter;
 f.api.skillCatalog=Object.values(JSON.parse(read('data/os/skills.json')));
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const ticks=walk(f.target).filter(x=>String(x.className).includes('path-unlock-notch'));
 assert.ok(ticks.length>0);
 assert.ok(ticks.some(x=>x.attributes['data-milestone-points']==='41'));
 assert.ok(ticks.every(x=>x.tag==='span'));
 assert.ok(ticks.every(x=>!x.listeners.click));
 assert.ok(ticks.every(x=>walk(x).some(y=>y.className==='path-milestone-tooltip')));
 assert.ok(ticks.every(x=>!Object.hasOwn(x.style,'top')));
 assert.ok(f.range.listeners.input,'range has its own input handler');
 const disclosure=walk(f.target).find(x=>x.className==='path-unlock-details');
 assert.ok(disclosure);
 assert.equal(disclosure.tag,'details');
 assert.ok(disclosure.children.some(x=>x.tag==='summary'));
});

test('nearby skill thresholds remain individually inspectable without blocking the range',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const skills=[8,10,42].map((threshold,index)=>({
  id:900+index,name:'Fixture '+threshold,classes:{CLERIC:true},
  branch:'benevolence',reqs:[{branch:'benevolence',amount:threshold}]
 }));
 let selected=null;
 f.api.skillCatalog=skills;
 f.api.milestones=()=>skills.map(skill=>({
  threshold:skill.reqs[0].amount,skills:[skill],locked:false
 }));
 f.api.onSkill=skill=>{selected=skill};
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const ticks=walk(f.target).filter(x=>String(x.className).includes('path-unlock-notch'));
 assert.deepEqual(ticks.map(x=>x.attributes['data-milestone-points']),['8','10','42']);
 assert.ok(ticks.every(x=>!x.listeners.click),'preview markers do not intercept range clicks');
 assert.ok(ticks.every(x=>x.attributes.tabindex==='0'),'markers are keyboard focusable');
 assert.ok(ticks.every(x=>walk(x).some(y=>y.className==='path-milestone-preview')));
 const details=walk(f.target).find(x=>x.className==='path-unlock-details');
 assert.ok(details);
 assert.equal(details.attributes.open,undefined,'skill list is collapsed by default');
 const options=walk(details).filter(x=>x.tag==='button');
 assert.equal(options.length,3);
 options[1].listeners.click();
 assert.equal(selected.id,901,'second skill remains separately selectable');
 options[2].listeners.click();
 assert.equal(selected.id,902,'last skill remains separately selectable');
 f.range.value='11';f.range.listeners.input();
 assert.equal(f.state.points.benevolence,6,'slider includes 5 initial + 6 invested');
});

test('skill progress slider does not show a duplicate native text tooltip',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const tracks=walk(f.target).filter(el=>String(el.className).includes('inline-mastery-track'));
 assert.ok(tracks.length);
 assert.ok(tracks.every(el=>!el.title),'no native title');
 assert.match(f.range.attributes['aria-valuetext'],/вложено/);
});

test('#390 Path accessible RU/EN copy keeps three live branch numbers and full scale',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const applied=[];
 f.api.bindCopy=(node,key,ru,en,attribute='text',suffix='',prefix='')=>{
  applied.push({key,ru,en,attribute,suffix,prefix});
  const copy=key==='pathBranchStatsAria'?'Статистика QA:':
   key==='pathClassLimitAria'?'Лимит QA:':ru;
  if(attribute==='text')node.textContent=prefix+copy+suffix;
  else node.setAttribute(attribute,prefix+copy+suffix);
 };
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const branch=walk(f.target).find(n=>n.attributes?.['data-path-branch']==='benevolence');
 const count=walk(branch).find(n=>n.className==='count');
 const locked=walk(f.target).find(n=>n.className==='inline-mastery-locked');
 const range=walk(f.target).find(n=>n.tag==='input'&&n.attributes.type==='range');
 assert.ok(count&&locked&&range);
 assert.match(locked.attributes['aria-label'],/^Лимит QA: \d+ \/ 90$/);
 const limit=locked.attributes['aria-label'];
 const before=count.attributes['aria-label'];
 assert.match(before,/^Статистика QA: \d+ \/ 0 \/ \d+$/);
 range.value='15';range.listeners.input();
 assert.match(count.attributes['aria-label'],/^Статистика QA: \d+ \/ 10 \/ \d+$/);
 assert.notEqual(count.attributes['aria-label'],before);
 assert.equal(locked.attributes['aria-label'],limit);
 range.value='5';range.listeners.input();
 assert.match(count.attributes['aria-label'],/^Статистика QA: \d+ \/ 0 \/ \d+$/);
 assert.equal(locked.attributes['aria-label'],limit);
 const last=applied.filter(v=>v.key==='pathBranchStatsAria').at(-1);
 assert.deepEqual({ru:last.ru,en:last.en,attribute:last.attribute,prefix:last.prefix},{
  ru:'Старт / вложено / мастерство:',
  en:'Innate / invested / mastery:',attribute:'aria-label',prefix:''
 });
 assert.match(last.suffix,/^ \d+ \/ 0 \/ \d+$/);
 // Actual invested points, trained mastery and 90-point visual scale are
 // never part of the saved D1 RU/EN value or gameplay source.
 assert.ok(!applied.some(v=>v.ru.includes('90')||v.en.includes('90')));
 const en={...f.api,lang:'en',bindCopy:undefined,copyLabel:undefined};
 const english=new BrowserElement('root');
 root.PandoraHeroPath.viewGrowth(english,en);
 const enBranch=walk(english).find(n=>n.attributes?.['data-path-branch']==='benevolence');
 const enCount=walk(enBranch).find(n=>n.className==='count');
 assert.match(enCount.attributes['aria-label'],/^Innate \/ invested \/ mastery: \d+ \/ \d+ \/ \d+$/);
});

test('class-limited skills keep individual numbers in the separate details list',()=>{
 const f=fixture('CLERIC','melee','brush');
 const skills=[8,12].map((threshold,index)=>({
  id:980+index,name:'Grouped '+threshold,classes:{CLERIC:true},
  branch:'brush',reqs:[{branch:'brush',amount:threshold}]
 }));
 f.api.skillCatalog=skills;
 f.api.milestones=()=>[
  {threshold:8,skills:[skills[0]],locked:false},
  {threshold:12,skills:[skills[1]],locked:true}
 ];
 let selected=null;
 f.api.onSkill=skill=>selected=skill;
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const ticks=walk(f.target).filter(x=>String(x.className).includes('path-unlock-notch'));
 assert.deepEqual(ticks.map(x=>x.attributes['data-milestone-points']),['8','12']);
 const details=walk(f.target).find(x=>x.className==='path-unlock-details');
 const captions=walk(details).filter(x=>x.tag==='small').map(x=>
  walk(x).map(child=>child.textContent||'').join(''));
 assert.ok(captions.some(x=>x.includes('8 оч.')));
 assert.ok(captions.some(x=>x.includes('12 оч.')&&x.includes('выше лимита')));
 const options=walk(details).filter(x=>x.tag==='button');
 options[1].listeners.click();assert.equal(selected.id,981);
 const heading=walk(f.target).find(x=>String(x.className).includes('game-tree-head active'));
 assert.ok(walk(heading).some(x=>x.tag==='small'&&
  walk(x).some(child=>String(child.textContent).includes('освоено'))));
});

test('requirements above 90 are visible only in the accessible list, never off the fixed track',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const mk=(id,threshold)=>({id,name:'Skill '+id,branch:'benevolence',
  classes:{CLERIC:1},charLevel:1,reqs:[{branch:'benevolence',amount:threshold}]});
 const normal=mk(90001,20),future=mk(90002,95);
 f.api.skillCatalog=[normal,future];
 f.api.milestones=()=>[{threshold:20,skills:[normal],locked:false},
  {threshold:95,skills:[future],locked:true}];
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const nodes=walk(f.target);
 const ticks=nodes.filter(x=>String(x.className).includes('path-unlock-notch'));
 const list=nodes.filter(x=>String(x.className).includes('path-unlock-skill'));
 assert.deepEqual(ticks.map(x=>x.attributes['data-milestone-points']),['20']);
 assert.equal(list.length,2);
 assert.equal(list[1].className.includes('unreachable'),true);
});

test('milestone at 90 responds to allocated branch points, even when manual mastery is zero',()=>{
 const css=read('pandora-studio-theme.css');
 assert.match(css,/\.path-integrated-track \.path-unlock-notch\{/);
 const f=fixture('CLERIC','prayer','benevolence');
 f.state.masteryAuto=false;
 const skill={id:9099,name:'Skill at 90',branch:'benevolence',
  classes:{CLERIC:1},charLevel:1,reqs:[{branch:'benevolence',amount:90}]};
 f.api.skillCatalog=[skill];
 f.api.milestones=()=>[{threshold:90,skills:[skill],locked:false}];
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const tick=walk(f.target).find(x=>String(x.className).includes('path-unlock-notch'));
 assert.ok(tick&&!tick.className.includes('reached'));
 const range=walk(f.target).find(x=>x.tag==='input'&&x.attributes.type==='range');
 range.value='90';range.listeners.input();
 assert.equal(f.state.points.benevolence,85);
 assert.equal(points.branchMastery(f.state,'benevolence',f.api.innate,f.api.branchCaps),0);
 assert.ok(tick.className.includes('reached'),
  'first skill uses allocated branch points, no circular green mastery requirement');
});

test('invested 0,1,2,0 preserves compact header, auto green follows effective level',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const row=walk(f.target).find(x=>x.attributes?.['data-path-branch']==='benevolence');
 assert.ok(row);
 assert.equal(row.children.length,2);
 assert.equal(row.children[0].children.length,1);
 const counter=row.children[1];
 const mastery=walk(f.target).find(x=>x.attributes?.['data-branch-control']==='benevolence:mastery-number');
 for(const n of [0,1,2,0]){
  f.range.value=String(5+n);f.range.listeners.input();
  assert.equal(row.children.length,2);
  assert.equal(row.children[0].children.length,1);
  assert.equal(counter.textContent,(5+n)+' / 90');
  assert.equal(mastery.value,String(5+n));
 }
 const css=read('pandora-studio-theme.css');
 assert.match(css,/\.game-tree-group \.branch-row>div>strong\{[\s\S]*?white-space:nowrap/);
 assert.match(css,/\.game-tree-group \.branch-row>\.count\{[\s\S]*?white-space:nowrap/);
});

test('clearing additional investment refunds only that branch; slider returns to its innate level',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 const field=walk(f.target).find(x=>x.attributes?.['data-branch-control']==='benevolence:potential-number');
 f.state.points.blessing=4;
 f.range.value='12';f.range.listeners.input();
 assert.equal(f.budget().spent,11);
 for(const raw of ['-1','1.5']){
  field.value=raw;field.listeners.change();
  assert.equal(f.state.points.benevolence,7);
  assert.equal(field.value,'7');
  assert.equal(f.range.value,'12');
 }
 field.value='';field.listeners.change();
 assert.equal(f.state.points.benevolence,0);
 assert.equal(f.state.points.blessing,4);
 assert.equal(f.budget().spent,4);
 assert.equal(field.value,'0');
 assert.equal(f.range.value,'5','the slider shows five class-start points');
 field.value='5';field.listeners.change();
 assert.equal(f.state.points.benevolence,5);
 field.value='0';field.listeners.change();
 assert.equal(f.state.points.benevolence,0);
});

test('empty manually trained mastery is zero and independent from starting branch allocation',()=>{
 const f=fixture('CLERIC','prayer','benevolence');
 f.state.masteryAuto=false;f.state.points.benevolence=8;
 f.state.masteryFormat=2;f.state.mastery.benevolence=6;
 const called=[];
 f.api.onMastery=(key,n)=>{
  called.push(n);return points.setTrained(f.state,key,n,f.api.innate,f.api.branchCaps)
 };
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const field=walk(f.target).find(x=>x.attributes?.['data-branch-control']==='benevolence:mastery-number');
 for(const raw of ['-2','2.5']){
  field.value=raw;field.listeners.change();
  assert.equal(field.value,'6');
  assert.equal(points.trained(f.state,'benevolence',f.api.innate,f.api.branchCaps),6);
 }
 assert.deepEqual(called,[]);
 field.value='';field.listeners.change();
 assert.deepEqual(called,[0]);
 assert.equal(points.trained(f.state,'benevolence',f.api.innate,f.api.branchCaps),0);
 assert.equal(f.state.points.benevolence,8);
 field.value='9';field.listeners.change();
 assert.equal(points.trained(f.state,'benevolence',f.api.innate,f.api.branchCaps),9);
 field.value='0';field.listeners.change();
 assert.equal(points.trained(f.state,'benevolence',f.api.innate,f.api.branchCaps),0);
});

test('real Vнезапный выстрел threshold 21 aligns with 18 invested above 3 class-start points',()=>{
 const skills=Object.values(JSON.parse(read('data/os/skills.json')));
 const ability=skills.find(x=>x.name==='Внезапный выстрел'&&x.learnable===true);
 assert.ok(ability,'official skill exists');
 assert.deepEqual(ability.reqs,[{branch:'archery',amount:50},{branch:'assassin',amount:21}]);
 const f=fixture('SNIPER','tactics','assassin');
 assert.equal(f.api.innate.assassin,3);
 assert.equal(points.setPotential(f.state,'assassin',18,f.api.innate,f.api.branchCaps),true);
 assert.equal(points.setPotential(f.state,'archery',45,f.api.innate,f.api.branchCaps),true);
 assert.equal(points.branchPotential(f.state,'assassin',f.api.innate,f.api.branchCaps),21);
 assert.equal(points.potential(f.state,'assassin'),18);
 assert.equal(root.PandoraHeroPath.readiness(ability,{...f.api,skillCatalog:[ability]}).learned,true,
  'unlock is reached with 18 manually invested points + 3 starting points');
 f.api.skillCatalog=[ability];
 f.api.milestones=()=>[{threshold:21,skills:[ability],locked:false}];
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const all=walk(f.target);
 const tick=all.find(node=>node.attributes?.['data-milestone-points']==='21');
 const numeric=all.find(node=>node.attributes?.['data-branch-control']==='assassin:potential-number');
 const mastery=all.find(node=>node.attributes?.['data-branch-control']==='assassin:mastery-number');
 const range=all.find(node=>node.attributes?.['data-branch-control']==='assassin:potential-range');
 const caption=walk(tick).find(node=>node.className==='path-milestone-investment');
 const notch=all.find(node=>node.className==='path-current-notch');
 assert.ok(tick&&numeric&&mastery&&caption&&notch);
 assert.equal(numeric.value,'18','Spent field excludes class start');
 assert.equal(range.value,'21','thumb displays total branch level');
 assert.equal(mastery.value,'21','automatic mastery follows branch level');
 assert.equal(tick.attributes['data-milestone-invested'],'18');
 assert.equal(caption.textContent,'Начально (оч.): 3 · Вложено (оч.): 18');
 assert.match(tick.attributes['aria-label'],/21 оч\. ветки.*Вложено \(оч\.\): 18/);
 const fraction=21/90,container=390,usable=container-42;
 const tickX=21+usable*21/90;
 const match=/calc\((\d+(?:\.\d+)?)% ([+-]) (\d+(?:\.\d+)?)px\)/.exec(notch.style.left);
 assert.ok(match);
 const notchX=container*Number(match[1])/100+
  (match[2]==='-'?-1:1)*Number(match[3]);
 assert.ok(Math.abs(notchX-tickX)<0.01,
  'milestone and current notch stay on the exact same 0..90 rail');
});

test('Tactics shows 44 trained / 44 learned / 29 invested, then 0 trained but 44 learned when auto is off',()=>{
 const f=fixture('SNIPER','tactics','assassin');
 f.state.points.archery=11;
 f.state.points.assassin=18;
 f.api.budget=f.budget();
 const count=()=>{
  root.PandoraHeroPath.viewGrowth(f.target,f.api);
  const head=walk(f.target).find(el=>el.attributes?.['data-path-group']==='tactics');
  assert.ok(head,'Tactics header must exist');
  const summary=head.children.find(el=>el.tag==='small');
  return walk(summary).map(el=>el.textContent||'').join('');
 };
 assert.equal(count(),'освоено 44 · изучено 44 · вложено 29');
 f.state.masteryAuto=false;
 f.state.mastery={};
 assert.equal(count(),'освоено 0 · изучено 44 · вложено 29');
});


test('Hero Path skill lookup is order-independent and hides internal ID in both languages',()=>{
 const skill={id:390077001,name:'Огненный удар',desc:'Игровой навык',
  classes:{WARRIOR:1},learnable:true,prereq:390077999,reqs:[]};
 const previous={id:390077999,name:'Первый огонь',classes:{WARRIOR:1},learnable:true,reqs:[]};
 const api={state:{level:20,points:{}},job:'WARRIOR',lang:'ru',
  skillCatalog:[skill,previous],catalogReady:true,query:'удар   ОГНЕННЫЙ',
  filter:'all',shown:24,selectedSkill:skill,
  icon:()=>null,hover:()=>{},onInspect:()=>{}};
 const target=new BrowserElement('root'),details=new BrowserElement('root');
 const render=()=>root.PandoraHeroPath.viewSkills(target,details,api);
 render();
 assert.equal(walk(target).filter(x=>x.attributes?.['data-skill-id']==='390077001').length,1,
  'Reversed words must find the original skill');
 assert.ok(walk(details).some(x=>x.className==='path-skill-previous-label'&&
  x.textContent==='Предыдущее умение'));
 assert.ok(walk(details).some(x=>x.className==='path-skill-previous-value'&&
  x.textContent==='Первый огонь'));
 assert.equal(walk(details).some(x=>x.tag==='dt'&&x.textContent==='ID умения'),false);
 assert.equal(walk(details).some(x=>String(x.textContent).includes('390077')),false,
  'A nontechnical player must not see unknown catalog identifiers');
 api.query='УДАР огненный';api.lang='en';
 render();
 assert.ok(walk(details).some(x=>x.className==='path-skill-previous-label'&&
  x.textContent==='Previous skill'));
 assert.ok(walk(details).some(x=>x.className==='path-skill-previous-value'&&
  x.textContent==='Первый огонь'));
 assert.equal(walk(details).some(x=>x.tag==='dt'&&x.textContent==='Skill ID'),false);
 api.query='390077001';render();
 assert.equal(walk(target).filter(x=>x.attributes?.['data-skill-id']==='390077001').length,1,
  'Internal ID search can still work without being displayed');
 api.query='огненный отсутствующий';render();
 assert.ok(walk(target).some(x=>x.textContent==='No skills match these filters.'));
});


test('English Hero Path skill search finds confirmed Russian source aliases without changing records',()=>{
 const skill={id:100051001,name:'Lunge',desc:'Increases Attack Speed',
  classes:{WARRIOR:1},learnable:true,reqs:[]};
 const sourceBefore=JSON.stringify(skill);
 const api={state:{level:40,points:{}},job:'WARRIOR',lang:'en',catalogReady:true,
  skillCatalog:[skill],query:'рывок',filter:'all',shown:24,selectedSkill:skill,
  skillSearchText:row=>[row.name,'Рывок',row.id].join(' '),
  icon:()=>null,hover:()=>{},onInspect:()=>{}};
 const target=new BrowserElement('root'),details=new BrowserElement('root');
 root.PandoraHeroPath.viewSkills(target,details,api);
 assert.equal(walk(target).filter(x=>x.attributes?.['data-skill-id']==='100051001').length,1);
 assert.ok(walk(details).some(x=>x.tag==='h3'&&x.textContent==='Lunge'));
 assert.equal(JSON.stringify(skill),sourceBefore,'Search must not rewrite official game data');
 api.query='LUNGE';root.PandoraHeroPath.viewSkills(target,details,api);
 assert.equal(walk(target).filter(x=>x.attributes?.['data-skill-id']==='100051001').length,1);
 api.query='разгон';root.PandoraHeroPath.viewSkills(target,details,api);
 assert.ok(walk(target).some(x=>x.textContent==='No skills match these filters.'));
 const app=sources['pandora-studio-app.js'];
 assert.ok(app.includes("catalogSource?.skills?.[String(skill.id)]?.name"),
  'Russian search alias must originate from the source game catalog');
 assert.ok(app.includes("officialEnglish?.skills?.[String(skill.id)]?.n"),
  'English search alias must originate from the verified EN catalog');
});


test('Hero Path detail omits zero character-level threshold rather than claiming unknown requirement',()=>{
 const rows=Object.values(JSON.parse(read('data/os/skills.json')));
 const noLevel=rows.find(skill=>skill.charLevel===0&&skill.learnable===true&&
  skill.classes?.WARRIOR===1&&skill.prereq==null&&
  Array.isArray(skill.reqs)&&skill.reqs.length>0);
 const levelFive=rows.find(skill=>skill.charLevel===5&&
  skill.classes?.WARRIOR===1&&skill.learnable===true);
 assert.ok(noLevel,'Test needs a real learnable level-zero Warrior skill');
 assert.ok(levelFive,'Test needs a real explicit character-level requirement');
 const target=new BrowserElement('root'),detail=new BrowserElement('root');
 const api={lang:'ru',state:{level:45,points:{}},job:'WARRIOR',
  skillCatalog:[noLevel,levelFive],catalogReady:true,query:'',filter:'all',
  shown:24,selectedSkill:noLevel,icon:()=>null,hover:()=>{},onInspect:()=>{},
  branchName:branch=>branch,innate:{},branchCaps:{}};
 root.PandoraHeroPath.viewSkills(target,detail,api);
 let captions=walk(detail).map(node=>node.textContent);
 assert.equal(captions.includes('Уровень персонажа'),false,
  'A sourced zero must not look like an unknown character-level restriction');
 assert.equal(captions.includes('Нет известного порога'),false);
 api.selectedSkill=levelFive;
 root.PandoraHeroPath.viewSkills(target,detail,api);
 captions=walk(detail).map(node=>node.textContent);
 assert.ok(captions.includes('Уровень персонажа'),
  'Known nonzero character-level requirement must remain visible');
 assert.ok(captions.includes('5'));
 api.lang='en';
 root.PandoraHeroPath.viewSkills(target,detail,api);
 captions=walk(detail).map(node=>node.textContent);
 assert.ok(captions.includes('Character level'));
 api.selectedSkill=noLevel;
 root.PandoraHeroPath.viewSkills(target,detail,api);
 captions=walk(detail).map(node=>node.textContent);
 assert.equal(captions.includes('Character level'),false);
 assert.equal(captions.includes('Unknown requirement'),false);
});


test('Hero Path displays localized element names without exposing OS codes or NONE',()=>{
 const skill=(id,name,element)=>({id,name,element,classes:{MAGE:1},learnable:true,reqs:[]});
 const ordinary=skill(1,'Ordinary skill','NONE'),fire=skill(2,'Fire skill','FIRE'),
  unknown=skill(3,'Unknown skill','UNMAPPED'),unnamed=skill(4,undefined,'COLD');
 const api={lang:'ru',state:{level:45,points:{}},job:'MAGE',catalogReady:true,
  skillCatalog:[ordinary,fire,unknown,unnamed],query:'',filter:'all',
  shown:24,selectedSkill:ordinary,icon:()=>null,hover:()=>{},onInspect:()=>{}};
 const target=new BrowserElement('root'),details=new BrowserElement('root');
 const render=()=>root.PandoraHeroPath.viewSkills(target,details,api);
 const captions=()=>walk(details).filter(n=>n.tag==='dt').map(n=>n.textContent);
 const values=()=>walk(details).filter(n=>n.tag==='dd').map(n=>n.textContent);
 render();
 assert.equal(captions().includes('Стихия'),false,'NONE must not be a shown element');
 api.selectedSkill=fire;render();
 assert.ok(captions().includes('Стихия'));
 assert.ok(values().includes('Огонь'));
 assert.equal(values().includes('FIRE'),false);
 api.lang='en';render();
 assert.ok(captions().includes('Element'));assert.ok(values().includes('Fire'));
 api.selectedSkill=unknown;render();
 assert.ok(values().includes('Unknown'));assert.equal(values().includes('UNMAPPED'),false);
 api.selectedSkill=unnamed;render();
 assert.ok(values().includes('Ice'));
 const card=walk(target).find(n=>n.attributes?.['data-skill-id']==='4');
 assert.ok(card?.attributes['aria-label'].includes('Unnamed skill'));
 assert.equal(card.attributes['aria-label'].includes('undefined'),false);
});

test('point-stepper hold instructions follow RU/EN Hero Path language',()=>{
 const {target,api}=fixture();
 const descriptions=()=>walk(target).filter(n=>n.attributes?.['aria-description'])
  .map(n=>n.attributes['aria-description']);
 assert.ok(descriptions().length>=2);
 assert.ok(descriptions().every(v=>v.startsWith('Нажмите,')));
 api.lang='en';root.PandoraHeroPath.viewGrowth(target,api);
 assert.ok(descriptions().length>=2);
 assert.ok(descriptions().every(v=>v==='Click to change by 1; hold to repeat.'));
});

test('Racial path remains disabled while its sibling caption edits without a pencil',()=>{
 const f=fixture('CLERIC','special','riding');f.api.canEdit=true;
 const edits=[];f.api.copyLabel=(key,ru)=>key==='racialBranch'?'Редакция':ru;
 f.api.editLabel=(node,key,ru,en)=>edits.push({key,ru,en,node});
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const ownerRows=walk(f.target).filter(x=>x.className==='path-racial-owner-row');
 assert.equal(ownerRows.length,1);
 const [race,label]=ownerRows[0].children;
 assert.equal(ownerRows[0].children.length,2);
 assert.equal(race.disabled,true);
 assert.equal(race.attributes['data-path-branch'],'race');
 assert.equal(walk(label).find(x=>x.tag==='strong').textContent,'Редакция');
 assert.equal(walk(race).find(x=>x.tag==='strong'),undefined);
 assert.ok(!walk(ownerRows[0]).some(x=>x.className==='path-racial-pencil'));
 assert.equal(edits.find(x=>x.key==='racialBranch')?.ru,'Расовые');
 assert.equal(edits.find(x=>x.key==='racialBranch')?.en,'Racial');
 assert.equal(f.budget().remaining,104);
});

test('Path group caption binds its own bilingual D1 key without editor icon',()=>{
 const f=fixture();f.api.canEdit=true;
 const edits=[];f.api.copyLabel=(key,ru)=>ru;
 f.api.editLabel=(node,key,ru,en)=>edits.push({node,key,ru,en});
 root.PandoraHeroPath.viewGrowth(f.target,f.api);
 const row=walk(f.target).find(x=>x.className==='game-tree-head-row');
 const caption=row.children[0].children.find(x=>x.tag==='strong');
 assert.ok(edits.some(x=>x.node===caption&&x.key.startsWith('group.')));
 assert.equal(row.children.filter(x=>x.tag==='button').length,1);
 assert.ok(!walk(row).some(x=>x.className==='path-group-pencil'));
});

test('Path Show More edits the caption without changing live count or adding a pencil',()=>{
 const f=fixture('CLERIC','special','riding');
 f.api.catalogReady=true;f.api.filter='all';f.api.query='';f.api.shown=24;
 f.api.skillCatalog=Array.from({length:26},(_,i)=>({
  id:i+1,name:'Test '+i,classes:{CLERIC:true},learnable:true,reqs:[]
 }));
 let calls=0;f.api.onMoreSkills=()=>calls++;f.api.onInspect=()=>{};
 f.api.canEdit=true;const edits=[];
 f.api.copyLabel=(key,ru)=>key==='skillShowMore'?'Другие навыки':ru;
 f.api.editLabel=(node,key,ru,en)=>edits.push({node,key,ru,en});
 const gallery=new BrowserElement('div'),details=new BrowserElement('div');
 root.PandoraHeroPath.viewSkills(gallery,details,f.api);
 const button=walk(gallery).find(x=>x.className==='path-show-more');
 assert.ok(button);
 assert.equal(button.children[0].textContent,'Другие навыки');
 assert.equal(button.children[1].textContent,' (2)');
 assert.equal(edits.find(x=>x.key==='skillShowMore')?.ru,'Показать ещё');
 assert.equal(edits.find(x=>x.key==='skillShowMore')?.en,'Show more');
 assert.ok(!walk(gallery).some(x=>x.className==='path-more-pencil'));
 // The fixture stores the last click listener; native DOM runs both the
 // owner click guard and its original action callback (real Chromium checks it).
 assert.match(sources['pandora-studio-hero-path.js'],/api\.guardAction\?\.\(showMore,caption\)/);
 assert.match(sources['pandora-studio-hero-path.js'],/showMore\.addEventListener\('keydown'/);
 assert.match(sources['pandora-studio-hero-path.js'],/caption\.dispatchEvent\(new KeyboardEvent\('keydown'/);
 assert.equal(button.children[1].textContent,' (2)');
 const plain=new BrowserElement('div');f.api.canEdit=false;
 root.PandoraHeroPath.viewSkills(plain,new BrowserElement('div'),f.api);
 const ordinary=walk(plain).find(x=>x.className==='path-show-more');
 ordinary.listeners.click({target:{closest:()=>null}});
 assert.equal(calls,1,'Normal single-click still loads more skills');
 assert.equal(walk(plain).filter(x=>x.className==='path-show-more').length,1);
 assert.equal(f.budget().remaining,104);
});

test('previous-skill caption keeps D1 copy independent from game skill name',()=>{
 const skill={id:91003,name:'Текущий навык',desc:'',classes:{WARRIOR:1},learnable:true,
  prereq:91002,reqs:[]};
 const previous={id:91002,name:'Проверенный предшественник',classes:{WARRIOR:1},learnable:true,reqs:[]};
 const api={state:{level:45,points:{}},job:'WARRIOR',lang:'ru',
  skillCatalog:[skill,previous],catalogReady:true,query:'',filter:'all',shown:24,
  selectedSkill:skill,icon:()=>null,hover:()=>{},onInspect:()=>{},canEdit:true};
 const calls=[];api.copyLabel=(key,ru,en)=>key==='skillPreviousLabel'?'Ранее изученное':ru;
 api.editLabel=(node,key,ru,en)=>calls.push({node,key,ru,en});
 const gallery=new BrowserElement('root'),details=new BrowserElement('root');
 const render=()=>root.PandoraHeroPath.viewSkills(gallery,details,api);
 render();
 let row=walk(details).find(x=>String(x.className).includes('path-skill-previous-row'));
 assert.ok(row);
 assert.equal(walk(row).find(x=>x.className==='path-skill-previous-label').textContent,'Ранее изученное');
 assert.equal(walk(row).find(x=>x.className==='path-skill-previous-value').textContent,
  'Проверенный предшественник');
 assert.equal(calls.find(x=>x.key==='skillPreviousLabel')?.en,'Previous skill');
 assert.ok(!walk(row).some(x=>x.className==='path-owner-pencil'));
 api.lang='en';api.copyLabel=(key,ru,en)=>en;render();
 row=walk(details).find(x=>String(x.className).includes('path-skill-previous-row'));
 assert.equal(walk(row).find(x=>x.className==='path-skill-previous-label').textContent,'Previous skill');
 assert.equal(walk(row).find(x=>x.className==='path-skill-previous-value').textContent,
  'Проверенный предшественник');
 assert.equal(skill.prereq,91002);
});

test('missing predecessor is hidden from Hero Path but preserved in the source catalog',()=>{
 const missing={id:91005,name:'Скилл',classes:{WARRIOR:1},learnable:true,
  prereq:91004,reqs:[]};
 const api={state:{level:45,points:{}},job:'WARRIOR',lang:'ru',
  skillCatalog:[missing],catalogReady:true,query:'',filter:'all',shown:24,
  selectedSkill:missing,icon:()=>null,hover:()=>{},onInspect:()=>{}};
 const gallery=new BrowserElement('root'),details=new BrowserElement('root');
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 assert.equal(root.PandoraHeroPath.futureSkillReachable(missing,api),false);
 assert.equal(walk(gallery).some(x=>x.attributes?.['data-skill-id']==='91005'),false);
 assert.equal(missing.prereq,91004,'Do not invent a missing prerequisite');
});

test('Skill results pager uses stable filtered order, pins selection and keeps the search',()=>{
 const skills=[
  {id:910100001,name:'Альфа удар',classes:{WARRIOR:1},learnable:true,reqs:[]},
  {id:910100002,name:'Бета удар',classes:{WARRIOR:1},learnable:true,reqs:[]},
  {id:910100003,name:'Гамма удар',classes:{WARRIOR:1},learnable:true,reqs:[]}
 ];
 const api={state:{level:45,points:{}},job:'WARRIOR',lang:'ru',
  skillCatalog:skills,catalogReady:true,query:'удар',filter:'all',shown:2,
  selectedSkill:skills[1],icon:()=>null,hover:()=>{},onInspect:(skill,context)=>{
   api.lastPagerDirection=context?.pagerDirection;
   api.selectedSkill=skill;render();
  }};
 const gallery=new BrowserElement('root'),details=new BrowserElement('root');
 const render=()=>root.PandoraHeroPath.viewSkills(gallery,details,api);
 const button=direction=>walk(details).find(node=>
  node.attributes?.['data-skill-list-direction']===direction);
 const position=()=>walk(details).find(node=>node.className==='path-skill-list-position');
 const positionText=()=>position().children.map(node=>node.textContent).join('');
 const pinned=()=>walk(gallery).find(node=>node.attributes?.['data-skill-id'])?.attributes?.['data-skill-id'];
 render();
 assert.equal(positionText(),'2 из 3');
 const pagerWord=()=>walk(position()).find(node=>node.className==='path-skill-pager-separator');
 assert.equal(pagerWord()?.textContent,'из');
 assert.equal(pinned(),'910100002');
 assert.equal(walk(gallery).filter(n=>n.className?.includes('path-skill-card')).length,2);
 assert.match(button('previous').attributes['aria-label'],/Альфа удар/);
 api.copyLabel=(key,ru)=>({skillPagerSeparator:'между QA',skillListPreviousAria:'Назад QA:',skillListNextAria:'Далее QA:',
  skillCardAvailableAria:'доступно QA',skillCardUnavailableAria:'недоступно QA'}[key]||ru);
 render();
 assert.equal(button('previous').attributes['aria-label'],'Назад QA: Альфа удар');
 assert.equal(pagerWord()?.textContent,'между QA');
 assert.equal(positionText(),'2 между QA 3');
 assert.equal(button('next').attributes['aria-label'],'Далее QA: Гамма удар');
 const card=walk(gallery).find(n=>n.attributes?.['data-skill-id']==='910100002');
 assert.match(card.attributes['aria-label'],/^Бета удар · (?:не)?доступно QA$/);
 api.copyLabel=undefined;
 button('next').listeners.click();
 assert.equal(api.lastPagerDirection,'next');
 assert.equal(api.selectedSkill.id,910100003);
 assert.equal(pinned(),'910100003','a result beyond the first two is pinned, not lost');
 assert.equal(positionText(),'3 из 3');
 assert.equal(pagerWord()?.textContent,'из');
 assert.equal(button('next').disabled,true);
 button('previous').listeners.click();
 assert.equal(api.lastPagerDirection,'previous');
 assert.equal(api.selectedSkill.id,910100002,'previous returns to the original stable neighbor');
 assert.equal(api.query,'удар');
 assert.equal(api.filter,'all');
 assert.equal(api.shown,2);
 api.lang='en';render();
 assert.equal(positionText(),'2 / 3');
 assert.equal(pagerWord()?.textContent,'/');
 assert.match(button('next').attributes['aria-label'],/Next in list: Гамма удар/);
 api.query='отсутствует';render();
 assert.equal(walk(details).some(n=>n.className==='path-skill-list-nav'),false);
 assert.equal(details.hidden,true);
});

test('Skill Path stays compact without a redundant future-mastery shortcut',()=>{
 const skills=[{id:100057001,name:'Безболезненность',classes:{JUGGERNAUT:1},learnable:true,reqs:[]},
  {id:100051001,name:'Рывок',classes:{JUGGERNAUT:1},learnable:true,reqs:[]}];
 const api={state:{level:45,points:{}},job:'JUGGERNAUT',lang:'ru',skillCatalog:skills,
  catalogReady:true,query:'',filter:'all',shown:24,selectedSkill:null,
  icon:()=>null,hover:()=>{},onInspect:skill=>{api.selectedSkill=skill;}};
 const gallery=new BrowserElement('root'),details=new BrowserElement('root');
 const render=()=>root.PandoraHeroPath.viewSkills(gallery,details,api);
 render();
 assert.equal(walk(gallery).filter(x=>x.className?.includes('path-skill-card')).length,2);
 assert.equal(walk(gallery).some(x=>String(x.className).includes('path-next-melee')),false);
 assert.equal(details.hidden,true);
 api.lang='en';render();
 assert.equal(walk(gallery).some(x=>String(x.className).includes('path-next-melee')),false);
 api.query='Рывок';render();
 assert.equal(walk(gallery).filter(x=>x.className?.includes('path-skill-card')).length,1);
 assert.equal(api.state.level,45);
});

test('Path help and skill-navigation copy bind bilingual D1 fields without touching source game values',()=>{
 const {target,api,state}=fixture('WARRIOR','melee','slash');
 const bound=[];
 api.copyLabel=(key,ru,en)=>api.lang==='en'?en:ru;
 api.bindCopy=(node,key,ru,en,attribute='text',suffix='',prefix='')=>{
  bound.push({key,attribute,suffix,prefix,node});
  const value=prefix+(api.lang==='en'?en:ru)+suffix;
  if(attribute==='text')node.textContent=value;
  else node.setAttribute(attribute,value);
 };
 root.PandoraHeroPath.viewGrowth(target,api);
 for(const key of ['branchPointHelp','greenMasteryHelp',
  'branchTrackAria','innateBaselineAria'])
  assert.ok(bound.some(entry=>entry.key===key),'Growth copy '+key+' is bound');
 api.selectedGroup='special';api.expandedBranch='';
 root.PandoraHeroPath.viewGrowth(target,api);
 assert.ok(bound.some(entry=>entry.key==='racialUnavailableAria'),
  'Disabled Racial branch accessibility copy is bound');
 const pointHelp=bound.filter(entry=>entry.key==='branchPointHelp');
 assert.deepEqual(pointHelp.map(row=>row.attribute),['data-help','aria-label']);
 assert.ok(pointHelp.some(row=>row.prefix.includes('Вложено')),
  'The edited help may not replace the fixed point-control label');
 assert.ok(bound.filter(row=>row.key==='branchTrackAria')
  .every(row=>row.suffix&&typeof row.suffix==='string'));
 assert.deepEqual(state.points,{},'Label rendering does not allocate a point');

 const source=[
  {id:91001,name:'Original prerequisite',classes:{WARRIOR:1},
   learnable:true,reqs:[]},
  {id:91002,name:'Current skill',classes:{WARRIOR:1},
   learnable:true,prereq:91001,rangeFromWeapon:true,reqs:[]},
  {id:91003,name:'Original successor',classes:{WARRIOR:1},
   learnable:true,prereq:91002,reqs:[]}
 ];
 const edits=[];
 const skillApi={...api,job:'WARRIOR',skillCatalog:source,catalogReady:true,
  query:'',filter:'all',shown:24,selectedSkill:source[1],onInspect:()=>{},
  canEdit:true,editLabel:(node,key)=>edits.push({node,key})};
 const gallery=new BrowserElement('root'),details=new BrowserElement('root');
 root.PandoraHeroPath.viewSkills(gallery,details,skillApi);
 for(const key of ['skillBrowseAria','skillWeaponRange','skillPreviousAria',
  'skillLineageAria','skillNextAria'])
  assert.ok(bound.some(row=>row.key===key),'Skill copy '+key+' is bound');
 const previous=bound.find(row=>row.key==='skillPreviousAria');
 const next=edits.find(row=>row.key==='skillNextLink');
 assert.equal(previous.suffix,' Original prerequisite');
 assert.ok(next,'The visible author caption is directly editable');
 assert.equal(next.node.textContent,'Следующее →');
 const lineage=walk(details).find(row=>row.className==='path-skill-lineage-link');
 assert.equal(walk(lineage).find(row=>row.className==='path-skill-lineage-name')
  ?.textContent,' Original successor');
 assert.equal(bound.some(row=>row.key==='skillNextLink'),false,
  'The whole button and catalog skill name must not be an owner-editable value');
 assert.equal(previous.node.textContent,'Original prerequisite');
 assert.equal(source[0].name,'Original prerequisite');
 assert.equal(source[2].name,'Original successor');
 assert.deepEqual(state.points,{},'Edited UI copy must not change skill allocation');
});

test('Hero Path editor plural captions keep counts and RU/EN word forms separate',()=>{
 const {api}=fixture();
 api.catalogReady=true;api.onInspect=()=>{};api.filter='all';api.query='';
 api.canEdit=true;let keys=[];
 api.copyLabel=(key,ru,en)=>api.lang==='en'?en:ru;
 api.editLabel=(node,key)=>{keys.push(key)};
 for(const [count,language,word,key]of [
  [0,'ru','умений','skillCountMany'],
  [1,'ru','умение','skillCountOne'],
  [2,'ru','умения','skillCountFew'],
  [5,'ru','умений','skillCountMany'],
  [1,'en','skill','skillCountOne'],
  [2,'en','skills','skillCountMany']
 ]){
  api.lang=language;keys=[];
  api.skillCatalog=Array.from({length:count},(_,i)=>({
   id:800000+i,name:'Test '+i,branch:'benevolence',
   classes:{CLERIC:true},learnable:true,reqs:[]
  }));
  const list=new BrowserElement('root'),details=new BrowserElement('detail');
  root.PandoraHeroPath.viewSkills(list,details,api);
  const caption=walk(list).find(node=>node.className.split(/\s+/).includes('path-skill-count-caption'));
  assert.ok(caption);
  assert.equal(caption.textContent,word);
  assert.equal(walk(list).find(node=>node.className==='path-skill-count-value')?.textContent,String(count)+' ');
  assert.equal(keys.filter(item=>item===key).length,1);
  assert.equal(keys.some(item=>item.includes(String(count))),false);
 }
});
test('upgrade owner copy never includes game level 50 or cast timings',()=>{
 const {api}=fixture();
 api.catalogReady=true;api.onInspect=()=>{};api.filter='all';api.query='';
 api.canEdit=true;api.copyLabel=(key,ru,en)=>api.lang==='en'?en:ru;
 const keys=[];api.editLabel=(node,key)=>keys.push(key);
 api.skillCatalog=[
  {id:900001,name:'Test skill',branch:'benevolence',
   classes:{CLERIC:true},learnable:true,charLevel:1,reqs:[],cast:2},
  {id:900002,name:'Test skill',branch:'benevolence',
   classes:{CLERIC:true},learnable:true,charLevel:50,prereq:900001,
   reqs:[],cast:1}
 ];
 api.selectedSkill=api.skillCatalog[0];
 const list=new BrowserElement('root'),details=new BrowserElement('detail');
 root.PandoraHeroPath.viewSkills(list,details,api);
 const note=walk(details).find(node=>node.className==='path-skill-version-note');
 assert.ok(note);
 assert.equal(walk(note).find(node=>node.className==='path-version-level')?.textContent,'50');
 assert.equal(walk(note).find(node=>node.className==='path-version-timing')?.textContent,'2 → 1');
 for(const key of ['skillUpgradeFutureBefore','skillUpgradeFutureAfter',
  'skillUpgradeCastBefore','skillUpgradeCastAfter'])assert.ok(keys.includes(key),key);
 assert.ok(!walk(note).some(node=>node.className==='path-owner-copy-text'&&
  (node.textContent==='50'||node.textContent==='2 → 1')));
});
test('click and hold controls bind authorial aria texts without editing point counts',()=>{
 const {api}=fixture(),seen=[];
 api.bindCopy=(node,key,ru,en,attribute,suffix,prefix)=>{
  seen.push({key,attribute,suffix,prefix});
  node.setAttribute(attribute,(prefix||'')+(api.lang==='en'?en:ru)+(suffix||''));
 };
 root.PandoraHeroPath.viewGrowth(new BrowserElement('root'),api);
 for(const key of ['pathHoldRepeatAria','pathDecreaseAria','pathIncreaseAria'])
  assert.ok(seen.some(item=>item.key===key),key);
 assert.ok(seen.filter(item=>item.key==='pathDecreaseAria').every(item=>
  item.attribute==='aria-label'&&item.suffix.endsWith(' на один')));
 assert.ok(seen.filter(item=>item.key==='pathHoldRepeatAria').every(item=>
  item.attribute==='aria-description'));
});

test('group totals update only numeric spans without deleting edited D1 captions',()=>{
 const {api,target,state}=fixture('CLERIC','prayer','benevolence');
 api.canEdit=true;
 const copied=[];
 api.copyLabel=(key,ru)=>key.startsWith('pathGroup')?'CUSTOM_'+key:ru;
 api.editLabel=(node,key)=>copied.push({node,key});
 root.PandoraHeroPath.viewGrowth(target,api);
 const group=walk(target).find(el=>el.attributes?.['data-path-group']==='prayer');
 const summary=walk(group).find(el=>el.className==='path-group-summary');
 assert.ok(summary);
 const labels=summary.children.filter(el=>el.className==='path-group-summary-copy');
 const values=summary.children.filter(el=>el.className==='path-group-summary-value');
 assert.deepEqual(labels.map(el=>el.textContent),[
  'CUSTOM_pathGroupTrained','CUSTOM_pathGroupLearned','CUSTOM_pathGroupInvested'
 ]);
 assert.equal(summary.children.filter(el=>el.tag==='#text').length,0,
  'Punctuation is isolated in DOM spans, not part of D1 content');
 assert.equal(values.length,3);
 const originals=[...labels];const startCount=values.map(el=>el.textContent);
 const range=walk(target).find(el=>el.attributes?.['data-branch-control']==='benevolence:potential-range');
 assert.ok(range);
 range.value=String(Number(range.value)+10);
 range.listeners.input();
 assert.equal(Number(state.points.benevolence),10);
 assert.ok(values.some((el,i)=>el.textContent!==startCount[i]),
  'At least one current group value must respond to a real investment');
 assert.ok(labels.every((el,i)=>el===originals[i]&&el.textContent.includes('CUSTOM_')),
  'Owner copy must remain bound and mounted after the slider updates');
 assert.equal(copied.filter(c=>c.key.startsWith('pathGroup')).length,15,
  'Each of five group summaries binds exactly three authorial captions');
});

test('numeric commits refresh skill readiness in place and preserve open details and owner caption drafts',()=>{
 const {api,target,state}=fixture('CLERIC','prayer','benevolence');
 api.canEdit=true;api.copyLabel=(key,ru)=>key==='pathUnlockReady'?'CUSTOM READY':ru;
 const bindings=[];api.editLabel=(node,key)=>bindings.push({node,key});
 const skill={id:901236,name:'Readiness check',classes:{CLERIC:true},charLevel:1,
  branch:'benevolence',learnable:true,reqs:[{branch:'benevolence',amount:20}]};
 api.skillCatalog=[skill];api.milestones=()=>[{threshold:20,skills:[skill],locked:false}];
 root.PandoraHeroPath.viewGrowth(target,api);
 const find=className=>walk(target).find(node=>node.classList?.contains(className));
 const field=walk(target).find(node=>node.attributes?.['data-branch-control']==='benevolence:potential-number');
 const details=find('path-unlock-details'),row=find('path-unlock-skill'),word=find('path-unlock-state');
 const tick=find('path-unlock-notch');
 details.open=true;
 assert.equal(word.hidden,true);assert.equal(row.classList.contains('reached'),false);
 field.value='15';field.listeners.change();
 assert.equal(state.points.benevolence,15);
 assert.equal(word.hidden,false);assert.equal(word.textContent,'CUSTOM READY');
 assert.equal(row.classList.contains('reached'),true);assert.equal(tick.classList.contains('reached'),true);
 assert.equal(find('path-unlock-details'),details);assert.equal(details.open,true);
 assert.equal(find('path-unlock-state'),word);
 assert.equal(bindings.filter(({key})=>key==='pathUnlockReady').length,1,
  'Accepting numbers must not register the same owner caption again');
 const draft=new BrowserElement('input');draft.value='unsaved owner wording';
 word.append(draft);word.isContentEditable=true;
 field.value='0';field.listeners.change();
 assert.equal(state.points.benevolence,0);
 assert.equal(row.classList.contains('reached'),false);assert.equal(tick.classList.contains('reached'),false);
 assert.equal(word.children[0],draft);assert.equal(draft.value,'unsaved owner wording');
 assert.equal(word.hidden,false,'An active owner caption remains visible while readiness changes');
 word.isContentEditable=false;
 field.value='0';field.listeners.change();
 assert.equal(word.hidden,true);assert.equal(details.open,true);
});

test('requirements use bilingual editable fragments while source numbers and branches are immutable',()=>{
 const {api}=fixture('CLERIC','prayer','benevolence');
 api.canEdit=true;
 const bound=[];
 api.editLabel=(node,key)=>bound.push({node,key,attr:'direct'});
 api.bindCopy=(node,key,ru,en,attr='text',suffix='',prefix='')=>{
  bound.push({node,key,attr,prefix,suffix});
  if(attr==='text')node.textContent=prefix+(api.lang==='en'?en:ru)+suffix;
  else node.setAttribute(attr,prefix+(api.lang==='en'?en:ru)+suffix);
 };
 api.catalogReady=true;api.filter='all';api.query='';
 api.icon=()=>null;api.hover=()=>{};api.onInspect=()=>{};
 const skill={id:901235,name:'Check requirement',classes:{CLERIC:true},
  branch:'benevolence',learnable:true,reqs:[{branch:'benevolence',amount:10}]};
 api.skillCatalog=[skill];api.selectedSkill=skill;
 const gallery=new BrowserElement('root'),details=new BrowserElement('details');
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 const line=walk(details).find(node=>node.className==='path-skill-requirement-row');
 assert.ok(line);
 const names=line.children.filter(el=>el.className==='path-requirement-name');
 const numbers=line.children.filter(el=>el.className==='path-requirement-value');
 assert.equal(names.length,1);
 assert.equal(names[0].textContent,'benevolence');
 assert.deepEqual(numbers.map(el=>el.textContent),[
  '10',String(points.branchBase(api.innate,'benevolence')),
  String(points.branchPotential(api.state,'benevolence',api.innate,api.branchCaps)),
  String(points.branchMastery(api.state,'benevolence',api.innate,api.branchCaps))
 ]);
 assert.deepEqual(line.children.filter(el=>el.className==='path-requirement-caption')
  .map(el=>el.textContent),['порог','старт','доступно','освоено']);
 assert.equal(line.children.filter(el=>el.className==='path-requirement-value').length,4);
 assert.deepEqual(bound.filter(x=>x.key.startsWith('pathReq')).map(x=>x.key),[
  'pathReqThreshold','pathReqInnate','pathReqPotential','pathReqTrained'
 ]);
 assert.ok(!bound.some(x=>x.key.includes('901235')||x.key.includes('benevolence')));
});

test('compact automatic mastery keeps the live numeric field and restores manual controls',()=>{
 const {target,api,range}=fixture('CLERIC','prayer','benevolence');
 const auto=walk(target).find(node=>node.classList?.contains('path-point-mastery-auto'));
 assert.ok(auto,'Automatic mastery needs a distinct presentation state');
 const field=walk(auto).find(node=>node.tag==='input');
 assert.equal(field.disabled,true);
 const before=field;
 range.value='15';range.listeners.input();
 assert.equal(field.value,'15','The same auto readout follows real allocation changes');
 assert.equal(walk(auto).find(node=>node.tag==='input'),before);
 api.state.masteryAuto=false;
 root.PandoraHeroPath.viewGrowth(target,api);
 assert.equal(walk(target).some(node=>node.classList?.contains('path-point-mastery-auto')),false);
 const manual=walk(target).find(node=>node.classList?.contains('path-point-mastery'));
 assert.equal(walk(manual).find(node=>node.tag==='input').disabled,false);
 assert.equal(walk(manual).filter(node=>node.tag==='button').length,2);
 assert.ok(walk(manual).filter(node=>node.tag==='button').every(node=>!node.disabled));
});

test('skill-page scroll restores after complete details and resets for another selection',()=>{
 const {api}=fixture('CLERIC','prayer','benevolence');
 const skill=id=>({id,name:'Skill '+id,classes:{CLERIC:true},learnable:true,
  branch:'benevolence',charLevel:1,reqs:[]});
 api.catalogReady=true;api.skillCatalog=[skill(991001),skill(991002)];
 api.selectedSkill=api.skillCatalog[0];api.query='';api.filter='all';
 const gallery=new BrowserElement('root'),details=new BrowserElement('details');
 let currentScroll=0,finalNode=null;
 const writes=[],page={};
 gallery.closest=selector=>selector==='#pathSkillsPage'?page:null;
 Object.defineProperty(page,'scrollTop',{
  get:()=>currentScroll,
  set:value=>{
   const complete=details.children.includes(finalNode);
   writes.push({value,complete});currentScroll=complete?value:0;
  }
 });
 api.skillWiki=()=>{finalNode=new BrowserElement('button');return finalNode};
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 assert.equal(page.scrollTop,0);
 page.scrollTop=137;
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 assert.equal(page.scrollTop,137,'Re-rendering the same selected skill preserves page scroll');
 api.selectedSkill=api.skillCatalog[1];
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 assert.equal(page.scrollTop,0,'The new skill details are revealed at the top');
 assert.ok(writes.every(row=>row.complete),'Never restore while details are still empty');
 // Independent lightweight DOM clients keep the existing grid fallback.
 delete gallery.closest;
 gallery.querySelector=selector=>walk(gallery).find(node=>
  selector==='.path-skill-grid'&&node.className==='path-skill-grid')||null;
 const oldGrid=gallery.querySelector('.path-skill-grid');oldGrid.scrollTop=93;
 root.PandoraHeroPath.viewSkills(gallery,details,api);
 assert.equal(gallery.querySelector('.path-skill-grid').scrollTop,93);
});

test('rich milestone portal preserves nodes and releases listeners after Escape, scroll and removal',()=>{
 const src=sources['pandora-studio-hero-path.js'];
 const start=src.indexOf('let activeMilestonePreview='),end=src.indexOf('// Skill markers are sorted',start);
 assert.ok(start>=0&&end>start);
 const docListeners=new Map(),winListeners=new Map(),watchers=[],helpCalls=[];
 const listen=(store,type,fn)=>{if(!store.has(type))store.set(type,new Set());store.get(type).add(fn)};
 const unlisten=(store,type,fn)=>store.get(type)?.delete(fn);
 const count=store=>[...store.values()].reduce((sum,set)=>sum+set.size,0);
 class PortalNode extends BrowserElement{
  constructor(tag,rect={left:140,right:142,top:200,bottom:212,width:2,height:12}){
   super(tag);this.parentNode=null;this.rect=rect;
  }
  get isConnected(){return this.tag==='body'||Boolean(this.parentNode?.isConnected)}
  append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node)}}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null}}
  getClientRects(){return this.isConnected?[this.rect]:[]}
  getBoundingClientRect(){return this.rect}
  getAttribute(key){return this.attributes[key]??null}
  closest(selector){return selector==='#skillBranches'?scroller:null}
 }
 const body=new PortalNode('body'),scroller=new PortalNode('scroller',
  {left:100,right:500,top:100,bottom:800,width:400,height:700});
 body.append(scroller);
 const node=()=>{const tick=new PortalNode('tick'),preview=new PortalNode('preview',
  {left:0,right:280,top:0,bottom:100,width:280,height:100});
  preview.className='path-milestone-tooltip';tick.append(preview);scroller.append(tick);
  return{tick,preview};};
 const a=node(),b=node();
 class Watcher{
  constructor(callback){this.callback=callback;this.active=false;watchers.push(this)}
  observe(){this.active=true}
  disconnect(){this.active=false}
  notify(){if(this.active)this.callback([])}
 }
 const fakeDocument={body,documentElement:{clientWidth:1000,clientHeight:850},
  addEventListener:(type,fn)=>listen(docListeners,type,fn),
  removeEventListener:(type,fn)=>unlisten(docListeners,type,fn)};
 const fakeRoot={innerWidth:1000,innerHeight:850,
  addEventListener:(type,fn)=>listen(winListeners,type,fn),
  removeEventListener:(type,fn)=>unlisten(winListeners,type,fn),
  PandoraGuideTooltip:{
   linkDescription:(node,id)=>node.setAttribute('aria-describedby',id),
   unlinkDescription:node=>node.removeAttribute('aria-describedby'),
   attach:(node,copy)=>helpCalls.push(copy)
  }};
 const portal=Function('root','document','MutationObserver',src.slice(start,end)+
  ';return{show:showMilestonePreview,dismiss:dismissMilestonePreview,help:attachPointHelp};')(
  fakeRoot,fakeDocument,Watcher);
 portal.show(a.tick,a.preview,'focus');
 assert.equal(a.preview.parentNode,body);
 assert.equal(a.tick.getAttribute('aria-describedby'),a.preview.id);
 assert.equal(a.preview.classList.contains('path-milestone-floating'),true);
 assert.equal(count(docListeners),3);assert.equal(count(winListeners),2);
 portal.show(b.tick,b.preview,'hover');
 assert.equal(a.preview.parentNode,a.tick,'Return the original rich subtree, without cloning it');
 assert.equal(b.preview.parentNode,body);
 assert.equal(count(docListeners),3);assert.equal(count(winListeners),2);
 assert.equal(watchers.filter(w=>w.active).length,1);
 b.tick.remove();watchers.forEach(w=>w.notify());
 assert.equal(b.preview.parentNode,null,'Detached sources leave no floating preview');
 assert.equal(count(docListeners)+count(winListeners),0);
 assert.equal(watchers.filter(w=>w.active).length,0);
 portal.show(a.tick,a.preview,'focus');
 let escaped=false;
 [...docListeners.get('keydown')][0]({key:'Escape',target:a.tick,
  preventDefault:()=>escaped=true,stopPropagation(){}});
 assert.equal(escaped,true);assert.equal(a.preview.parentNode,a.tick);
 assert.equal(a.preview.classList.contains('path-milestone-floating'),false);
 assert.equal(a.tick.getAttribute('aria-describedby'),null);
 assert.equal(count(docListeners)+count(winListeners),0);
 portal.show(a.tick,a.preview,'hover');
 a.tick.rect={...a.tick.rect,top:70,bottom:82};
 [...docListeners.get('scroll')][0]();
 assert.equal(a.preview.parentNode,a.tick,'A marker scrolled out of view closes its preview');
 assert.equal(count(docListeners)+count(winListeners),0);
 // Existing owner-bound labels supply their current copy on every opening.
 const title=new PortalNode('label');title.setAttribute('data-help','Original help');
 portal.help(title);title.setAttribute('data-help','Updated owner help');
 title.listeners.pointerenter();
 assert.deepEqual(helpCalls,['Original help','Updated owner help']);
 portal.dismiss();
});
