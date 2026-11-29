import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectTrapTarget} from '../scripts/audit-os-trap-target.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(env);
const data={
 skills:JSON.parse(read('data/os/skills.json')),
 monsters:JSON.parse(read('data/os/monsters.json')),
 classes:JSON.parse(read('data/os/classes.json')),
 calculator:env.PandoraOSCalculator,
 insights:env.PandoraWikiSkillInsights
};
const inspect=changes=>inspectTrapTarget({...data,...changes});
const modify=(fire,magic)=>{
 const monsters={...data.monsters,
  22104:{...data.monsters[22104],
   resists:{...data.monsters[22104].resists,fire,magic}}};
 return inspect({monsters});
};

test('source-only trap target retains current exact source and no final damage',()=>{
 const r=inspect(),m=data.monsters['22104'];
 assert.equal(r?.target?.id,22104);
 assert.equal(r.target.hp,m.life);
 assert.equal(r.target.fireResistance,m.resists.fire);
 assert.equal(r.target.magicResistance,m.resists.magic);
 assert.equal(r.finalDamage,null);
 assert.equal(r.verifiedFinalDamage,false);
 assert.equal(r.missingStages.length,4);
});

test('both finite-but-unsafe target resistance source channels fail closed',()=>{
 for(const bad of [1e308,-1e308,Number.MAX_SAFE_INTEGER+1,
  -(Number.MAX_SAFE_INTEGER+1)]){
  assert.equal(modify(bad,17),null,'invalid fire '+bad);
  assert.equal(modify(0,bad),null,'invalid magic '+bad);
 }
});

test('signed and fractional bounded source resistances are retained without formulas',()=>{
 const source=modify(-7.5,2.25);
 assert.equal(source?.target.fireResistance,-7.5);
 assert.equal(source.target.magicResistance,2.25);
 assert.equal(source.finalDamage,null);
 assert.equal(source.verifiedFinalDamage,false);
});

test('non-numeric target resistances cannot coerce to combat evidence',()=>{
 for(const bad of ['5',true,null,[5],{},NaN,Infinity,-Infinity]){
  assert.equal(modify(bad,17),null,'invalid fire input');
  assert.equal(modify(0,bad),null,'invalid magic input');
 }
});

test('corrupt target levels, HP and defense still invalidate whole source preview',()=>{
 for(const field of ['level','life','ac','magicProtection','warding']){
  const monsters={...data.monsters,
   22104:{...data.monsters[22104],[field]:Number.MAX_SAFE_INTEGER+1}};
  assert.equal(inspect({monsters}),null,field);
 }
});

test('source skill chain and all original source maps remain immutable',()=>{
 const skillsBefore=JSON.stringify(data.skills),monstersBefore=JSON.stringify(data.monsters);
 const classesBefore=JSON.stringify(data.classes);
 assert.ok(inspect());
 assert.equal(modify(1e308,0),null);
 assert.ok(modify(-2,0));
 assert.equal(JSON.stringify(data.skills),skillsBefore);
 assert.equal(JSON.stringify(data.monsters),monstersBefore);
 assert.equal(JSON.stringify(data.classes),classesBefore);
});
