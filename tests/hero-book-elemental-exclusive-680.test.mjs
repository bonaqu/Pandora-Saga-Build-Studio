import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('pandora-studio-app.js'),book=read('pandora-studio-hero-book.js'),
 calcSource=read('pandora-os-character-calculator.js');
const host={};Function('window',calcSource)(host);
const C=host.PandoraOSCalculator,skills=JSON.parse(read('data/os/skills.json'));
const elemental=[410003001,410015001,410025001,430054001,440005501];
const classes=JSON.parse(read('data/os/classes.json'));
for(const file of ['pandora-studio-remaked-buffs.js','pandora-studio-encyclopedia-catalog.js',
 'pandora-studio-honor-guide.js'])
 Function('window',read(file))(host);
const characterSource=Object.fromEntries(['items','souls','racialPassives','meta']
 .map(key=>[key,JSON.parse(read('data/os/'+key+'.json'))]));
const extract=(start,end)=>{
 const from=app.indexOf(start),to=app.indexOf(end,from+start.length);
 assert.ok(from>=0&&to>from,'Run the actual app function: '+start);return app.slice(from,to);
};
const setterSource=extract('function setAttributeBuff(key,value){','\nfunction budgetSummary(){');

function changedSource(id,mode){
 const changed=structuredClone(skills);
 if(mode==='missing')delete changed[id];
 else changed[id].funcs[0].fv2[0]=1;
 return JSON.parse(JSON.stringify(changed));
}
function assertCharacterSource(source){
 assert.equal(host.PandoraWikiCatalog.validateCharacterCatalog({...characterSource,skills:source}),true);
}
function setterFixture(source=skills,attributes={}){
 const state={name:'Retained resistance',level:45,race:0,job:0,
  points:{slash:0},equipment:{0:{id:601}},attributeBuffs:structuredClone(attributes)};
 const calls={persist:0,preview:0,stats:0,vitals:0};
 const setter=Function('state','window','catalog','persist','previewBaseStats',
  'renderOriginStats','renderOriginVitals',setterSource+';return setAttributeBuff;')(
  state,host,{skills:source,classes},()=>{calls.persist++},()=>{calls.preview++;return{}},
  ()=>{calls.stats++},()=>{calls.vitals++});
 return {state,calls,setter};
}
const rawProfiles=()=>({priestClass:'CLERIC',priestEnabled:false,priestSpi:'137',
 priestBlessing:500,priestHymn:66,priestGratia:true,priestLapisMedio:true,
 priestEncouragement:true,allyPeaceSpi:131,allyPeaceHymn:46,allyNaturalLevel:56,
 allyHealingSpi:133,allyHealingLevel:51,allyHealingMastery:41,
 allyRegeneration:true,allyRestoration:true,remakedSkillIds:[330005001,340003001],
 guildLevel:8,guildHp:3,mounted:true,extension:{unchanged:['raw',17]}});

class Element {
 constructor(tag){this.tag=tag;this.tagName=tag.toUpperCase();this.children=[];
  this.attributes={};this.dataset={};this.style={};this.className='';this.textContent='';
  this.listeners={};this.checked=false;this.disabled=false;this.hidden=false;
 }
 append(...nodes){for(const node of nodes){if(node&&typeof node==='object')node.parentElement=this;this.children.push(node)}}
 prepend(...nodes){this.children.unshift(...nodes)}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(key,value){this.attributes[key]=String(value)}
 removeAttribute(key){delete this.attributes[key]}
 addEventListener(name,fn){this.listeners[name]=fn}
 get firstChild(){return this.children[0]||null}
 remove(){}
}
const walk=node=>[node,...(node.children||[]).filter(n=>n&&typeof n==='object').flatMap(walk)];
function renderBuffs({source=skills,selected=[],lang='ru',copy={},onBuff=()=>{}}={}){
 const document={documentElement:{lang},createElement:tag=>new Element(tag),
  createTextNode:text=>Object.assign(new Element('#text'),{textContent:text})};
 const window={...host};Function('window','document',book)(window,document);
 const target=new Element('root');
 window.PandoraStageAttributes.render(target,{page:'buffs',
  buffs:{resistanceSkillIds:selected,priestEnabled:false},
  gameTerms:{skills:source,classes},resistanceSkillChoices:C.resistanceSkillChoices(source),copy,onBuff});
 const nodes=walk(target),field=id=>nodes.find(node=>node.tag==='input'&&
  node.attributes['data-book-setting']==='resistSkill:'+id);
 return {target,nodes,field};
}

