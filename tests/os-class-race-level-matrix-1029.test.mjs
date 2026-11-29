import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const statKeys=['vit','str','agi','dex','spi','int'];
const zeroAllocation=Object.fromEntries(statKeys.map(key=>[key,0]));
const cents=(entry,level,attribute,key)=>Math.floor((
 Math.round(entry.base*100)+
 level*Math.round(entry.lv*100)+
 attribute*Math.round(entry[key]*100)
)/100);
const isNumeric=number=>Number.isSafeInteger(number);

test('current source class/race initials and coefficient families are complete',()=>{
 const classRows=Object.values(classes),raceRows=Object.values(tables.raceInit);
 assert.ok(classRows.length>=28,'source-derived expected class coverage');
 assert.ok(raceRows.length>=6,'source-derived expected race coverage');
 for(const c of classRows){
  assert.ok(c.id===classes[c.id]?.id,'canonical class key');
  assert.ok(tables.jobInit[c.baseClass],c.id+' requires a base-job initial');
  for(const block of ['hp','mp']){
   const source=c[block],attribute=block==='hp'?'vit':'spi';
   for(const coefficient of ['base','lv',attribute]){
    const n=source?.[coefficient];
    assert.ok(Number.isFinite(n)&&Math.abs(n*100-Math.round(n*100))<1e-6,
     c.id+' '+block+'.'+coefficient+' must be integer cents');
   }
  }
  for(const [race,initial] of Object.entries(tables.raceInit))
   for(const key of statKeys)
    assert.ok(Number.isSafeInteger(initial[key])&&
     Number.isSafeInteger(tables.jobInit[c.baseClass][key]),
     c.id+' '+race+' '+key+' source stat');
 }
});

test('all current 28 classes × 6 races × level 1–55 match independent integer-cents vitals',()=>{
 let inspected=0;
 for(const c of Object.values(classes)){
  const job=tables.jobInit[c.baseClass];
  for(const [race,raceData] of Object.entries(tables.raceInit)){
   let previous=null;
   for(let level=1;level<=55;level++){
    // Theoretical coverage, not an assertion that promoted classes can be
    // played at level 1 or that every race/class combination is legal.
    const actual=C.base({classData:c,raceData,jobData:job,
     allocation:zeroAllocation,level,
     combatContext:{jobKey:c.id,skillCatalog:{}}});
    const label=c.id+'/'+race+'/'+level;
    assert.ok(actual,label+' base preview exists');
    const expectedStats=Object.fromEntries(statKeys.map(key=>
     [key,raceData[key]+job[key]]));
    assert.deepEqual(actual.stats,expectedStats,label+' six base attributes');
    const expectedHP=cents(c.hp,level,expectedStats.vit,'vit');
    const expectedMP=cents(c.mp,level,expectedStats.spi,'spi');
    for(const key of ['hpBase','hp'])
     assert.equal(actual[key],expectedHP,label+' '+key);
    for(const key of ['mpBase','mp'])
     assert.equal(actual[key],expectedMP,label+' '+key);
    assert.ok(isNumeric(actual.hp)&&actual.hp>0&&
     isNumeric(actual.mp)&&actual.mp>0,label+' exact positive vitals');
    if(previous){
     assert.ok(actual.hp>=previous.hp&&actual.mp>=previous.mp,
      label+' monotonic level progression');
    }
    const combat=actual.combat;
    assert.ok(combat,label+' combat preview');
    for(const value of [
     combat.attack?.known,combat.defense?.known,
     combat.accuracy?.known,combat.dodge?.known,
     combat.magicAttack?.known
    ])assert.ok(value==null||isNumeric(value),
     label+' no imprecise displayed combat integer');
    previous=actual;
    inspected++;
   }
  }
 }
 assert.equal(inspected,Object.keys(classes).length*
  Object.keys(tables.raceInit).length*55,'complete Cartesian product');
 assert.ok(inspected>=9240,'ensure test never silently narrows coverage');
});
