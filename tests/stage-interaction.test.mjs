import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const load=p=>readFileSync(new URL(p,root),'utf8');
const host={};
Function('window',load('pandora-studio-equipment-plan.js'))(host);
Function('window',load('pandora-studio-enchantment.js'))(host);
globalThis.PandoraEquipmentPlan=host.PandoraEquipmentPlan;
Function('window',load('pandora-studio-item-presentation.js'))(host);
globalThis.PandoraItemPresentation=host.PandoraItemPresentation;
globalThis.PandoraEnchantModel=host.PandoraEnchantModel;

class FakeElement{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.events={};this.className='';
 this.dataset={};this.classList={toggle:()=>{},add:()=>{}};this.style={};this.textContent='';}
 append(...values){this.children.push(...values);return this}
 setAttribute(k,v){this.attributes[k]=String(v)}
 addEventListener(event,fn){this.events[event]=fn}
 replaceWith(){}
 replaceChildren(...values){this.children=values}
}
const document={createElement:t=>new FakeElement(t),
  createElementNS:(_ns,t)=>new FakeElement(t),
  createTextNode:t=>({tag:'#text',textContent:t,attributes:{}}),body:new FakeElement('body')};
const stage={};
Function('window','document',load('pandora-studio-equipment-ui.js'))(stage,document);
stage.PandoraEquipmentPlan=host.PandoraEquipmentPlan;
const walk=node=>[node,...(node.children||[]).flatMap(walk)];
// A decorative aria-hidden icon is not part of the button's accessible
// caption; fake DOM nodes must reflect that instead of requiring bare text.
const accessibleText=node=>{
 if(node?.attributes?.['aria-hidden']==='true')return'';
 return String(node?.textContent||'')+
  (node?.children||[]).map(accessibleText).join('');
};
const byText=(node,text)=>walk(node).find(x=>
 x.tag==='button'&&accessibleText(x)===text);

function makeApi(slot,mode='details'){
 const calls={grade:[],mode:[],socket:[],soul:[],gem:[]};
 const rec={id:21,slot,kind:'1H_SWORD',name:'Тестовый предмет',W:48,level:40,soulslot:1};
 const api={record:rec,item:{id:21},slot,slotIndex:0,selectedSocket:0,
  mode,refinement:7,souls:[null],gems:{type:'physical',element:'fire'},
  icons:()=>null,gameTables:{weaponPlus:{7:{ratio:15,flat:19}}},
  catalog:{souls:{}},close:()=>{},
  changeMode:x=>calls.mode.push(x),updateGrade:x=>calls.grade.push(x),
  openSocket:x=>calls.socket.push(x),assignSoul:x=>calls.soul.push(x),
  assignGem:x=>calls.gem.push(x)};
 return {api,calls,box:new FakeElement('root')};
}

test('equipped weapon shows working refinement, gem type and Soul socket handlers',()=>{
 const state=makeApi('weapon');
 assert.doesNotThrow(()=>stage.PandoraStageItemUI.render(state.box,state.api));
 assert.ok(byText(state.box,'+8'));
 byText(state.box,'+8').events.click();
 assert.deepEqual(state.calls.grade,[8]);
 assert.ok(byText(state.box,'Физический'));
 byText(state.box,'Магический').events.click();
 assert.deepEqual(state.calls.gem,[{type:'magical',element:'fire'}]);
 assert.ok(walk(state.box).some(x=>x.textContent==='Заточка: +0…+10'));
 byText(state.box,'Управление душами').events.click();
 assert.deepEqual(state.calls.mode,['souls']);
});

test('gemstone editor chooses magic and rainbow rather than an inventory rune ID',()=>{
 const state=makeApi('weapon','details');
 stage.PandoraStageItemUI.render(state.box,state.api);
 byText(state.box,'🌈 Радуга').events.click();
 assert.deepEqual(state.calls.gem,[{type:'physical',element:'rainbow'}]);
});

test('jewelry and cloak have no refinement or gemstone editor',()=>{
 for(const slot of ['ring','neck','ear','cloak']){
  const state=makeApi(slot);
  stage.PandoraStageItemUI.render(state.box,state.api);
  assert.equal(byText(state.box,'+8'),undefined,slot);
  assert.equal(byText(state.box,'Самоцветы'),undefined,slot);
  assert.equal(byText(state.box,'Управление душами'),undefined,slot);
  const gems=makeApi(slot,'gems');
  stage.PandoraStageItemUI.render(gems.box,gems.api);
  assert.deepEqual(gems.calls.mode,['details'],slot);
 }
});