test('five elemental casts remain a separate standard group with mutual exclusivity',()=>{
 const f=renderBuffs({selected:[410003001]});
 const controls=f.nodes.filter(node=>node.tag==='input'&&
  node.attributes['data-book-setting']?.startsWith('resistSkill:'));
 assert.deepEqual(controls.map(node=>Number(node.attributes['data-book-setting'].slice(12))),elemental);
 assert.equal(controls.filter(node=>node.checked).length,1);
 const groups=new Set(controls.map(node=>node.parentElement.parentElement));
 assert.equal(groups.size,1,'All elemental spells share the same ordinary section');
 assert.equal([...groups][0].tag,'section');
 assert.equal([...groups][0].className,'stage-book-buff-group');
 assert.equal(f.field(330004001),undefined,'Divine Blessing remains an independent Ally buff');
});

test('current OS elemental IDs allow one signed effect only, independently of Divine Blessing',()=>{
 const options=C.resistanceSkillChoices(skills).filter(s=>s.id!==330004001);
 assert.deepEqual(options.map(s=>s.id),elemental);
 for(const option of options){
  const single=C.resistanceSkillPreview({skillCatalog:skills,selected:[option.id]});
  assert.deepEqual(single.bonuses,option.effects);
  assert.equal(single.rows.length,1);
 }
 const old=C.resistanceSkillPreview({skillCatalog:skills,
  selected:[410003001,410015001,410025001]});
 assert.deepEqual(old.bonuses,options[0].effects);
 assert.equal(old.rows.length,1);
 const divine=C.resistanceSkillPreview({skillCatalog:skills,
  selected:[330004001,410003001,410015001]});
 assert.equal(divine.bonuses.magic,25);
 assert.equal(divine.bonuses.fire,50);
 assert.equal(divine.bonuses.ice,-25);
 assert.equal(divine.rows.length,2);
});

for(const mode of ['unknown FV2','missing'])
test('1116 the actual setter removes only the retained resistance with '+mode+' source',()=>{
 for(const id of elemental){
  const other=id===410003001?410015001:410003001,source=changedSource(id,mode);
  assertCharacterSource(source);
  const attributes={...rawProfiles(),resistanceSkillIds:[330004001,other,id,id]};
  const f=setterFixture(source,attributes),before=structuredClone(f.state),sourceBefore=structuredClone(source);
  f.setter('resistSkill:'+id,false);
  assert.deepEqual(f.state,{...before,attributeBuffs:{...before.attributeBuffs,
   resistanceSkillIds:[330004001,other]}},
   'Unchecking removes its own saved ID without normalizing any sibling profile');
  assert.deepEqual(f.calls,{persist:1,preview:1,stats:1,vitals:1});
  assert.deepEqual(source,sourceBefore);
 }
});

test('1116 removing a nonactive legacy resistance leaves the active effect and Divine alias intact',()=>{
 const f=setterFixture(skills,{...rawProfiles(),resistanceSkillIds:[330004001,410003001,410015001]});
 const before=structuredClone(f.state),old=C.resistanceSkillPreview({skillCatalog:skills,
  selected:f.state.attributeBuffs.resistanceSkillIds});
 f.setter('resistSkill:410015001',false);
 assert.deepEqual(f.state,{...before,attributeBuffs:{...before.attributeBuffs,
  resistanceSkillIds:[330004001,410003001]}});
 assert.deepEqual(C.resistanceSkillPreview({skillCatalog:skills,
  selected:f.state.attributeBuffs.resistanceSkillIds}),old);
});

test('1116 an unsupported resistance cannot be newly enabled or re-enabled from a retained choice',()=>{
 for(const mode of ['unknown FV2','missing'])for(const id of elemental){
  const source=changedSource(id,mode);assertCharacterSource(source);
  for(const selection of [[330004001],[330004001,id]]){
   const f=setterFixture(source,{...rawProfiles(),resistanceSkillIds:selection});
   const before=structuredClone(f.state);
   f.setter('resistSkill:'+id,true);
   assert.deepEqual(f.state,before);
   assert.deepEqual(f.calls,{persist:0,preview:0,stats:0,vitals:0});
  }
 }
});

