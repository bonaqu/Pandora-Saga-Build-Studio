import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const attrs={vit:17,str:13,agi:14,dex:15,spi:16,int:12};
const zeros={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const data=(classData,level)=>({classData,raceData:attrs,jobData:zeros,
 allocation:{str:2},level});

test('official game race and job source stats are numeric integers, not coerced booleans',()=>{
 const keys=['vit','str','agi','dex','spi','int'];
 let checked=0;
 for(const map of [tables.raceInit,tables.jobInit])
  for(const record of Object.values(map))
   for(const key of keys){
    assert.ok(Number.isSafeInteger(record[key]),key);
    checked++;
   }
 assert.equal(checked,60);
});

test('28 classes x 55 levels: valid numeric strings preserve exact complete results',()=>{
 let compared=0;
 const stringValues=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,String(v)]));
 for(const [job,cls] of Object.entries(classes))
  for(let level=1;level<=55;level++){
   const input=data(cls,level),expected=C.base(input);
   const fromStrings=C.base({...input,
    raceData:stringValues(attrs),jobData:stringValues(zeros),allocation:{str:'2'}});
   assert.ok(expected&&fromStrings,job+' L'+level);
   assert.deepEqual(fromStrings,expected,job+' L'+level);
   compared++;
  }
 assert.equal(compared,1540);
});

test('malformed race and job stats cannot fabricate STR with Number(true/null/[7])',()=>{
 const input=data(classes.WARRIOR,45);
 for(const value of [true,false,null,[],[7],{},'']){
  for(const field of ['raceData','jobData']){
   const vector={...(field==='raceData'?attrs:zeros),str:value};
   assert.equal(C.base({...input,[field]:vector}),null,
    field+' invalid '+String(value));
  }
 }
});