test('belt always has a Soul tab; zero capacity explains why it cannot be used',()=>{
 const sample=makeApi('belt');
 sample.api.record.slot='belt';stage.PandoraStageItemUI.render(sample.box,sample.api);
 assert.ok(byText(sample.box,'Управление душами'));
 const empty=makeApi('belt');empty.api.record.soulslot=0;
 stage.PandoraStageItemUI.render(empty.box,empty.api);
 assert.ok(byText(empty.box,'Управление душами'));
 const inactive=makeApi('belt','souls');inactive.api.record.soulslot=0;
 stage.PandoraStageItemUI.render(inactive.box,inactive.api);
 const note=walk(inactive.box).find(x=>x.attributes['data-soul-unavailable']==='zero');
 assert.match(note?.textContent||'',/этого пояса недоступно: 0 слотов/);
 assert.equal(walk(inactive.box).filter(x=>x.attributes['data-socket-index']).length,0);
});
test('Properties offer only the legal capacity range, with Soul identities confined to management',()=>{
 for(const minimum of [0,1,2,3]){
  const props=makeApi('weapon','details');
  props.api.updateSocketCapacity=()=>{};
  props.api.record.soulslot=minimum;
  stage.PandoraStageItemUI.render(props.box,props.api);
  const controls=walk(props.box).filter(x=>'data-socket-capacity' in x.attributes);
  assert.deepEqual(controls.map(x=>x.disabled),[0,1,2,3].map(n=>n<minimum));
  assert.equal(walk(props.box).some(x=>'data-open-socket' in x.attributes||'data-socket-index' in x.attributes),false);
 }
 const props=makeApi('weapon','details');
 props.api.capacity=3;props.api.souls=[null,null,{id:5,name:'Hidden Soul'}];
 props.api.updateSocketCapacity=()=>{};
 stage.PandoraStageItemUI.render(props.box,props.api);
 assert.doesNotMatch(accessibleText(props.box),/Hidden Soul/);
 assert.equal(walk(props.box).find(x=>x.attributes['data-socket-capacity']==='2').disabled,true);
 const souls=makeApi('weapon','souls');stage.PandoraStageItemUI.render(souls.box,souls.api);
 assert.ok(walk(souls.box).find(x=>x.attributes['aria-label']?.startsWith('Слот души 1')));
});
test('Costume overlays do not acquire Soul controls from a matching armor slot',()=>{
 for(const decoration of [{isCostumeOverlay:true},{kind:'DECO_HEAD'}]){
  const props=makeApi('head','details');
  Object.assign(props.api.record,decoration);
  props.api.updateSocketCapacity=()=>{};
  stage.PandoraStageItemUI.render(props.box,props.api);
  assert.equal(walk(props.box).some(x=>'data-socket-capacity' in x.attributes||x.attributes['data-stage-tab']==='souls'),false);
  assert.equal(host.PandoraEquipmentPlan.canSocket('head',props.api.record,3),false);
 }
});

test('Soul search state survives socket choice and selection, with no duplicate modal',()=>{
 const state=makeApi('belt','souls');state.api.soulQuery='свет';let next='';
 state.api.onSoulQuery=value=>next=value;
 stage.PandoraStageItemUI.render(state.box,state.api);
 const search=walk(state.box).find(e=>e.tag==='input'&&e.attributes['data-soul-query']==='1');
 assert.ok(search);
 assert.equal(search.attributes.value,'свет');
 search.value='огонь';search.events.input();
 assert.equal(next,'огонь');
 assert.equal(byText(state.box,'Управление душами')?.className,'chosen');
});
test('grade, element and soul socket controls have stable focus restoration identifiers',()=>{
 const state=makeApi('weapon');stage.PandoraStageItemUI.render(state.box,state.api);
 assert.ok(walk(state.box).some(e=>e.attributes['data-grade']==='7'));
 assert.ok(walk(state.box).some(e=>e.attributes['data-enchant-key']==='element'));
 const souls=makeApi('weapon','souls');stage.PandoraStageItemUI.render(souls.box,souls.api);
 assert.ok(walk(souls.box).some(e=>e.attributes['data-socket-index']==='0'));
});

test('Properties has no duplicate Soul shortcut, reset-gem button, or explanatory filler',()=>{
 const state=makeApi('weapon','details');
 stage.PandoraStageItemUI.render(state.box,state.api);
 assert.equal(byText(state.box,'Сбросить тип и стихию'),undefined);
 assert.equal(walk(state.box).filter(x=>x.tag==='button'&&String(x.textContent).startsWith('✦ Души:')).length,0);
 assert.ok(byText(state.box,'Управление душами'),'dedicated Soul tab is still available');
 const all=walk(state.box).map(x=>x.textContent||'').join(' ');
 assert.ok(!all.includes('Выбирай здесь — применяется сразу'));
 assert.ok(!all.includes('Таблица OS:'));
});