test('1116 supported new resistance selections stay exclusive and keep independent Divine Blessing',()=>{
 const extra=445555555,source=structuredClone(skills);
 source[extra]={...structuredClone(source[410003001]),id:extra,name:'Additional source resistance'};
 assertCharacterSource(source);
 for(const id of [...elemental,extra]){
  const f=setterFixture(source,{resistanceSkillIds:[330004001,...elemental]});
  f.setter('resistSkill:'+id,true);
  assert.deepEqual(f.state.attributeBuffs.resistanceSkillIds,[330004001,id]);
  assert.deepEqual(f.calls,{persist:1,preview:1,stats:1,vitals:1});
  assert.deepEqual(C.resistanceSkillPreview({skillCatalog:source,
   selected:f.state.attributeBuffs.resistanceSkillIds}).rows.map(row=>row.id),[330004001,id]);
 }
});

for(const mode of ['unknown FV2','missing'])
test('1116 Book retains checked removable resistance rows with '+mode+' source in RU and EN',()=>{
 for(const id of elemental)for(const lang of ['ru','en']){
  const source=changedSource(id,mode),selected=[id],before=structuredClone(source),events=[];
  assertCharacterSource(source);
  const copy={
   'guideedit.book.buffs.reason.allyProfileUnavailable':JSON.stringify({ru:'Только союзник QA',en:'Ally only QA'}),
   'guideedit.book.buffs.reason.resistanceUnavailable':JSON.stringify({ru:'Сопротивление не действует QA',en:'Resistance inactive QA'})
  };
  const f=renderBuffs({source,selected,lang,copy,onBuff:(...args)=>events.push(args)}),field=f.field(id);
  assert.ok(field,'The saved '+id+' selection cannot disappear when its source is unavailable');
  assert.equal(field.checked,true);assert.equal(field.disabled,false);
  const row=walk(field.parentElement),summary=row.find(node=>
   node.attributes['data-book-buff-summary']==='resistSkill:'+id);
  assert.ok(!summary||summary.hidden||summary.textContent==='','Unavailable source has no numeric claim');
  const reasons=row.filter(node=>node.attributes['data-book-resistance-unapplied']==='resistSkill:'+id&&!node.hidden);
  assert.equal(reasons.length,1,'The saved unavailable choice exposes one Not applied status');
  assert.equal(reasons[0].textContent,lang==='en'?'Resistance inactive QA':'Сопротивление не действует QA',
   'Resistance status uses its own authored RU/EN key, never the allied-profile override');
  const count=f.nodes.find(node=>node.className==='stage-buff-overview').children.find(node=>node.tag==='strong');
  assert.equal(count.textContent,'1','The unavailable saved choice still belongs to the configured count');
  field.listeners.change({target:{checked:false}});
  assert.deepEqual(events,[['resistSkill:'+id,false]],'Its actual rendered control can request removal');
  assert.deepEqual(C.resistanceSkillPreview({skillCatalog:source,selected}).bonuses,{});
  assert.deepEqual(selected,[id]);assert.deepEqual(source,before);
  const unselected=renderBuffs({source,selected:[],lang}).field(id);
  assert.ok(!unselected||!unselected.checked&&unselected.disabled,
   'An unavailable source must not offer a new selectable effect');
 }
});

test('1116 all retained legacy choices remain checked while only the original reader-order effect applies',()=>{
 const selected=[440005501,410015001,410003001],f=renderBuffs({selected});
 for(const id of selected){
  const field=f.field(id);assert.ok(field);assert.equal(field.checked,true);assert.equal(field.disabled,false);
  const summary=walk(field.parentElement).find(node=>node.attributes['data-book-buff-summary']==='resistSkill:'+id);
  const status=walk(field.parentElement).filter(node=>
   node.attributes['data-book-resistance-unapplied']==='resistSkill:'+id&&!node.hidden);
  if(id===410003001){assert.equal(status.length,0);assert.ok(summary&&!summary.hidden&&summary.textContent)}
  else{assert.equal(status.length,1);assert.ok(!summary||summary.hidden||summary.textContent==='')}
 }
 assert.equal(f.nodes.find(node=>node.className==='stage-buff-overview').children
  .find(node=>node.tag==='strong').textContent,'3');
 assert.deepEqual(C.resistanceSkillPreview({skillCatalog:skills,selected}).bonuses,
  {fire:50,ice:-25,lightning:-25});
 assert.deepEqual(selected,[440005501,410015001,410003001]);
});
