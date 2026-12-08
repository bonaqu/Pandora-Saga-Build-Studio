import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
const window={};
Function('window',readFileSync(new URL('../pandora-studio-skill-progression.js',import.meta.url),'utf8'))(window);
const start=app.indexOf('function prepareSavedBuildSnapshot(raw){');
const end=app.indexOf('function openSavedBuild(b){',start);
assert.ok(start>=0&&end>start,'Shared saved-build preparation function exists');
const defaults=()=>({
 race:null,job:null,level:1,masteryFormat:2,masteryAuto:true,
 points:{slash:0},mastery:{},stats:{Выносливость:0},
 equipment:{},souls:{},soulOwners:{},socketCapacities:{},
 refinements:{},gems:{},vitalsBuffs:{guildHp:0},
 attributeBuffs:{priestEnabled:true,priestSpi:134},profile:{guild:''}
});
const prepare=Function('fresh','window',app.slice(start,end)+
 '\nreturn prepareSavedBuildSnapshot;')(defaults,window);

test('sparse saved builds inherit the same nested defaults when opened or compared',()=>{
 const legacy={race:1,job:16,level:40,
  points:{slash:12},stats:{Выносливость:20},
  attributeBuffs:{guildAll:3}};
 const before=JSON.stringify(legacy),ready=prepare(legacy);
 assert.equal(ready.level,40);
 assert.equal(ready.points.slash,12);
 assert.equal(ready.stats.Выносливость,20);
 assert.equal(ready.attributeBuffs.guildAll,3);
 assert.equal(ready.attributeBuffs.priestSpi,134);
 assert.equal(ready.masteryAuto,true);
 assert.deepEqual(ready.refinements,{});
 ready.points.slash=0;
 assert.equal(legacy.points.slash,12);
 assert.equal(JSON.stringify(legacy),before);
});
test('malformed builds fail before opening/calculating without editing their payload',()=>{
 for(const value of [null,[],7,'',true])assert.throws(()=>prepare(value));
 const damaged={points:['bad'],mastery:9,attributeBuffs:null};
 const prepared=prepare(damaged);
 assert.deepEqual(prepared.points,{slash:0});
 assert.deepEqual(prepared.mastery,{});
 assert.equal(prepared.attributeBuffs.priestSpi,134);
});
test('A/B calls shared read-only preparation instead of calculating incomplete saved data',()=>{
 assert.match(app,/a\.data,b\.data,snap=>previewBaseStats\(prepareSavedBuildSnapshot\(snap\)\)/);
 assert.match(app,/next=prepareSavedBuildSnapshot\(latest\.data\)/);
 assert.match(app,/PandoraBuildComparison\.compactResults\(/);
});

test('opening and comparison use exactly one shared snapshot materializer',()=>{
 const open=app.slice(app.indexOf('function openSavedBuild(b){'),
  app.indexOf('function unsavedBuild(){'));
 assert.match(open,/next=prepareSavedBuildSnapshot\(latest\.data\)/);
 assert.doesNotMatch(open,/const draft=structuredClone\(latest\.data\)/);
 assert.equal((app.match(/function prepareSavedBuildSnapshot\(raw\)/g)||[]).length,1);
});

test('A/B and Open normalize only detached saved equipment snapshots with verified catalog',()=>{
 const verifiedWindow={...window};
 Function('window',readFileSync(new URL('../pandora-studio-equipment-plan.js',import.meta.url),'utf8'))(verifiedWindow);
 const sources={live:true,
  equipment:{13041:{id:13041,slot:'legs',soulslot:1}},
  souls:{103001:{id:103001,slots:['legs']},103002:{id:103002,slots:['legs']}}};
 const verifiedPrepare=Function('fresh','window','catalog',app.slice(start,end)+
  '\nreturn prepareSavedBuildSnapshot;')(defaults,verifiedWindow,sources);
 const original={race:1,job:0,level:45,equipment:{5:{id:13041}},
  souls:{5:[{id:103001},{id:103002}]},soulOwners:{5:'13042'},
  refinements:{'5:13041':5}};
 const serialized=JSON.stringify(original);
 const wrong=verifiedPrepare(original);
 assert.equal(wrong.souls[5],undefined,'Wrong owner must not grant A/B bonuses');
 assert.equal(wrong.soulOwners[5],undefined);
 const legacy={...original,soulOwners:{}};
 assert.equal(verifiedPrepare(legacy).souls[5],undefined,
  'Unowned legacy overflow cannot grant comparison bonuses');
 const tracked={...original,soulOwners:{5:'13041'}};
 const overflow=verifiedPrepare(tracked);
 assert.deepEqual(overflow.souls[5],[{id:103001},{id:103002}],
  'Verified same-item owner retains inactive Soul for future socket expansion');
 const two=verifiedPrepare({...tracked,socketCapacities:{'5:13041':2}});
 assert.equal(two.souls[5].length,2);
 assert.equal(two.socketCapacities['5:13041'],2);
 assert.equal(JSON.stringify(original),serialized,'A/B must not rewrite persisted records');
});
