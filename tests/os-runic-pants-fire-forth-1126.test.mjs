import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator,load=p=>JSON.parse(read('data/os/'+p+'.json'));
const items=load('items'),itemForth=load('itemForth'),classes=load('classes'),tables=load('tables'),en=load('strings.en');
const pants=items[13034],dagger=items[1862],rows=grade=>[['item:13034',pants,grade]];
const gem=(grade,element,type='physical')=>({slot:'legs',itemId:13034,grade,gem:{element,type}});
const weaponGem={slot:'weapon',itemId:1862,grade:9,gem:{element:'fire',type:'magical'}};
const preview=(grade,gemSelections=[],forth=itemForth,records=rows(grade))=>
 C.elementalRefinementPreview({records,itemForth:forth,gemSelections});
test('Runic Pants exact current descriptions agree with all five Forth tiers',()=>{
 assert.equal(pants.slot,'legs');
 assert.match(pants.desc,/За каждые 2 единицы улучшения:<br>Магическая атака огнем \+1%/);
 assert.match(en.items[13034].d,/Per every 2 enhancement levels:<br>Fire\s+magic attack \+1%/);
 for(let grade=2;grade<=10;grade+=2)
  assert.deepEqual(itemForth[13034][grade],[{func:'EP_ELEMENT_DAMAGE_SCALE_FIRE',a:grade/2,b:0}]);
});
test('176 Runic Pants preview combinations are independent of selected gemstone',()=>{
 const original=JSON.stringify(itemForth);let count=0;
 for(let grade=0;grade<=10;grade++)
  for(const element of [null,'fire','ice','lightning','poison','light','dark','rainbow'])
   for(const type of ['physical','magical']){
    const result=preview(grade,element?[gem(grade,element,type)]:[]),expected=Math.floor(grade/2);
    assert.equal(result.entries.length,expected?1:0);
    if(expected)assert.deepEqual(result.entries[0],{itemId:13034,source:'itemForth.json',grade,
     element:'fire',rate:expected,gemElement:null,verified:false});
    count++;
   }
 assert.equal(count,176);assert.equal(JSON.stringify(itemForth),original);
});
test('wrong source identity, slot, malformed Forth and duplicate rows do not manufacture pants magic',()=>{
 for(const records of [[['item:13035',pants,10]],[['item:13034',{...pants,slot:'body'},10]],
  [['item:13034',{...pants,id:13035},10]]])
  assert.deepEqual(preview(10,[],itemForth,records).entries,[]);
 const bad=JSON.parse(JSON.stringify(itemForth));bad[13034]['10'][0].b=1;
 assert.deepEqual(preview(10,[],bad).entries,[]);
 const twice=JSON.parse(JSON.stringify(itemForth));twice[13034]['10'].push(twice[13034]['10'][0]);
 assert.deepEqual(preview(10,[],twice).entries,[]);
 assert.deepEqual(preview(10,[],{},rows(10)).entries,[]);
 assert.equal(preview(10,[],itemForth,[...rows(10),...rows(10)]).entries.length,1);
});
test('real Hero Book grouping keeps pants, dagger, gem and Honor separate from MATK',()=>{
 const records=[['item:1862',dagger,9],...rows(10)];
 const args={classData:classes.AGENT,raceData:tables.raceInit.ELF,
  jobData:tables.jobInit.SCOUT,allocation:{vit:0,str:0,agi:0,dex:0,spi:0,int:0},level:55,
  records,itemForth,gemSelections:[weaponGem,gem(10,'ice')],
  attributeBuffs:{honorTitle:3},combatContext:{weapon:dagger,weaponGrade:9,
   weaponPlus:tables.weaponPlus,magicPlus:tables.magicPlus,jobKey:'AGENT'}};
 const actual=C.base(args);
 assert.deepEqual(actual.elementalRefinement.entries.map(e=>[e.itemId,e.rate]),[[1862,3],[13034,5]]);
 const noPantsSource={...itemForth,13034:{}},without=C.base({...args,itemForth:noPantsSource});
 assert.equal(actual.combat.magicAttack.known,without.combat.magicAttack.known);
 assert.deepEqual(actual.elementalMagic,without.elementalMagic);
 assert.deepEqual(actual.gemstones,without.gemstones);
 const src=read('pandora-studio-hero-book.js'),from=src.indexOf('function chapterNumber('),
  to=src.indexOf('function defenseChapterGroups(',from);
 assert.ok(from>=0&&to>from);
 const groups=Function(src.slice(from,to)+'\nreturn attackChapterGroups;')()(actual);
 const magic=groups.find(g=>g.key==='magic').rows;
 for(const [key,value] of [['magicRefinement:1862:9',3],['magicRefinement:13034:10',5],['magicHonor:fire',5]]){
  const found=magic.filter(row=>row.key===key);assert.equal(found.length,1,key);
  assert.equal(found[0].value,value);assert.equal(found[0].unit,'%');
 }
 const pantsRow=magic.find(row=>row.key==='magicRefinement:13034:10');
 assert.equal(pantsRow.ru,'Рунные штаны +10 · магия огня');
 assert.equal(pantsRow.en,'Runic Pants +10 · fire magic');
});
