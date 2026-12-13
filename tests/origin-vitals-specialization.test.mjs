import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
const classes=JSON.parse(read('data/os/classes.json'));

test('Origin labels show only ОЗ/ОМ, no icons or approximation marks',()=>{
 assert.match(html,/<span data-i18n="hpShort">ОЗ<\/span><strong id="originHp">/);
 assert.match(html,/<span data-i18n="mpShort">ОМ<\/span><strong id="originMp">/);
 assert.doesNotMatch(html,/♥ ОЗ|✦ ОМ|Выбери облик/);
 assert.match(html,/data-origin-copy-static="race">Раса<\/span> <span[^>]*>Выбери расу<\/span>/);
 assert.match(css,/\.origin-vital\{[\s\S]*?min-height:66px/);
});
test('HP/MP are calculated integers and coverage limitations remain transparent',()=>{
 const a=app.indexOf('function refreshOriginVitalsAccessible(){');
 const b=app.indexOf('\nfunction setVitalsEnhancement(key,value){',a);
 assert.ok(a>=0&&b>a);
 const code=app.slice(a,b),nodes={
  originHp:{textContent:''},originMp:{textContent:''},
  originVitals:{attributes:{},setAttribute(key,value){this.attributes[key]=value},title:'old',
   querySelector(key){return {textContent:key.includes('hpShort')?'ОЗ':'ОМ'}}}
 };
 let calc={hp:2066,mp:543},invalid=[];
 const render=Function('$','previewBaseStats','lang','refreshOpenHeroBook',
  'ownerDockPatchAttr','statsUiText','invalidAttributeAllocations',code+'\nreturn renderOriginVitals;')(
  k=>nodes[k],()=>calc,'ru',()=>{},
  (node,key,value)=>node.setAttribute(key,value),
  key=>key==='invalidAllocationHelp'?'Некоторые сохранённые значения характеристик некорректны. Расчёт приостановлен.':
   'ОЗ и ОМ появятся после загрузки игровых данных.',()=>invalid);
 render();
 assert.equal(nodes.originHp.textContent,'2066');
 assert.equal(nodes.originMp.textContent,'543');
 assert.equal(nodes.originVitals.attributes['aria-label'],'ОЗ 2066, ОМ 543');
 assert.equal(nodes.originVitals.title,'');
 calc={hp:2077,mp:550};render();
 assert.equal(nodes.originHp.textContent,'2077');
 calc=null;render();
 assert.equal(nodes.originHp.textContent,'—');
 assert.equal(nodes.originMp.textContent,'—');
 assert.equal(nodes.originVitals.attributes['aria-label'],
  'ОЗ и ОМ появятся после загрузки игровых данных.');
 invalid=[0,3];render();
 assert.equal(nodes.originVitals.attributes['aria-label'],
  'Некоторые сохранённые значения характеристик некорректны. Расчёт приостановлен.',
  'An invalid saved allocation is distinct from data still loading');
 assert.doesNotMatch(code,/['"]≈['"]|≈\+/);
 const calculator=read('pandora-os-character-calculator.js');
 assert.match(calculator,/verified:false/,'server-game parity is not established');
});

class El{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.listeners={};
 this.className='';this.textContent='';this.dataset={};
 this.classList={add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ')},
  contains:name=>this.className.split(/\s+/).includes(name)};}
 append(...a){this.children.push(...a)}
 replaceChildren(...a){this.children=a}
 get childElementCount(){return this.children.filter(x=>x instanceof El).length}
 setAttribute(key,value){
  this.attributes[key]=String(value);
  if(key==='id')this.id=String(value);
  if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=String(value);
 }
 hasAttribute(key){return Object.hasOwn(this.attributes,key)}
 contains(node){return walk(this).includes(node)}
 querySelector(selector){return walk(this).slice(1).find(node=>selector.split(',').some(part=>{
  if(part.startsWith('.'))return node.classList.contains(part.slice(1));
  if(part.startsWith('#'))return node.id===part.slice(1);
  const attr=part.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
  return attr&&node.hasAttribute(attr[1])&&(attr[2]===undefined||node.attributes[attr[1]]===attr[2]);
 }))||null;}
 focus(){if(this.ownerDocument)this.ownerDocument.activeElement=this}
}
const h=(tag,attrs={},children=[])=>{
 const e=new El(tag);
 for(const [k,v]of Object.entries(attrs)){
  if(k==='class')e.className=v;
  else if(k==='text')e.textContent=v;
  else if(k.startsWith('on'))e.listeners[k.slice(2)]=v;
  else if(v!==null&&v!==undefined)e.setAttribute(k,v);
 }
 e.append(...children);return e;
};
const walk=e=>[e,...e.children.flatMap(x=>x instanceof El?walk(x):[])];
function chosenProfession({job='JUGGERNAUT',preview=null,locale='ru'}={}){
 const fallback=app.match(/const CLASS_PARENT_FALLBACK=\{[^\n]+\};/)?.[0];
 const start=app.indexOf('function selectJob(index){'),end=app.indexOf('let workbenchReturnFocus',start);
 assert.ok(fallback&&start>0&&end>start);
 const jobKeys=Function('return '+app.match(/const jobKeys=(\[[^\n]+\]);/)[1])();
 const jobs=jobKeys.map(k=>classes[k].name||k);
 const state={job:job===null?null:jobKeys.indexOf(job),race:1,level:50,
  stats:{Сила:19},points:{archery:15},masteryAuto:true,
  equipment:{5:{id:13041}},souls:{5:[{id:103001},{id:103002}]},
  refinements:{'5:13041':4},gems:{physical:{type:'ice',level:2}}};
 const grid=new El('div'),document={activeElement:null,createTextNode:value=>String(value)};
 let saves=0,persists=0;
 const registry=name=>{
  const match=app.match(new RegExp('const '+name+'=Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);'));
  assert.ok(match,'Real profession source registry: '+name);
  return Function('return '+match[1])();
 };
 const bind=(node,_section,_key,ru,en,attr='text',suffix='',prefix='')=>{
  const value=prefix+(locale==='en'?en:ru)+suffix;
  if(attr==='text')node.textContent=value;
  else node.setAttribute(attr,value);
  return node;
 };
 const runtime=Function('h','$','jobKeys','jobs','catalog','state','editableValue',
  'saveView','persist','lang','originCopyLabel','originClassTreeCopyRows',
  'originClassTreeAriaRows','originClassDescriptionRows','bindOwnerInterfaceText','document',
  'adminEditing','adminToken','ownerCaptionActionGuard','initialPreview',
  fallback+'\nlet jobPathKey=initialPreview,selectedSkillGroup=null,inlineBranchId=null,pathGroupTouched=false,selectedSkill=null;\n'+
  'function render(){renderJobs()}\n'+app.slice(start,end)+
  '\nreturn {renderJobs,selectJob,state,get:()=>jobPathKey};')(
  (...args)=>{const node=h(...args);node.ownerDocument=document;return node},
  ()=>grid,jobKeys,jobs,{classes},state,(_,v)=>v,()=>saves++,()=>persists++,locale,
  (node,key,ru,en)=>{node.textContent=locale==='en'?en:ru;node.setAttribute('data-origin-copy-key',key);return node},
  registry('originClassTreeCopyRows'),registry('originClassTreeAriaRows'),
  registry('originClassDescriptionRows'),bind,document,false,'',()=>{},preview);
 const buttons=()=>walk(grid).filter(x=>x.tag==='button');
 const matching=(key,kind='preview')=>buttons().find(x=>x.attributes['data-class-'+kind]===key);
 const apply=()=>grid.querySelector('#originClassApply');
 return{runtime,matching,buttons,apply,grid,jobs,jobKeys,document,
  get saves(){return saves},get persists(){return persists}};
}
test('whole branch separates the actual specialization, its ancestry and the current preview',()=>{
 const f=chosenProfession();f.runtime.renderJobs();
 assert.equal(f.buttons().filter(x=>x.hasAttribute('data-class-root')).length,4);
 assert.equal(f.buttons().filter(x=>x.hasAttribute('data-class-preview')).length,7);
 assert.equal(f.matching('WARRIOR','root').classList.contains('on-route'),true);
 assert.equal(f.matching('GLADIATOR').classList.contains('on-route'),true);
 assert.equal(f.matching('GLADIATOR').classList.contains('is-current'),false);
 assert.equal(f.matching('JUGGERNAUT').classList.contains('is-current'),true);
 assert.equal(f.matching('JUGGERNAUT').classList.contains('is-preview'),true);
 assert.equal(f.apply().attributes['aria-pressed'],'true');
 assert.match(f.matching('JUGGERNAUT').attributes['aria-label'],/просмотреть выбранную профессию/);
 f.matching('PALADIN').listeners.click();
 assert.equal(f.matching('JUGGERNAUT').classList.contains('is-current'),true);
 assert.equal(f.matching('JUGGERNAUT').classList.contains('is-preview'),false);
 assert.equal(f.matching('PALADIN').classList.contains('is-preview'),true);
 assert.equal(f.matching('PALADIN').classList.contains('is-current'),false);
 assert.equal(f.apply().attributes['aria-pressed'],'false');
 assert.equal(f.jobKeys[f.runtime.state.job],'JUGGERNAUT');
 assert.equal(f.document.activeElement,f.matching('PALADIN'),'Preview preserves keyboard focus');
});
test('all 28 professions preview without mutations and apply through the original selection action',()=>{
 const f=chosenProfession();f.runtime.renderJobs();
 const seen=new Set(),depths=new Set();
 for(const root of Object.values(classes).filter(row=>row.parent===null)){
  const beforeRoot=structuredClone(f.runtime.state),persistCount=f.persists;
  f.matching(root.id,'root').listeners.click();
  assert.deepEqual(f.runtime.state,beforeRoot,'Root navigation is view state only');
  assert.equal(f.persists,persistCount);
  const keys=f.buttons().filter(x=>x.hasAttribute('data-class-preview')).map(x=>x.dataset.classPreview);
  assert.equal(keys.length,7);
  for(const key of keys){
   const before=structuredClone(f.runtime.state),writes=f.persists;
   f.matching(key).listeners.click();seen.add(key);
   assert.deepEqual(f.runtime.state,before,'Preview must not change any hero field: '+key);
   assert.equal(f.persists,writes);
   const description=f.grid.querySelector('.origin-class-description').textContent;
   assert.ok(description.length>12,key+' has a useful authorial role');
   assert.doesNotMatch(description,/\d|Пределы мастерства|Mastery limits/);
   let depth=1;for(let parent=classes[key].parent;parent;parent=classes[parent].parent)depth++;
   depths.add(depth);
   f.apply().listeners.click();
   assert.equal(f.runtime.state.job,f.jobKeys.indexOf(key));
   assert.deepEqual(f.runtime.state,{...before,job:f.jobKeys.indexOf(key)},'Only the profession changes');
   assert.equal(f.persists,writes+1,'Explicit Apply uses original persistence');
   assert.equal(f.matching(key).classList.contains('is-current'),true);
   assert.equal(f.apply().attributes['aria-pressed'],'true');
  }
 }
 assert.equal(seen.size,28);assert.deepEqual([...depths].sort(),[1,2,3]);
});
test('blank hero and stale navigation recover without choosing a profession',()=>{
 const f=chosenProfession({job:null,preview:'REMOVED_CLASS',locale:'en'});f.runtime.renderJobs();
 assert.equal(f.runtime.state.job,null);assert.equal(f.persists,0);
 assert.equal(f.buttons().filter(x=>x.classList.contains('is-current')).length,0);
 assert.equal(f.matching('WARRIOR','root').classList.contains('is-open'),true);
 assert.doesNotMatch(f.grid.querySelector('.origin-class-description').textContent,/[А-Яа-яЁё]/);
 f.matching('MAGE','root').listeners.click();f.matching('CALAMITY').listeners.click();
 assert.equal(f.runtime.state.job,null);assert.equal(f.persists,0);
 const restored=chosenProfession({job:'PREDATOR',preview:f.runtime.get()});
 restored.runtime.renderJobs();
 assert.equal(restored.matching('CALAMITY').classList.contains('is-preview'),true);
 assert.equal(restored.apply().attributes['aria-pressed'],'false');
 assert.equal(restored.jobKeys[restored.runtime.state.job],'PREDATOR');
});
test('an active authorial description draft survives a deferred profession render',()=>{
 const f=chosenProfession();f.runtime.renderJobs();
 const description=f.grid.querySelector('.origin-class-description'),draft=h('input',{'data-owner-text-field':'','value':'Unsaved role draft'});
 description.append(draft);f.document.activeElement=draft;
 const content=f.grid.children[0];f.runtime.renderJobs();
 assert.equal(f.runtime.renderJobs.pending,true);
 assert.equal(f.grid.children[0],content);assert.equal(f.document.activeElement,draft);
 assert.equal(draft.attributes.value,'Unsaved role draft');assert.equal(f.persists,0);
 description.replaceChildren();f.runtime.renderJobs();
 assert.equal(f.runtime.renderJobs.pending,false);assert.notEqual(f.grid.children[0],content);
});
// The former JS minimum-height synchronizer was removed in 0.1132.
// Its replacement is verified by runCompactHomeLayoutAudit in browser-layout.mjs:
// actual populated RU/EN panel bounds, hit targets and document overflow.