test('a malformed allocated point never counts as one or seven spent points',()=>{
 const input=data(classes.WARRIOR,45);
 for(const value of [true,false,[7],{},'1.2',-1,'bad',
  '1e0','0x10','0b10','0o10','01','+1','-0','1.0',
  Infinity,NaN,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(C.base({...input,allocation:{str:value}}),null,
   'invalid spent '+String(value));
 }
 for(const empty of [null,undefined,'','  ']){
  const expected=C.base({...input,allocation:{}});
  assert.deepEqual(C.base({...input,allocation:{str:empty}}),expected);
 }
});

test('allocated stat containers cannot turn malformed primitives into an empty valid build',()=>{
 const input=data(classes.WARRIOR,45),before=structuredClone(input);
 for(const allocation of [true,false,1,'1',[],[7]])
  assert.equal(C.base({...input,allocation}),null,'invalid allocation container');
 for(const allocation of [null,undefined])
  assert.deepEqual(C.base({...input,allocation}),C.base({...input,allocation:{}}));
 assert.deepEqual(input,before,'reading damaged alternatives never changes a saved input');
});

test('shared stat allocation parser preserves only safe canonical legacy decimal points',()=>{
 for(const [raw,expected] of [[0,0],[1,1],[99,99],[1000,1000],
  ['0',0],['7',7],[' 7 ',7],['99',99],['1000',1000],
  [null,0],[undefined,0],['',0],['  ',0],
  [Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER],
  [String(Number.MAX_SAFE_INTEGER),Number.MAX_SAFE_INTEGER]])
  assert.equal(C.statAllocationValue(raw),expected);
 for(const raw of [true,false,[],[1],{},'01','+1','-1','1.0','1e0',
  '0x10','0b10','0o10','NaN','Infinity',-1,1.5,NaN,Infinity,
  Number.MAX_SAFE_INTEGER+1,String(Number.MAX_SAFE_INTEGER+1)])
  assert.equal(C.statAllocationValue(raw),null,'invalid allocation '+String(raw));
});

const app=read('pandora-studio-app.js');
const legacyNames=Function('return '+app.match(/const STATS=(\[[^\n]+\]);/)[1])();
const appJobs=Function('return '+app.match(/const jobKeys=(\[[^\n]+\]);/)[1])();
const raceKeys=Object.keys(tables.raceInit);
const previewStart=app.indexOf('function previewBaseStats(snap=state){');
const previewEnd=app.indexOf('\n// Compose screen-reader text',previewStart);
assert.ok(previewStart>0&&previewEnd>previewStart,'use the complete real app preview');
const preview=Function('window','catalog','gameTables','gameItemForth','catalogSource',
 'races','jobKeys','STATS','innateBranches','branchCapacities','trainedBranchMasteries',
 app.slice(previewStart,previewEnd)+'\nreturn previewBaseStats;')({
  PandoraOSCalculator:C,
  PandoraGameNavigation:{raceKeys,canonicalRacialPassiveId:()=>null},
  PandoraSkillProgression:{legacyPrayerSpirit:()=>0,
   combatMasteries:()=>({melee:0,magic:0,techniqueInnate:0,techniqueTrained:0}),
   groupAdeptness:()=>0}
 },{classes,skills:{},equipment:{},souls:{}},tables,null,null,
 raceKeys,appJobs,legacyNames,()=>({}),()=>({}),()=>({}));

test('real app preview preserves legacy decimals and refuses phantom points across all 28 jobs',()=>{
 const stats=Object.fromEntries(legacyNames.map((name,i)=>[name,[1,7,13,2,5,20][i]]));
 let inspected=0;
 for(const [job,jobKey] of appJobs.entries())for(const level of [1,45,55]){
  const saved={race:raceKeys.indexOf('ELF'),job,level,stats};
  const baseline=preview(saved);
  assert.ok(baseline,jobKey+' L'+level+' ordinary preview');
  const legacy={...saved,stats:Object.fromEntries(
   Object.entries(stats).map(([key,value])=>[key,String(value)]))};
  const original=structuredClone(legacy);
  assert.deepEqual(preview(legacy),baseline,'canonical legacy values retain every result');
  assert.deepEqual(legacy,original,'calculation never rewrites the raw saved representation');
  for(const name of legacyNames)for(const bad of [true,[1],'1e0','0x10']){
   const damaged={...saved,stats:{...stats,[name]:bad}};
   assert.equal(preview(damaged),null,jobKey+' L'+level+' '+name+' '+String(bad));
   assert.equal(damaged.stats[name],bad,'invalid raw value remains available for explicit repair');
  }
  inspected++;
 }
 assert.equal(inspected,84);
});

test('real app preview does not accept a broken stats container or clamp old over-budget points',()=>{
 const saved={race:raceKeys.indexOf('ELF'),job:appJobs.indexOf('WARRIOR'),level:1};
 for(const stats of [true,false,1,'1',[],[7]])
  assert.equal(preview({...saved,stats}),null,'invalid app stats container');
 const empty=preview({...saved,stats:{}});
 for(const stats of [null,undefined])assert.deepEqual(preview({...saved,stats}),empty);
 const old={...saved,stats:{[legacyNames[1]]:'99'}};
 assert.equal(preview(old).stats.str,empty.stats.str+99,
  'legacy over-budget allocations remain visible for refund; no silent truncation');
 assert.equal(old.stats[legacyNames[1]],'99');
});

test('malformed supplemental bonus cannot grant phantom stats; numeric text remains valid',()=>{
 const input=data(classes.WARRIOR,45);
 const basic=C.base(input);
 assert.equal(basic.stats.str,15);
 for(const value of [true,false,[7],{},' ',null,undefined]){
  const restored=C.base({...input,supplementalFlat:{str:value}});
  assert.equal(restored?.stats?.str,15,'invalid flat '+String(value));
  assert.equal(restored?.hp,basic.hp);
  assert.equal(restored?.mp,basic.mp);
 }
 const real=C.base({...input,supplementalFlat:{str:7}});
 const text=C.base({...input,supplementalFlat:{str:'7'}});
 assert.equal(real.stats.str,22);
 // Results have identical numeric meaning; source metadata intentionally
 // retains the exact caller-provided representation for existing builds.
 assert.deepEqual({...text,supplementalFlat:real.supplementalFlat},real);
 assert.deepEqual(text.supplementalFlat,{str:'7'});
});
