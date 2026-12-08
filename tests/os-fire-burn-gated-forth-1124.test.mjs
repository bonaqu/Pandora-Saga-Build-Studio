import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const load=p=>JSON.parse(read('data/os/'+p+'.json'));
const items=load('items'),itemForth=load('itemForth'),classes=load('classes'),tables=load('tables'),en=load('strings.en'),skills=load('skills');
const ids=[252,452,652,852,1052,1252,1493,1652,2042,2262,2442];
const isBurn=row=>row?.func==='EP_ONHIT_SKILL_EXEC'&&row.a===500000005;
const gear=[16001,11001,12001,14001,13001,15001].map(id=>['item:'+id,items[id],5]);
const gem=(id,grade,element,type='physical')=>({slot:'weapon',itemId:id,grade,gem:{element,type}});
function character(id,grade,gemSelections=[],forth=itemForth){
 const weapon=items[id],job=Object.keys(weapon.classes).find(k=>weapon.classes[k]===1);
 const classData=classes[job];
 return C.base({classData,raceData:tables.raceInit.ELF,
  jobData:tables.jobInit[classData.baseClass]||tables.jobInit.WARRIOR,
  allocation:{vit:0,str:0,agi:0,dex:0,spi:0,int:0},level:55,
  records:[['item:'+id,weapon,grade],...gear],itemForth:forth,gemSelections,
  combatContext:{weapon,weaponGrade:grade,weaponPlus:tables.weaponPlus,
   magicPlus:tables.magicPlus,jobKey:job,skillCatalog:skills}});
}
const events=(calc,id)=>calc.procPreview.entries.filter(e=>
 e.code==='EP_ONHIT_SKILL_EXEC'&&e.skillId===500000005&&e.source===items[id].name);
const withoutBurn=id=>({...itemForth,[id]:Object.fromEntries(
 Object.entries(itemForth[id]).map(([grade,rows])=>[grade,rows.filter(e=>!isBurn(e))]))});
test('all eleven canonical Forth Burn sources have exact RU/EN fire-gem conditions',()=>{
 assert.equal(skills[500000005].name,'Ожог');
 for(const id of ids){
  const item=items[id];
  assert.equal(item.slot,'weapon');
  assert.match(item.desc,/самоцветом огня/i);
  assert.match(en.items[id].d,/Fire Gem/i);
  assert.equal(item.effects.filter(isBurn).length,0);
  assert.deepEqual(Object.keys(itemForth[id]),['7','8','9','10']);
  for(let grade=7;grade<=10;grade++){
   const rows=itemForth[id][grade].filter(isBurn);
   assert.equal(rows.length,1,id+'/'+grade);
   assert.equal(rows[0].b,2*(grade-6),id+'/'+grade+' raw chance');
  }
 }
});
test('1089 real equipped-character scenarios gate only the source Burn event',()=>{
 const original=JSON.stringify(itemForth);let count=0;
 for(const id of ids)for(let grade=0;grade<=10;grade++){
  const correct=gem(id,grade,'fire'),wrong=gem(id,grade,'ice');
  const inactive=withoutBurn(id);
  const cases=[
   ['correct physical',[correct],true],
   ['correct magical',[gem(id,grade,'fire','magical')],true],
   ['no gem',[],false],
   ['wrong element',[wrong],false],
   ['stale grade',[{...correct,grade:(grade+1)%11}],false],
   ['wrong item',[{...correct,itemId:99999}],false],
   ['wrong slot',[{...correct,slot:'shield'}],false],
   ['malformed type',[gem(id,grade,'fire','other')],false],
   ['duplicate',[correct,wrong],false]
  ];
  for(const [label,gems,active] of cases){
   const actual=character(id,grade,gems);
   assert.ok(actual,id+'/'+grade+'/'+label);
   const rows=events(actual,id);
   assert.equal(rows.length,active&&grade>=7?1:0,id+'/'+grade+'/'+label);
   assert.ok(rows.every(e=>e.chance===null),'No unverified probability added');
   assert.deepEqual(actual,character(id,grade,gems,active?itemForth:inactive),
    id+'/'+grade+'/'+label+' complete calculation');
   count++;
  }
 }
 assert.equal(count,1089);
 assert.equal(JSON.stringify(itemForth),original,'raw catalog remains immutable');
});
test('a different Forth proc survives and raw source inspection retains the Burn',()=>{
 const id=252,extra={func:'EP_ONHIT_SKILL_EXEC',a:500000002,b:4};
 const changed=JSON.parse(JSON.stringify(itemForth));
 changed[id][10].push(extra);
 const none=character(id,10,[],changed),fire=character(id,10,[gem(id,10,'fire')],changed);
 const unrelated=x=>x.procPreview.entries.filter(e=>e.skillId===extra.a&&e.source===items[id].name);
 assert.equal(unrelated(none).length,1);
 assert.deepEqual(unrelated(none),unrelated(fire));
 assert.equal(events(none,id).length,0);
 assert.equal(events(fire,id).length,1);
 assert.equal(C.sourceEffects('item:'+id,items[id],10,changed).filter(isBurn).length,1);
 assert.equal(C.conditionalProcPreview({records:[['item:'+id,items[id],10]],itemForth:changed,skills}).entries.filter(e=>e.skillId===500000005).length,1);
 const spear=1652;
 assert.equal(character(spear,10,[gem(spear,10,'fire')]).resistances.elements.fire-
  character(spear,10,[]).resistances.elements.fire,12,'0.1123 numerical gate retained');
});
