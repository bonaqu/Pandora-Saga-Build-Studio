import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-studio-conditional-item-bonuses.js'))(env);
const C=env.PandoraConditionalItemBonuses;
const items=JSON.parse(read('data/os/items.json')),en=JSON.parse(read('data/os/strings.en.json')).items;
// Old D1 installations can still serve the pre-winter Frost Wand. Its ID,
// name and icon match the winter one; its effect is flat and only on hit.
const frost={id:2651,slot:'weapon',name:'Морозный жезл',desc:'Жезл, закаленный морозом. В нем бьется леденящая сила.<br><br>Точность +3, ЛВК +3, СД +1, ИНТ +3.<br>При усовершенствовании с помощью самоцвета льда больше, чем на +6, есть 3% шанс при ударе заморозить противника.<br>'};
const translated={...frost,name:'Frost Wand',desc:'A wand tempered by frost. A chilling power pulses within it.<br><br>Accuracy +3, DEX +3, Spi +1, INT +3.<br>When enhanced beyond +6 with an Ice Gem, there is a 3% chance to freeze the enemy on hit.<br>'};
const elements=[null,'ice','fire','dark','light','poison','lightning','rainbow'];
test('1056 legacy Frost Wand grade, locale, usability and gem combinations',()=>{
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
});
const ice=[251,451,651,851,1051,1251,1492,1651,1861,2041,2261,2441,2651,2851];
const forth=JSON.parse(read('data/os/itemForth.json'));
test('all 14 winter weapons agree across raw RU, EN, localized and equipped views',()=>{
 const original=JSON.stringify(items);
 assert.deepEqual(Object.values(items).filter(item=>C.elementOf(item)==='ice').map(i=>i.id),ice);
 for(const id of ice){
  const ru=items[id],english={...ru,name:en[id].n,desc:en[id].d};
  const rule=C.parse(ru);
  assert.equal(rule?.element,'ice',id);assert.equal(rule.minGrade,7);
  assert.equal(rule.phoenix,null);
  assert.deepEqual(C.parse(english),rule,id+' EN');
  assert.deepEqual(C.parse({...english,sourceDesc:ru.desc}),rule,id+' localized');
  for(const record of [ru,english])for(let refinement=0;refinement<=10;refinement++)
   for(const element of elements)for(const type of ['physical','magical'])
    for(const usable of [true,false]){
     const active=C.activeFor({record,refinement,gem:element?{element,type}:null,issue:usable?[]:['wrong class']});
     assert.equal(Boolean(active),usable&&element==='ice'&&refinement>=7,
      [id,refinement,element,type,usable].join('/'));
     if(!active)continue;
     const totals=Object.fromEntries(active.rows.map(row=>[row.nameEn,row.value]));
     const extra=Object.fromEntries(forth[id][refinement].map(e=>[e.func,e.a]));
     assert.equal(totals.Accuracy,extra.EP_TOHIT_CONST);
     assert.equal(totals.INT,extra.EP_INTELIGENCE_CONST);
     assert.equal(totals['Ice magic resistance'],extra.EP_COLD_RESISTANCE_CONST);
     assert.equal(totals['MP cost'],extra.EP_RACE_MANA_COSTCUT?-extra.EP_RACE_MANA_COSTCUT:undefined);
     assert.equal(totals['Chance to inflict Freeze'],[1861,2651,2851].includes(id)?undefined:2*(refinement-6));
    }
 }
 for(const id of [24,298,299]){assert.equal(C.parse(items[id]),null);assert.equal(C.elementOf(items[id]),null)}
 assert.equal(JSON.stringify(items),original);
});
test('Dexterity scales Ice Blast. The dagger has two distinct rolls and the new wand has neither',()=>{
 for(const id of ice){
  const blast=C.parse(items[id]).iceBlast;
  if(id===2651){
   assert.equal(blast,null);
   assert.deepEqual(C.parse(items[id]).rows.map(row=>row.value),[1,-2,4]);
   continue;
  }
  assert.equal(blast.spellHit,id===1861);
  assert.match(C.iceBlastExplanation(blast),/от ЛВК/);
  assert.match(C.iceBlastExplanation(blast,true),/of DEX/);
  for(let grade=7;grade<=10;grade++){
   const k=grade-6,base=id===1861?35:25;
   const result=C.iceBlastDamage(blast,grade,{dex:42,str:123,int:5});
   assert.equal(result.damage,base*k+base*k*42/100);
   assert.equal(result.chance,([1492,2041,2261,2441,2851].includes(id)?3:5)*k);
   assert.equal(result.cooldown,6-k);assert.equal(result.freeze,id===1861?8*k:undefined);
  }
  for(const grade of [6,7.5,11])assert.equal(C.iceBlastDamage(blast,grade,{dex:1}),null);
  assert.equal(C.iceBlastDamage(blast,7,{int:55}),null);
 }
 const dagger=items[1861];
 for(const [from,to] of [['+7','+6'],['+5% к шансу','+51% к шансу'],['8%/16%','10%/16%'],
  ['при попадании заклинанием','при ударе'],['от ЛВК','от СИЛ']])
  assert.equal(C.parse({...dagger,desc:dagger.desc.replace(from,to)}),null,from);
});
