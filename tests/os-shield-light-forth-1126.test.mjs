import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const load=p=>JSON.parse(read('data/os/'+p+'.json'));
const items=load('items'),itemForth=load('itemForth'),classes=load('classes'),tables=load('tables'),skills=load('skills'),en=load('strings.en');
const shield=items[17033],gear=[11001,12001,14001,13001,15001].map(id=>['item:'+id,items[id],5]);
const independent=['soul:987654',{id:987654,effects:[{func:'EP_CAST_HEAL_LIFE_SCALE',a:3}]},0];
const gem=(grade,element='light',type='physical')=>({slot:'shield',itemId:17033,grade,gem:{element,type}});
const elements=['fire','ice','lightning','poison','light','dark','rainbow'];
function character(grade,gemSelections=[],forth=itemForth,record=shield,extras=[]){
 return C.base({classData:classes.CLERIC,raceData:tables.raceInit.ELF,
  jobData:tables.jobInit.ACOLYTE,allocation:{vit:0,str:0,agi:0,dex:0,spi:0,int:0},level:55,
  records:[['item:17033',record,grade],...gear,independent,...extras],itemForth:forth,gemSelections,
  combatContext:{jobKey:'CLERIC',benevolenceMastery:30,skillCatalog:skills,
   weaponPlus:tables.weaponPlus,magicPlus:tables.magicPlus}});
}
const withoutHeal={...itemForth,17033:Object.fromEntries(Object.entries(itemForth[17033])
 .map(([grade,rows])=>[grade,rows.filter(e=>e.func!=='EP_CAST_HEAL_LIFE_SCALE')]))};
test('Light Shield descriptions and Forth expose a disputed +7 boundary, not a proven server rule',()=>{
 assert.equal(shield.slot,'shield');
 assert.match(shield.desc,/самоцвета света больше, чем 7, восстановление ОЗ увеличивается на 10%/i);
 assert.match(en.items[17033].d,/Light Gem is greater than 7, HP recovery is increased by 10%/i);
 assert.deepEqual(itemForth[17033],{'7':[{func:'EP_CAST_HEAL_LIFE_SCALE',a:10,b:0}]});
 assert.equal(C.sourceEffects('item:17033',shield,7,itemForth).filter(e=>e.func==='EP_CAST_HEAL_LIFE_SCALE').length,1);
});
test('253 shield gem and grade vectors retain only the source-agreed modeled contribution',()=>{
 const before=JSON.stringify(itemForth);let count=0;
 for(let grade=0;grade<=10;grade++){
  const light=gem(grade);
  const cases=[
   ...elements.flatMap(element=>['physical','magical'].map(type=>
    [element+'/'+type,[gem(grade,element,type)],element==='light'&&grade>=8])),
   ['none',[],false],
   ['stale grade',[{...light,grade:(grade+1)%11}],false],
   ['wrong item',[{...light,itemId:16001}],false],
   ['wrong slot',[{...light,slot:'weapon'}],false],
   ['wrong type',[gem(grade,'light','unknown')],false],
   ['duplicate',[light,gem(grade,'fire')],false],
   ['two light',[light,light],false],
   ['other slot',[light,{...light,slot:'head',itemId:11001}],grade>=8],
   ['null gem',[{...light,gem:null}],false]
  ];
  for(const [name,gems,active] of cases){
   const value=character(grade,gems),message=grade+'/'+name;
   assert.equal(value.healingSkill.percent,active?113:103,message);
   assert.equal(value.healingSkill.verified,false);
   assert.deepEqual(value,character(grade,gems,active?itemForth:withoutHeal),message);
   count++;
  }
 }
 assert.equal(count,253);assert.equal(JSON.stringify(itemForth),before);
});
test('wrong-slot and duplicate shield records cannot bypass the conditional Forth gate',()=>{
 const light=gem(10);
 assert.equal(character(10,[light],itemForth,{...shield,slot:'weapon'}).healingSkill.percent,103);
 assert.equal(character(10,[light],itemForth,shield,[['item:17033',shield,10]]).healingSkill.percent,103);
 assert.equal(character(10,[light],itemForth,shield).healingSkill.percent,113);
 const malformed=JSON.parse(JSON.stringify(itemForth));malformed[17033]['7'][0].a=NaN;
 assert.equal(character(10,[light],malformed).healingSkill.percent,103);
 assert.equal(character(10,[],malformed).healingSkill.percent,103);
});
