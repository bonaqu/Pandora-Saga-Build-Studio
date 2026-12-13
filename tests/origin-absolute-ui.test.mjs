import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const lib={};
Function('window',read('pandora-studio-attribute-progression.js'))(lib);
Function('window',read('pandora-os-character-calculator.js'))(lib);
const model=lib.PandoraAttributeProgression;
const tables=JSON.parse(read('data/os/tables.json'));
const names=['Выносливость','Сила','Ловкость','Сноровка','Дух','Интеллект'];
const labels=['vit','str','agi','dex','spi','int'].map((code,i)=>({code,name:names[i],short:code}));
const app=read('pandora-studio-app.js');
const code=app.slice(app.indexOf('function renderOriginStats(calculated=undefined){'),app.indexOf('\nfunction renderOriginPassives(){'));
const patches=app.slice(app.indexOf('function ownerDockPatchText('),app.indexOf('// Refresh the public update notice'));
assert.ok(code.startsWith('function renderOriginStats(calculated=undefined){'),'origin renderer must exist');
class Element{
 constructor(tag){
  this.tag=tag;this.children=[];this.listeners={};this.value='';this.textContent='';
  this.disabled=false;this.isConnected=true;this.attributes={};this.dataset={};this.classList={toggle(){},contains(){return false},add(){},remove(){}};
 }
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=[...items]}
 addEventListener(type,fn){this.listeners[type]=fn}
 setAttribute(key,value){this.attributes[key]=String(value)}
 getAttribute(key){return this.attributes[key]??null}
}
const walk=node=>[node,...node.children.flatMap(child=>child instanceof Element?walk(child):[])];
const byClass=(node,name)=>walk(node).find(child=>(child.class||'').split(' ').includes(name));
const rowParts=row=>({input:byClass(row,'origin-stat-input'),
 minus:byClass(row,'stat-step-decrement'),plus:byClass(row,'stat-step-increment'),
 result:byClass(row,'origin-stat-result').children[0],
 caption:byClass(row,'origin-stat-result').children[1],
 cost:byClass(row,'origin-stat-cost-value')});
