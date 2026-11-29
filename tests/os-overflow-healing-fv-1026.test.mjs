import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const direct=(extra={})=>C.healingSpellsPreview({
 level:55,int:90,spi:70,benevolence:60,healingPercent:120,
 jobKey:'CLERIC',benevolenceCap:classes.CLERIC.branchCaps.benevolence,
 skillCatalog:skills,...extra
});
const periodic=(extra={})=>C.periodicRecoveryPreview({
 level:45,spi:60,benevolence:41,jobKey:'CLERIC',
 benevolenceCap:classes.CLERIC.branchCaps.benevolence,
 skillCatalog:skills,...extra
});

test('five source-gated heal magnitudes and both periodic models remain exact',()=>{
 const rows=direct().rows;
 assert.deepEqual(rows.map(x=>[x.id,x.amount,x.available]),[
  ['firstAid',720,true],['heal',1698,true],
  ['healingAura',1518,true],['sanctuary',480,true],
  ['restoration',24,true]
 ]);
 assert.deepEqual(periodic().rows.map(x=>[x.id,x.amount]),[
  [310002001,24],[310022001,21]
 ]);
 assert.ok(rows.every(x=>Number.isSafeInteger(x.amount)));
});

test('restored impossible caster inputs do not become Infinity healing outputs',()=>{
 for(const bad of [1e308,Number.MAX_SAFE_INTEGER+1,-1,NaN]){
  for(const key of ['int','spi','benevolence','healingPercent']){
   assert.equal(direct({[key]:bad}),null,'invalid '+key+' '+String(bad));
  }
  assert.equal(periodic({spi:bad}),null);
  assert.equal(periodic({benevolence:bad}),null);
 }
});

test('one unsafe INT source product hides only that spell, not independent SPI pulse',()=>{
 const result=direct({int:Number.MAX_SAFE_INTEGER});
 const heal=result.rows.find(x=>x.id==='heal');
 const restoration=result.rows.find(x=>x.id==='restoration');
 assert.equal(heal.amount,null);
 assert.equal(heal.available,false);
 assert.equal(heal.breakdown,null,'an unrepresentable result has no numeric tooltip');
 assert.equal(restoration.amount,24);
 assert.equal(restoration.available,true);
 const normal=direct();
 assert.equal(normal.rows.find(x=>x.id==='heal').amount,1698);
});

test('an overflowing healing percentage must not corrupt skill source availability',()=>{
 const result=direct({healingPercent:Number.MAX_SAFE_INTEGER});
 for(const row of result.rows.filter(x=>x.id!=='restoration')){
  assert.equal(row.amount,null,row.id);
  assert.equal(row.available,false,row.id);
 }
 assert.equal(result.rows.find(x=>x.id==='restoration').amount,24,
  'periodic recovery does not use heal-percent multiplier');
});

test('an unsafe SPI product blocks periodic pulse without introducing bogus ticks',()=>{
 const result=periodic({spi:Number.MAX_SAFE_INTEGER});
 assert.deepEqual(result.rows,[]);
 const mixed=direct({spi:Number.MAX_SAFE_INTEGER});
 assert.equal(mixed.rows.find(x=>x.id==='restoration').amount,null);
 assert.equal(mixed.rows.find(x=>x.id==='restoration').available,false);
 assert.equal(mixed.rows.find(x=>x.id==='heal').amount,1698);
});

test('current mutable source FV1 coefficients still replay via existing models',()=>{
 const copy=structuredClone(skills);
 const source=copy['310004002'].funcs[0].fv1;
 assert.deepEqual(source,[1000,300,500,50]);
 source[1]+=10;
 const r=direct({skillCatalog:copy});
 assert.equal(r.rows[1].amount,1704);
 assert.equal(r.rows[0].amount,720);
 assert.equal(r.rows[4].amount,24);
 assert.equal(skills['310004002'].funcs[0].fv1[1],300,
  'source snapshots must remain read-only');
});