test('equipped item hover includes base and refinement defense plus socketed Soul effects',()=>{
 stage.PandoraItemPresentation=host.PandoraItemPresentation;
 const rec={id:1201,name:'Золотистые астрийские башмаки',kind:'BOOTS',
  slot:'feet',level:20,AC:11,soulslot:1,desc:'ИНТ +1'};
 const soul={id:110,name:'Душа защиты',desc:'Сопротивление слабости +3%'};
 const tip=stage.PandoraStageItemUI.summary(rec,()=>null,'item',
  {slot:'feet',refinement:3,capacity:1,souls:[soul]});
 const all=walk(tip).map(e=>String(e.textContent||'')).join(' ');
 assert.match(all,/11\+3/);
 assert.match(all,/Душа защиты/);
 assert.match(all,/Сопротивление слабости \+3%/);
 assert.match(all,/1\/1/);
 const grade4=stage.PandoraStageItemUI.summary({...rec,AC:13},()=>null,'item',
  {refinement:6,souls:[]});
 assert.match(walk(grade4).map(e=>e.textContent).join(' '),/13\+7/);
 const picker=stage.PandoraStageItemUI.summary(rec,()=>null);
 assert.doesNotMatch(walk(picker).map(e=>e.textContent).join(' '),/11\+3/);
});

test('armor tooltip displays the real bonus separately from the item refinement grade',()=>{
 const rec={id:12616,name:'Зеленое астирское платье',slot:'body',
  kind:'TORSO',AC:31,desc:'ПРВ +2',soulslot:3};
 const armour=stage.PandoraStageItemUI.summary(rec,()=>null,'item',
  {slot:'body',refinement:4,gem:{type:'magical',element:'fire'},souls:[]});
 const txt=walk(armour).map(e=>e.textContent||'').join(' ');
 assert.match(txt,/Зеленое астирское платье \+4/);
 assert.match(txt,/31\+4/);
 assert.match(txt,/Стихия улучшения/);
 assert.doesNotMatch(txt,/Тип самоцвета/);
 const weapon=stage.PandoraStageItemUI.summary({
  id:2652,name:'Огненный жезл искр',slot:'weapon',W:36,kind:'WAND'},()=>null,'item',
  {slot:'weapon',refinement:2,gem:{type:'magical',element:'fire'},souls:[]});
 const weaponText=walk(weapon).map(e=>e.textContent||'').join(' ');
 assert.match(weaponText,/Огненный жезл искр \+2/);
 assert.match(weaponText,/Тип самоцвета/);
 assert.match(weaponText,/Магический/);
});

test('physical gemstone attack tooltip uses OS weaponPlus, not the visible grade itself',()=>{
 const base={id:100,name:'Клинок',slot:'weapon',kind:'1H_SWORD',W:53};
 const tables={weaponPlus:{1:{ratio:2,flat:2},4:{ratio:8,flat:8}}};
 const result=(grade,gem,t)=>walk(stage.PandoraStageItemUI.summary(base,()=>null,'item',
  {slot:'weapon',refinement:grade,gem,tables:t})).map(e=>String(e.textContent||'')).join(' ');
 const physical=result(4,{type:'physical',element:'ice'},tables);
 assert.match(physical,/Клинок \+4/);
 assert.match(physical,/53\+12/);
 assert.match(physical,/Стихия улучшения/);
 assert.doesNotMatch(physical,/Лед\. Клинок|Клинок льда/);
 assert.match(result(1,{type:'physical',element:'fire'},tables),/53\+3/);
 assert.doesNotMatch(result(4,{type:'magical',element:'ice'},tables),/53\+12/);
 assert.doesNotMatch(result(4,{type:'physical',element:'ice'},null),/53\+12/);
 assert.doesNotMatch(result(0,{type:'physical',element:'ice'},tables),/53\+/);
});

test('individual socket selector refuses to discard an occupied Soul slot',()=>{
 const state=makeApi('legs','details');
 state.api.record.slot='legs';
 state.api.record.soulslot=1;
 state.api.capacity=2;
 state.api.souls=[null,{id:999}];
 const selected=[];
 state.api.updateSocketCapacity=n=>selected.push(n);
 stage.PandoraStageItemUI.render(state.box,state.api);
 assert.equal(byText(state.box,'0')?.disabled,true);
 assert.equal(byText(state.box,'1')?.disabled,true);
 assert.equal(byText(state.box,'2')?.disabled,false);
 assert.equal(byText(state.box,'2')?.className,'chosen');
 byText(state.box,'3')?.events.click();
 assert.deepEqual(selected,[3]);
});
test('an individually upgraded zero-slot belt gains the Souls tab without editing catalog',()=>{
 const base=makeApi('belt','details');
 base.api.record.slot='belt';base.api.record.soulslot=0;
 base.api.capacity=0;base.api.updateSocketCapacity=()=>{};
 stage.PandoraStageItemUI.render(base.box,base.api);
 assert.ok(byText(base.box,'Управление душами'),'zero-slot belt still has the Soul tab');
 assert.equal(byText(base.box,'0')?.className,'chosen');
 const selected=makeApi('belt','details');
 selected.api.record.slot='belt';selected.api.record.soulslot=0;
 selected.api.capacity=1;selected.api.updateSocketCapacity=()=>{};
 stage.PandoraStageItemUI.render(selected.box,selected.api);
 assert.ok(byText(selected.box,'Управление душами'));
 assert.equal(byText(selected.box,'1')?.className,'chosen');
});
