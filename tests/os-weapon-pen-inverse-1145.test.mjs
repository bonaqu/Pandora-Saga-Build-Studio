import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const scope={};
for(const name of ['pandora-studio-skill-progression','pandora-os-character-calculator'])
 Function('window',read(name+'.js'))(scope);
const {characterSheetPhysicalAttackRange:forward,characterAttackBranch:branches,
 solveWeaponPen:solve}=scope.PandoraOSCalculator;
const cap=scope.PandoraSkillProgression.TRACK_MAX;
const items=JSON.parse(read('data/os/items.json'));
const row=(minimum,maximum,mastery)=>({minimum,maximum,mastery});
const first=row(87,100,50),second=row(77,100,12);

test('one observation, duplicates and equal W do not imply a known PEN',()=>{
 assert.ok(Object.isFrozen(branches));
 const one=solve([first]);
 assert.equal(one.status,'ambiguous');
 assert.deepEqual(one.candidates,[65,66,67,68,69]);
 assert.deepEqual(one.rows,[{from:65,to:69,count:5,rateMin:13,rateMax:13}]);
 assert.equal(one.pen,null);
 assert.deepEqual(solve([first,first]).candidates,one.candidates);
 // Independent character-sheet readings in OS_PUBLIC_MIN_ATK_SOURCE_AUDIT_2026-11-10.
 for(const [id,green,lo,hi] of [
  [1482,56,150,174],[1451,56,136,174],[1482,56,184,213],[1451,56,167,213],
  [2442,41,70,87],[2411,41,60,75],[21,5,10,13]
 ]){
  const weapon=items[id],branch=branches[weapon.kind];
  assert.ok(branch);
  const reading=solve([row(lo,hi,green)]);
  assert.ok(reading.candidates.includes(weapon.PEN),String(id));
  assert.equal(reading.pen,null);
  assert.equal(forward({maximum:hi,weapon,branchMasteries:{[branch]:green}}).minimum,lo);
 }
});

test('intersect complete readings and explain the next measurement without guessing',()=>{
 const solution=solve([first,second]);
 assert.equal(solution.status,'unique');
 assert.equal(solution.pen,65);
 assert.deepEqual(solution.candidates,[65]);
 assert.deepEqual(solve([second,first]).candidates,[65]);
 assert.equal(solution.suggestion,null);
 const next=solve([first]).suggestion;
 assert.equal(next.maximum,100);
 assert.equal(next.worst,2);
 assert.equal(next.groups.length,3);
 assert.deepEqual(next.groups.flatMap(group=>{
  const after=solve([first,row(group.minimum,next.maximum,next.mastery)]);
  assert.deepEqual([after.from,after.to],[group.from,group.to]);
  assert.ok(after.count<=next.worst);
  return after.candidates;
 }),[65,66,67,68,69]);
 const capped=solve([first],{masteryMin:50,masteryMax:50});
 assert.equal(capped.suggestion,null);
 const tiny=solve([row(1,1,0)],{masteryMin:0,masteryMax:0});
 assert.equal(tiny.suggestion.maximum,100);
 assert.equal(tiny.suggestion.mastery,0);
 assert.equal(tiny.suggestion.groups.length,100);
 assert.equal(tiny.pen,null);
});

test('PEN zero and one are observationally identical, and a 100% spread is legal',()=>{
 const same=solve(Array.from({length:cap+1},(_,n)=>row(100,100,n)));
 assert.deepEqual(same.candidates,[0,1]);
 assert.equal(same.status,'ambiguous');
 assert.equal(same.suggestion,null);
 assert.equal(same.pen,null);
 assert.deepEqual(solve([row(0,100,0)]).candidates,[200,201]);
 const top=solve([row(0,100,cap)]);
 assert.equal(top.from,200+6*cap);
 assert.ok(top.to>top.from);
 assert.equal(top.suggestion,null);
});

test('empty, impossible, mutually incompatible and invalid readings cannot publish a value',()=>{
 assert.equal(solve([]).status,'empty');
 for(const readings of [[row(199,200,0)],[first,row(80,100,50)],[first,second,row(75,100,12)]]){
  const x=solve(readings);
  assert.equal(x.status,'conflict');
  assert.equal(x.pen,null);
  assert.equal(x.suggestion,null);
  assert.equal(x.count,0);
  assert.deepEqual(x.candidates,[]);
 }
 assert.equal(solve([row(199,200,0)]).rows[0].count,0);
 for(const bad of [null,undefined,{},row(0,0,0),row(101,100,0),
  row(-1,20,0),row(1,2,-1),row(1,2,cap+1),row(0,Number.MAX_SAFE_INTEGER,1),
  ...['mastery','minimum','maximum'].flatMap(key=>
   ['',null,'77',true,1.5,NaN,Infinity].map(v=>({...second,[key]:v})))
 ]){
  const x=solve([first,second,bad]);
  assert.equal(x.status,'invalid');
  assert.equal(x.invalidIndex,2);
  assert.equal(x.pen,null);
 }
 assert.equal(solve(null).status,'invalid');
 assert.equal(solve([first],{masteryMin:2,masteryMax:1}).status,'invalid');
});

test('inverse exactly equals all forward integer preimages, including rates skipped by rounding',()=>{
 // Exercise every possible PEN, not only the current catalog. With rate <=100
 // the first inadmissible PEN is at ceil(101*(200+6m)/100).
 for(let mastery=0;mastery<=cap;mastery++){
  const maximum=[1,13,74,99,100,174,266,801][mastery%8];
  const ranges=new Map();
  for(let pen=0;pen<=Math.ceil(101*(200+6*mastery)/100);pen++){
   const sheet=forward({weapon:{kind:'1H_SWORD',PEN:pen},maximum,branchMasteries:{slash:mastery}});
   if(!sheet)break;
   if(!ranges.has(sheet.minimum))ranges.set(sheet.minimum,[]);
   ranges.get(sheet.minimum).push(pen);
  }
  for(const [minimum,all] of ranges){
   const solution=solve([row(minimum,maximum,mastery)],{masteryMin:mastery,masteryMax:mastery});
   assert.deepEqual(solution.candidates,all,[mastery,minimum,maximum].join('/'));
  }
 }
});