function fixture(level=55){
 const roots={originStats:new Element('root'),originStatSummary:new Element('summary'),
  detailPanel:new Element('div'),detailContent:new Element('div')};
 const get=id=>roots[id];
 const h=(tag,attrs={},children=[])=>{
  const node=new Element(tag);
  for(const [k,v] of Object.entries(attrs)){
   if(k==='text')node.textContent=v;
   else node[k]=v;
  }
  node.append(...children);return node;
 };
 const state={stats:Object.fromEntries(names.map(k=>[k,0]))};
 const snapshot=()=>model.snapshot({tables,race:'RAPIN',klass:'SCOUT',level,
  added:names.map(k=>state.stats[k])});
 let persisted=0,dexBonus=11;
 const change=(i,value)=>{
  if(!model.allowed(snapshot(),i,value))return false;
  state.stats[names[i]]=value;persisted++;return true;
 };
 const estimate=()=>{
  const s=snapshot();
  return {stats:Object.fromEntries(labels.map((label,i)=>[
   label.code,s.values[i]+(label.code==='dex'?dexBonus:0)]))};
 };
 const holdSource=app.slice(app.indexOf('function bindHoldStep('),app.indexOf('function setAttributePoints('));
 const bindHoldStep=Function('lang',holdSource+'\nreturn bindHoldStep;')('ru');
 const invalidSource=app.slice(app.indexOf('function invalidAttributeAllocations('),
  app.indexOf('function openAttributeAllocationRecovery('));
 const invalid=Function('state','STATS','window',invalidSource+'\nreturn invalidAttributeAllocations;')(
  state,names,lib);
 const document={activeElement:null};
 const view=Function('$','h','STATS','ORIGIN_STAT_LABELS','state',
  'attributeSnapshot','previewBaseStats','setAttributePoints','window','renderDetails','activeTab',
  'bindHoldStep','lang','invalidAttributeAllocations','openAttributeAllocationRecovery','document',
  patches+code+'\nreturn {render:renderOriginStats,setLanguage:value=>{lang=value}};')(get,h,names,labels,state,snapshot,estimate,change,
  lib,()=>{},'character',bindHoldStep,'ru',invalid,()=>{},document);
 const {render}=view;
 render();
 return{rows:roots.originStats.children[0].children.filter(row=>row.class==='origin-stat-row'),state,snapshot,roots,...view,document,
  setDexBonus:value=>{dexBonus=value},
  get persisted(){return persisted}};
}
test('all origin fields show Rapin Scout base rather than zero invested points',()=>{
 const f=fixture();
 assert.deepEqual(f.rows.map(row=>rowParts(row).input.value),['3','3','7','7','8','6']);
 assert.deepEqual(f.rows.map(row=>rowParts(row).input.min),['3','3','7','7','8','6']);
 assert.ok(f.rows.every(row=>rowParts(row).input.max==='99'));
 assert.deepEqual(f.rows.map(row=>Number(rowParts(row).cost.textContent)),
  f.rows.map((_row,i)=>model.nextCost(f.snapshot(),i)),
  'Visible per-step costs come from the same existing progression as allowed allocations');
});
test('typing below racial base keeps the base; typing 100 caps at 99 without clamping gear bonus',()=>{
 const f=fixture(),vit=rowParts(f.rows[0]),dex=rowParts(f.rows[3]);
 vit.input.value='1';vit.input.listeners.change();assert.equal(vit.input.value,'3');
 dex.input.value='100';dex.input.listeners.change();
 assert.equal(dex.input.value,'99');
 assert.equal(f.state.stats['Сноровка'],92,'saved state remains invested-only');
 assert.equal(dex.result.textContent,'110','effective DEX = 99 + 11');
 // Numeric effective delta and user-authored RU/EN suffix are two
 // different nodes; editing the suffix must never touch derived values.
 const [delta,space,bonus,total]=dex.caption.children;
 assert.equal(delta.textContent,'+11');
 assert.equal(delta.hidden,false);
 assert.equal(space.hidden,false);
 assert.equal(bonus.textContent,'бонус');
 assert.equal(bonus.hidden,false);
 assert.equal(total.textContent,'Итог');
 assert.equal(total.hidden,true);
 dex.minus.listeners.click();assert.equal(dex.input.value,'98');
 dex.plus.listeners.click();assert.equal(dex.input.value,'99');
});
test('level 1 budget prevents spending even if a large absolute value is entered',()=>{
 const f=fixture(1),dex=rowParts(f.rows[3]);
 dex.input.value='100';dex.input.listeners.change();
 assert.equal(dex.input.value,'7');
 assert.equal(f.state.stats['Сноровка'],0);
});
test('Soul and enhancement changes rerender visible base/effective stats',()=>{
 const source=read('pandora-studio-app.js');
 assert.match(source,/updateGrade:n=>[\s\S]*?renderOriginStats\(\);renderOriginVitals\(\)/);
 assert.match(source,/assignSoul:entry=>[\s\S]*?renderOriginStats\(\);renderOriginVitals\(\)/);
});
test('external Path refresh keeps Origin controls and authored summary drafts while updating effective values',()=>{
 const f=fixture(),summary=f.roots.originStatSummary;
 const list=f.roots.originStats.children[0],caption=summary.children[0],number=summary.children[1];
 const draft=new Element('input');draft.value='unsaved caption';caption.append(draft);
 const {input:vit,result}=rowParts(f.rows[0]);
 f.state.stats['Выносливость']=10;
 assert.equal(f.render.refresh(),true);
 assert.equal(f.roots.originStats.children[0],list);assert.equal(vit.value,'13');
 assert.equal(result.textContent,'13');assert.equal(summary.children[0],caption);
 assert.equal(caption.children.at(-1),draft);assert.equal(draft.value,'unsaved caption');
 assert.equal(summary.children[1],number);assert.ok(number.textContent.includes(' / '));
 const {input:dexField,result:dexResult}=rowParts(f.rows[3]);
 assert.equal(dexResult.textContent,'18');f.setDexBonus(12);
 assert.equal(f.render.refresh(),true);
 assert.equal(dexResult.textContent,'19');assert.equal(dexField.value,'7',
  'Changing a derived bonus must update the result without investing attribute points');
 vit.value='20.5';f.document.activeElement=vit;
 assert.equal(f.render.refresh(),true);assert.equal(vit.value,'20.5','External refresh preserves the active numeric draft');
 vit.listeners.change();assert.equal(vit.value,'20','The explicit own commit still normalizes the draft');
});
test('mounted Origin refresh fails closed when the root/list identity or hero identity changes',()=>{
 const f=fixture(),initial=f.roots.originStats;
 f.roots.originStats=new Element('replacement');assert.equal(f.render.refresh(),false);
 f.roots.originStats=initial;
 initial.replaceChildren(new Element('another list'));assert.equal(f.render.refresh(),false);
 f.render();f.state.race=3;assert.equal(f.render.refresh(),false);
 f.render();f.state.job=7;assert.equal(f.render.refresh(),false);
 f.render();f.state.level=56;assert.equal(f.render.refresh(),false);
 f.render();f.setLanguage('en');assert.equal(f.render.refresh(),false);
 f.render();f.state.stats['Выносливость']='broken';assert.equal(f.render.refresh(),false,
  'An invalid allocation requires the existing repair structure');
});
