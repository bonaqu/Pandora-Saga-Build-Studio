import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-studio-conditional-item-bonuses.js'))(env);
const C=env.PandoraConditionalItemBonuses;
const items=JSON.parse(read('data/os/items.json')),en=JSON.parse(read('data/os/strings.en.json')).items;
const frost=items[2651],translated={...frost,name:en[2651].n,desc:en[2651].d};
const elements=[null,'ice','fire','dark','light','poison','lightning','rainbow'];
test('1056 Frost Wand grade, locale, usability and gem combinations',()=>{
 let count=0;const before=JSON.stringify(frost);
 for(const record of [frost,translated,{...translated,sourceDesc:frost.desc}])
  for(let grade=0;grade<=10;grade++)for(const element of elements)
   for(const type of ['physical','magical'])for(const usable of [true,false]){
    const result=C.activeFor({record,refinement:grade,
     gem:element?{element,type}:null,issue:usable?[]:['inactive']});
    const expected=usable&&grade>=7&&element==='ice';
    assert.equal(Boolean(result),expected,[record.name,grade,element,type,usable].join('/'));
    if(result){
     assert.equal(result.element,'ice');assert.equal(result.minGrade,7);
     assert.equal(result.phoenix,null);assert.equal(result.rows.length,1);
     assert.equal(result.rows[0].value,3);assert.equal(result.rows[0].absolute,true);
     assert.equal(result.rows[0].nameEn,'Chance to freeze on hit');
    }
    count++;
   }
 assert.equal(count,1056);assert.equal(JSON.stringify(frost),before);
});
test('616 real fire-series active totals follow per-grade descriptions',()=>{
 const fire=Object.values(items).filter(x=>x.slot==='weapon'&&
  /Закалка самоцветом огня[^:]*\+7[^:]*:/i.test(x.desc||''));
 assert.equal(fire.length,14);let count=0;
 for(const record of fire)for(let grade=0;grade<=10;grade++)
  for(const type of ['physical','magical'])for(const element of ['fire','ice']){
   const rule=C.parse(record),active=C.activeFor({record,refinement:grade,gem:{element,type}});
   assert.equal(Boolean(active),grade>=7&&element==='fire');
   if(active){
    assert.equal(active.element,'fire');
    assert.deepEqual(active.rows.map(row=>row.value),rule.rows.map(row=>row.value*(grade-6)));
    assert.deepEqual(active.phoenix,rule.phoenix,'Phoenix has independent growth model');
   }
   count++;
  }
 assert.equal(count,616);
 assert.equal(C.activeFor({record:items[252],refinement:10,gem:{element:'fire'}}).rows[0].value,8);
});
test('explicit frost identity and text do not imply other icy weapon bonuses',()=>{
 assert.equal(C.parse(items[24]),null);
 assert.equal(C.parse({...frost,id:987654}),null);
 assert.equal(C.parse({...frost,desc:'Морозный жезл'}),null);
 assert.equal(C.parse({...frost,desc:frost.desc.replace('3%','101%')}),null);
 assert.equal(C.parse({...frost,desc:frost.desc.replace('+6','+5')}),null);
 assert.equal(C.activeFor({record:frost,refinement:11,gem:{element:'ice'}}),null);
 assert.equal(C.activeFor({record:frost,refinement:7.5,gem:{element:'ice'}}),null);
 assert.equal(C.activeFor({record:frost,refinement:7,gem:{element:'ice',type:'unknown'}}),null);
 assert.equal(C.elementOf(frost),null,'No invented elemental-collection provenance');
 const forth=JSON.parse(read('data/os/itemForth.json'));
 assert.deepEqual(forth[2651]['6'].map(row=>row.func),['EP_INTELIGENCE_CONST','EP_MAXMANA_SCALE']);
 assert.deepEqual(forth[2651]['6'],forth[2651]['7']);
});
