import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const ui=read('pandora-studio-equipment-ui.js');
const css=read('pandora-studio-equipment-tooltip.css');

test('worn gear context actions reuse picker and one shared unequip lifecycle',()=>{
 assert.match(app,/function openStageGearMenu\(index,sourceSlot,event,anchor\)/);
 for(const action of ['properties','souls','replace','remove'])
  assert.match(app,new RegExp("'"+action+"'"));
 assert.match(app,/oncontextmenu:event=>\{\s*event\.preventDefault\(\)/);
 assert.match(ui,/choose:Object\.freeze\(\['Выбрать вещь','Choose item'\]\)/);
 assert.match(ui,/replace:Object\.freeze\(\['Выбрать другую вещь','Choose another item'\]\)/);
 assert.match(app,/PandoraStageItemUI\.actionLabels\[id\]/);
 assert.match(app,/PandoraStageItemUI\.actionIcon\(id\)/);
 assert.match(app,/const actions=hasItem\?/);
 assert.match(app,/const actions=hasItem\?\['replace','properties','souls','remove'\]:\['choose'\]/);
 assert.match(app,/openStageGearMenu\(i,sourceSlot,event,button\)/);
 assert.match(app,/function unequipStageEquipmentSlot\(index\)/);
 assert.match(app,/clearChangedEquipmentSouls\(state,previousEquipment\)/);
 assert.match(app,/unequipStageEquipmentSlot\(sourceSlot\)/);
 assert.match(app,/else unequipStageEquipmentSlot\(selectedSlot\)/);
 assert.match(app,/id==='replace'\|\|id==='choose'\?index:sourceSlot/);
 assert.match(app,/canOpenSoulTab=Boolean\(record&&window\.PandoraEquipmentPlan\.supportsSoulSlot/);
 assert.match(app,/const disabled=id==='souls'&&!canOpenSoulTab/);
});
test('context menu is accessible, localized, and dismissible without touching empty slots',()=>{
 assert.match(app,/role:'menu'/);
 assert.match(app,/role:'menuitem'/);
 assert.match(app,/'aria-keyshortcuts':'Shift\+F10'/);
 assert.match(app,/event\.key==='ContextMenu'/);
 assert.match(app,/event\.key==='Escape'/);
 assert.match(app,/closeStageGearMenu\(true\)/);
 assert.match(app,/document\.addEventListener\('pointerdown'/);
 assert.match(app,/stageGearMenuPosition=\{left:box\.left,top:box\.top,right:box\.right,bottom:box\.bottom\}/);
 assert.match(app,/Math\.abs\(current\[key\]-initial\[key\]\)>1/);
 assert.doesNotMatch(app,/document\.addEventListener\('scroll',\(\)=>closeStageGearMenu\(\),true\)/);
 for(const id of ['properties','souls','replace','remove'])
  assert.match(app,new RegExp("equipmentCopy\\('context\\.'\\+id"));
 assert.match(app,/equipmentCopyLabel\(label,'context\.'\+id,ru,en\)/);
 assert.match(css,/\.stage-gear-context-menu\{/);
 assert.match(css,/position:fixed;z-index:550/);
 assert.match(css,/\.stage-gear-context-action:focus-visible/);
});
test('single-scenario browser debugging remains manual and does not replace PR suite',()=>{
 const script=read('tests/browser-smoke.mjs');
 const workflow=read('.github/workflows/browser-smoke.yml');
 assert.match(script,/'equipment-quick-menu',runEquipmentQuickMenuSmoke/);
 assert.match(script,/if\(only\)\{/);
 assert.match(script,/runIndependentSmokes\(found,browser,base,\{concurrency:1\}\)/);
 assert.match(workflow,/if \[\[ "\$GITHUB_EVENT_NAME" == 'workflow_dispatch'/);
 assert.match(workflow,/node tests\/browser-smoke\.mjs "--only=\$BROWSER_SCENARIO"/);
 assert.match(workflow,/elif \[\[ "\$\{\{ steps\.suite\.outputs\.mode \}\}" == 'quick'/);
 assert.match(workflow,/node tests\/browser-smoke\.mjs\s*$/m);
});

test('English gear context smoke waits for a rendered belt, not only document.lang',()=>{
 const browser=read('tests/browser-equipment-quick-menu.mjs');
 assert.match(browser,/getAttribute\('aria-label'\)\?\.startsWith\('Belt · '\)/);
 assert.match(browser,/document\.documentElement\.lang==='en'/);
 assert.match(browser,/await right\(belt\);/);
});


function realGearKeyboardFixture(source,{hidden=false,inert=false,disableTab=false,shared=false}={}){
 const start=source.indexOf('function openStageEquipmentSlot('),
  end=source.indexOf('function unequipStageEquipmentSlot(',start);
 assert.ok(start>=0&&end>start);
 const hs=source.indexOf('function focusStagePickerControl(');
 const he=hs>=0?source.indexOf('function closeStagePicker(',hs):-1;
 const document={activeElement:null},calls=[];
 const make=name=>({isConnected:true,disabled:false,
  focus(){document.activeElement=this;calls.push(name)},
  scrollIntoView(options){assert.equal(options.block,'nearest');calls.push('reveal:'+name)}});
 const search=make('search'),details=make('details'),souls=make('souls'),close=make('close');
 const root={hidden,closest:()=>inert?{}:null,
  querySelector(selector){
   if(selector.includes('input[type="search"]'))return search;
   if(selector.includes('data-stage-tab="details"'))return disableTab?null:details;
   if(selector.includes('data-stage-tab="souls"'))return disableTab?null:souls;
   if(selector.includes('last-child'))return close;
   return null;
  }};
 const code=`
 let stageAttributesPage=null,selectedSlot=0,selectedSocket=0,gearMode='equipment',
 stageSlotQuery='',stageSoulQuery='',stageSoulShown=80,stageSoulScrollTop=0,
 stageSlotShown=48,stageSlotView='choose',stageSlotPickerOpen=false;
 const closeStageGearMenu=()=>{},renderSlotRails=()=>{calls.push('rails')},
 saveView=()=>{calls.push('save')};
 function renderStagePicker(focusSearch){calls.push('render:'+stageSlotView);
  if(focusSearch)search.focus()}
 `+source.slice(start,end)+(hs>=0?source.slice(hs,he):'')+
 ';return {openStageEquipmentSlot,view:()=>stageSlotView,slot:()=>selectedSlot};';
 const runtime=Function('window','state','catalog','$','document','calls','search',code)(
  {PandoraUIPlanner:{visualEquipment(){return {shared,sourceSlot:3}}}},
  {equipment:{5:{id:13041},3:{id:12616}}},{equipment:{}},()=>root,document,calls,search);
 return {...runtime,document,calls,search,details,souls,close};
}
test('keyboard activation enters mounted choose/details/Soul view after rail replacement',()=>{
 for(const [index,mode,expected] of [[0,'auto','search'],[5,'auto','details'],
  [5,'details','details'],[5,'souls','souls'],[5,'choose','search']]){
  const f=realGearKeyboardFixture(app);f.openStageEquipmentSlot(index,mode,true);
  assert.equal(f.document.activeElement,f[expected],index+'/'+mode);
  assert.ok(f.calls.includes('reveal:'+expected));
  assert.equal(f.calls.filter(call=>call.startsWith('render:')).length,1);
 }
});
test('pointer auto-open keeps no-autofocus policy and explicit Choose keeps search',()=>{
 for(const index of [0,5]){
  const f=realGearKeyboardFixture(app);f.openStageEquipmentSlot(index,'auto',false);
  assert.equal(f.document.activeElement,null);
 }
 const f=realGearKeyboardFixture(app);f.openStageEquipmentSlot(5,'choose',false);
 assert.equal(f.document.activeElement,f.search);
});
test('keyboard focus skips hidden/inert picker; unavailable active tab falls back to close',()=>{
 for(const options of [{hidden:true},{inert:true}]){
  const f=realGearKeyboardFixture(app,options);f.openStageEquipmentSlot(5,'auto',true);
  assert.equal(f.document.activeElement,null);
 }
 const f=realGearKeyboardFixture(app,{disableTab:true});f.openStageEquipmentSlot(5,'details',true);
 assert.equal(f.document.activeElement,f.close);
});
test('projected one-piece slot retains canonical source for Soul navigation',()=>{
 const f=realGearKeyboardFixture(app,{shared:true});f.openStageEquipmentSlot(5,'souls',true);
 assert.equal(f.slot(),3);
 assert.equal(f.document.activeElement,f.souls);
});

// Execute the exact production scroll preparation. Owner-approved behavior:
// a mounted list is the browsing anchor even when the equipment slot changes.
function realPickerScrollFixture(source,{sameSlot=true,previousMode='souls',mountedList=true,initial=0}={}){
 const start=source.indexOf('function renderStagePicker(');
 const end=source.indexOf(" if(stageSlotView!=='choose'){",start);
 assert.ok(start>=0&&end>start);
 const root={dataset:{view:previousMode,renderedSlot:sameSlot?'5':'0'},
  querySelector(selector){return selector==='.stage-rich-list'?(mountedList?{scrollTop:370}:null):{scrollTop:95}},
  closest(){return {classList:{toggle(){}}}},replaceChildren(){}};
 const code=`
 let stageSlotView='souls',stageSoulScrollTop=initial,stageSlotPickerOpen=true,selectedSlot=5,selectedSocket=0;
 const slotKeys={5:'legs'},state={equipment:{5:{id:13041}}};
 const equippedRecord=()=>({}),renderStageAttributes=()=>{};
 const window={PandoraEquipmentPlan:{equippedSocketCapacity:()=>1,supportsSoulSlot:()=>true}};
 `+source.slice(start,end)+
 'return stageSoulScrollTop;}'+
 ';return renderStagePicker(false);';
 return Function('$','initial',code)(()=>root,initial);
}
test('Soul browsing position survives same-item socket selection and an open equipment-slot change',()=>{
 for(const sameSlot of [true,false]){
  assert.equal(realPickerScrollFixture(app,{sameSlot}),370);
 }
});
test('Soul view retains a saved position while its list is not mounted',()=>{
 assert.equal(realPickerScrollFixture(app,{previousMode:'details',mountedList:false,initial:370}),370);
});

function realSocketAssignmentFixture(source,plan,opts){
 const start=source.indexOf('function renderStagePicker(');
 const end=source.indexOf(" if(stageSlotView!=='choose'){",start);
 const actionStart=source.indexOf('   assignSoul:entry=>{',end);
 const actionEnd=source.indexOf('   assignGem:entry=>{',actionStart);
 assert.ok(start>=0&&end>start&&actionStart>end&&actionEnd>actionStart);
 const setter=source.slice(actionStart,actionEnd).trim().replace(/,$/,'');
 const root={dataset:{view:'souls'},
  querySelector:selector=>({scrollTop:selector==='.stage-rich-list'?370:95,focus(){}}),
  closest:()=>({classList:{toggle(){}}}),replaceChildren(){}};
 return Function('$','opts','P',`
 const plan=P,window={PandoraEquipmentPlan:plan};
 const rec={id:13041,slot:'legs',soulslot:opts.capacity};
 let selectedSlot=5,selectedSocket=opts.selected,stageSlotView='souls',
  stageSlotPickerOpen=true,stageSoulScrollTop=0,writes=0,stageSoulQuery='';
 const slotKeys={5:'legs'},state={equipment:{5:{id:13041},11:{id:21001}},
  souls:{5:[{id:103001},null,{id:103002}],11:[{id:101014}]},
  soulOwners:{5:'13041',11:'21001'},
  socketCapacities:opts.copyCapacity===undefined?{}:{'5:13041':opts.copyCapacity},
  refinements:{'5:13041':6},gems:{'5:13041':{type:'physical',element:'fire'}}};
 const before=JSON.stringify(state),equippedRecord=()=>rec,renderStageAttributes=()=>{},persist=()=>writes++;
 const renderSlotRails=()=>{},renderOriginStats=()=>{},renderOriginVitals=()=>{};
 `+source.slice(start,end)+'return {'+setter+'};}'+`
 const ui=renderStagePicker(false),beforeClick=JSON.stringify(state);
 if(opts.action)ui.assignSoul(opts.action);
 return {selectedSocket,scroll:stageSoulScrollTop,writes,souls:state.souls,
  owners:state.soulOwners,refinements:state.refinements,gems:state.gems,
  unchangedBeforeClick:beforeClick===before};
 `)(()=>root,opts,plan);
}
function socketAssignmentCases(){
 const valid={id:99001,name:'QA',slots:['legs']},wrong={id:99002,name:'QA wrong slot',slots:['belt']};
 return [
  {name:'3 to 1',selected:2,capacity:1,action:valid,index:0,expected:0,writes:1},
  {name:'3 to 2',selected:2,capacity:2,action:valid,index:1,expected:1,writes:1},
  {name:'valid selected second',selected:1,capacity:3,action:valid,index:1,expected:1,writes:1},
  {name:'physical copy override',selected:2,capacity:1,copyCapacity:3,action:valid,index:2,expected:2,writes:1},
  {name:'zero capacity',selected:2,capacity:0,action:valid,expected:2,writes:0},
  {name:'unknown capacity',selected:2,capacity:null,action:valid,expected:2,writes:0},
  {name:'incompatible Soul',selected:2,capacity:1,action:wrong,expected:0,writes:0}
 ];
}
function assertSocketAssignment(result,entry){
 assert.equal(result.selectedSocket,entry.expected,entry.name+' selected socket');
 assert.equal(result.writes,entry.writes,entry.name+' writes');
 assert.equal(result.unchangedBeforeClick,true);
 assert.equal(result.scroll,370,'approved Soul scroll remains intact');
 assert.equal(result.souls[11][0].id,101014);
 assert.equal(result.owners[11],'21001');
 assert.equal(result.owners[5],'13041');
 assert.deepEqual(result.refinements,{'5:13041':6});
 assert.deepEqual(result.gems,{'5:13041':{type:'physical',element:'fire'}});
 if(entry.writes)assert.equal(result.souls[5][entry.index]?.id,99001);
 else assert.deepEqual(result.souls[5],[{id:103001},null,{id:103002}]);
 if(entry.index!==2)assert.equal(result.souls[5][2].id,103002);
}
test('real Soul selection and setter keep valid sockets and saved overflow after source drift',()=>{
 const host={};Function('window',read('pandora-studio-equipment-plan.js'))(host);
 for(const entry of socketAssignmentCases())
  assertSocketAssignment(realSocketAssignmentFixture(app,host.PandoraEquipmentPlan,entry),entry);
});
