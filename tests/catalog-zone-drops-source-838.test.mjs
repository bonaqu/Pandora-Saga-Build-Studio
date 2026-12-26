import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=x=>readFileSync(new URL('../'+x,import.meta.url),'utf8'),host={};
for(const x of ['pandora-os-character-calculator.js',
 'pandora-studio-attribute-progression.js','pandora-studio-skill-progression.js',
 'pandora-studio-catalog-safety.js','pandora-os-catalog-review.js'])vm.runInNewContext(read(x),{window:host});
const safety=host.PandoraCatalogSafety,load=n=>JSON.parse(read('data/os/'+n+'.json'));
const base={tables:load('tables'),classes:load('classes'),skills:load('skills'),
 items:load('items'),maps:load('maps'),monsters:load('monsters')};
const change=fn=>{const after={...base,tables:structuredClone(base.tables)};
 fn(after.tables.zoneDrops);return {after,report:safety.compatibility(base,after)};};
test('whole source contains 12 zones / 337 rules / 1143 item links with no broken refs',()=>{
 const zones=base.tables.zoneDrops;
 assert.equal(zones.length,12);
 assert.equal(zones.reduce((sum,z)=>sum+z.rows.length,0),337);
 assert.equal(zones.reduce((sum,z)=>sum+z.rows.reduce((n,row)=>n+row.items.length,0),0),1143);
 const check=safety.sourceGraphIntegrity(base,base);
 assert.equal(check.ok,true);
 assert.equal(check.newBroken,0);
 assert.equal(check.historical,4);
});
test('two zone-wide hooks have no monster ID and remain valid source data',()=>{
 const rows=base.tables.zoneDrops.flatMap(z=>z.rows);
 const zoneWide=rows.filter(r=>r.kind==='hook'&&!Object.hasOwn(r,'mob'));
 assert.equal(zoneWide.length,2);
 const {after,report}=change(zones=>{
  for(const zone of zones)for(const row of zone.rows)
   if(row.kind==='hook'&&!Object.hasOwn(row,'mob'))row.base+=0.01;
 });
 assert.equal(report.entries[0].kind,'sourceOnly');
 assert.equal(report.entries[0].contract,'table.zone-drop-parameters');
 assert.equal(safety.sourceGraphIntegrity(base,after).ok,true);
});
test('all 337 source-only rule weight updates preserve original identities',()=>{
 const prev=JSON.stringify(base);
 const {after,report}=change(zones=>{
  for(const z of zones)for(const r of z.rows)r.base+=r.base===100?-0.01:0.01;
 });
 assert.equal(report.entries.length,1);
 assert.equal(report.entries[0].kind,'sourceOnly');
 assert.equal(report.entries[0].contract,'table.zone-drop-parameters');
 assert.match(report.entries[0].title,/Добыча на картах/);
 assert.equal(report.totals.needsReview,0);
 assert.equal(safety.sourceGraphIntegrity(base,after).ok,true);
 assert.equal(JSON.stringify(base),prev);
});
test('party weight and safe item amount ranges remain source-only',()=>{
 const {after,report}=change(zones=>{
  zones[0].rows[0].perMember=0.5;
  zones[0].rows[0].items[0].hi=2;
 });
 assert.equal(report.entries[0].kind,'sourceOnly');
 assert.equal(report.entries[0].contract,'table.zone-drop-parameters');
 assert.equal(safety.sourceGraphIntegrity(base,after).ok,true);
});
test('new/missing zone references fail the independent D1 graph',()=>{
 const badMap=change(zones=>{zones[0].map=99999999;});
 let graph=safety.sourceGraphIntegrity(base,badMap.after);
 assert.equal(graph.ok,false);
 assert.ok(graph.samples.some(x=>x.kind==='zoneDrop'&&x.field==='map'));
 const badMob=change(zones=>{
  const hook=zones.flatMap(z=>z.rows).find(row=>row.kind==='hook');
  hook.mob=99999999;
 });
 graph=safety.sourceGraphIntegrity(base,badMob.after);
 assert.equal(graph.ok,false);
 assert.ok(graph.samples.some(x=>x.kind==='zoneDrop'&&x.field==='monster'));
 const badItem=change(zones=>{zones[0].rows[0].items[0].i=99999999;});
 graph=safety.sourceGraphIntegrity(base,badItem.after);
 assert.equal(graph.ok,false);
 assert.ok(graph.samples.some(x=>x.kind==='zoneDrop'&&x.field==='item'));
 for(const {report} of [badMap,badMob,badItem])
  assert.equal(report.entries[0].kind,'needsReview');
});
test('new kinds, slot mechanics, wrong shape and bad weights stay needsReview',()=>{
 for(const fn of [
  zones=>{zones[0].rows[0].base=101;},
  zones=>{zones[0].rows[0].base='0.3';},
  zones=>{zones[0].rows[0].perMember=-1;},
  zones=>{zones[0].rows[0].kind='unknown';},
  zones=>{zones[0].rows.push(structuredClone(zones[0].rows[0]));},
  zones=>{zones[0].rows[0].items[0].lo=2;},
  zones=>{zones[0].rows[0].items[0].hi='2';},
  zones=>{zones[0].rows[0].items[0].future=1;},
  zones=>{zones[0].rows[0].items[0].i=42;}
 ]){
  const row=change(fn).report.entries[0];
  assert.equal(row.kind,'needsReview');
  assert.equal(row.contract,undefined);
 }
 const slotChange=change(zones=>{
  const row=zones.flatMap(z=>z.rows).flatMap(r=>r.items).find(i=>i.slotN);
  row.slotN++;
 });
 assert.equal(slotChange.report.entries[0].kind,'needsReview');
});
test('zone-drop source change can combine with physical forge and XP data-only updates',()=>{
 const a={...base,tables:structuredClone(base.tables)};
 a.tables.zoneDrops[0].rows[0].base+=0.01;
 a.tables.exp[45].expReq+=1;
 a.tables.weaponPlus['2'].flat+=1;
 const audit=safety.compatibility(base,a);
 assert.equal(audit.totals.verified,1);
 assert.equal(audit.totals.sourceOnly,2);
 assert.equal(audit.totals.needsReview,0);
 assert.ok(audit.entries.some(x=>x.contract==='table.zone-drop-parameters'));
 assert.equal(safety.sourceGraphIntegrity(base,a).ok,true);
});

test('an existing alternative monster ID is valid structurally but NOT a proven same loot rule',()=>{
 const candidate=Object.keys(base.monsters).map(Number);
 const hook=base.tables.zoneDrops.flatMap(zone=>zone.rows)
  .find(row=>row.kind==='hook'&&Number.isSafeInteger(row.mob));
 assert.ok(hook);
 const other=candidate.find(id=>id!==hook.mob);
 assert.ok(other);
 const {after,report}=change(zones=>{
  zones.flatMap(zone=>zone.rows)
   .find(row=>row.kind==='hook'&&row.mob===hook.mob).mob=other;
 });
 assert.equal(report.entries[0].kind,'needsReview');
 assert.equal(report.entries[0].contract,undefined);
 assert.equal(safety.sourceGraphIntegrity(base,after).ok,true,
  'a resolvable relation is not evidence of unchanged loot semantics');
});

const review=host.PandoraOSCatalogReview;
const zoneSource=zones=>({meta:{},'strings.en':{locale:'en'},tables:{zoneDrops:zones}});
const zoneFiles=['tables','strings.en','meta'];
const project=(left,right)=>review.prepareCurrentSource(
 {...base,...zoneSource(left)},zoneSource(right),zoneFiles);

test('current-site review matches the four winter maps, including every repeated snowflake roll, exactly once',()=>{
 const incoming=base.tables.zoneDrops,previous=structuredClone(incoming);
 const added=new Map([[2002002,4],[2003002,4],[2004002,4],[4002001,20]]);
 for(const [map,count] of added){
  const rules=previous.find(zone=>zone.map===map).rows.splice(-count);
  if(map===4002001){
   for(const mob of [43104,43105]){
    const copies=rules.filter(row=>row.mob===mob);
    assert.equal(copies.length,10);
    assert.ok(copies.every(row=>row.kind==='hook'&&row.base===10&&row.perMember===12.857142857142858&&
     row.items.length===1&&row.items[0].i===300006));
   }
  }else for(const mob of [43207,43210]){
   const rolls=rules.filter(row=>row.mob===mob);
   assert.equal(rolls.length,2);
   assert.ok(rolls.some(row=>row.items[0].i===80591&&row.base===100&&row.perMember===0));
   assert.ok(rolls.some(row=>row.items[0].i===300006&&row.base===10&&row.perMember===10));
  }
 }
 const {snapshot,coverage}=project(previous,incoming);
 assert.equal(coverage.unsupported.length,0);
 assert.equal(coverage.datasets.tables.supportedChanges,1);
 assert.deepEqual(structuredClone(snapshot.tables.zoneDrops),incoming);
 assert.equal(coverage.zoneDrops.reduce((s,d)=>s+d.matched,0),305);
 assert.deepEqual(Array.from(coverage.zoneDrops.filter(d=>d.status==='changed'),d=>[d.map,d.added]),[...added]);
 for(const d of coverage.zoneDrops){
  assert.equal(d.diff.length,d.added);
  assert.ok(d.diff.every(row=>row.before===null&&row.after.kind==='hook'));
 }
 const before={...base,...zoneSource(previous)},chosen=new Set([review.id('tables','@dataset')]);
 const rejected=review.compose(before,snapshot,new Set(),zoneFiles);
 assert.deepEqual(structuredClone(rejected.tables.zoneDrops),previous);
 const accepted=review.compose(before,snapshot,chosen,zoneFiles);
 review.auditSelection(before,snapshot,accepted,chosen,zoneFiles);
 assert.deepEqual(structuredClone(accepted.tables.zoneDrops),incoming);
 const candidate={...base,tables:accepted.tables};
 assert.ok(safety.sourceGraphIntegrity(before,candidate).ok);
 const report=safety.compatibility(before,candidate);
 assert.equal(report.requiresMechanicReview,true);
 assert.match(report.entries[0].title,/Добыча на картах · проверь условия и состав наград/);
 assert.equal(project(accepted.tables.zoneDrops,incoming).coverage.datasets.tables.supportedChanges,0);
});

test('projected zone rules retain omitted maps, preserve real duplicate rolls and ignore a reorder',()=>{
 const previous=structuredClone(base.tables.zoneDrops),raw=structuredClone(previous).reverse();
 for(const zone of raw){zone.rows.reverse();for(const row of zone.rows)row.items.reverse()}
 const reordered=project(previous,raw);
 assert.deepEqual(structuredClone(reordered.snapshot.tables.zoneDrops),previous);
 assert.equal(reordered.coverage.datasets.tables.supportedChanges,0);
 const winter=previous.find(zone=>zone.map===4002001);
 const {snapshot,coverage}=project(previous,[{map:4002001,rows:[winter.rows.at(-1)]}]);
 assert.equal(coverage.zoneDrops.find(d=>d.map===4002001).retained,21);
 assert.equal(coverage.retainedRecords,336);
 assert.deepEqual(structuredClone(snapshot.tables.zoneDrops),previous);
 const changed=structuredClone(winter);
 changed.rows.at(-1).base=15;
 changed.rows.reverse();
 const edit=project([winter],[changed]);
 assert.equal(edit.coverage.zoneDrops[0].changed,1);
 assert.equal(edit.coverage.zoneDrops[0].matched,21);
 assert.equal(edit.coverage.zoneDrops[0].added,0);
 assert.equal(edit.snapshot.tables.zoneDrops[0].rows.filter(row=>row.base===15).length,1);
 assert.equal(winter.rows.at(-1).base,10,'the original snapshot is immutable');
});

test('new zones and referenced records from the same projection work even with tables first',()=>{
 const old=zoneSource([]),next=zoneSource([{map:9,rows:[
  {kind:'hook',mob:2,base:0,perMember:0,items:[{i:1,lo:0,hi:0}]}
 ]}]);
 Object.assign(old,{maps:{},items:{},monsters:{}});
 Object.assign(next,{maps:{9:{name:'Map',mobs:[2]}},items:{1:base.items[1]},
  monsters:{2:{...base.monsters[600],id:2}}});
 const {snapshot,coverage}=review.prepareCurrentSource(old,next,[...zoneFiles,'maps','items','monsters']);
 assert.equal(coverage.unsupported.length,0);
 assert.equal(coverage.zoneDrops[0].status,'added');
 assert.deepEqual(structuredClone(snapshot.tables),next.tables);
});

test('invalid or ambiguous map rules stay out of the accepted subset without hiding valid map updates',()=>{
 const prior=structuredClone(base.tables.zoneDrops.slice(0,2));
 for(const invalid of [
  z=>{z.rows[0].base=101},z=>{z.rows[0].perMember=null},z=>{z.rows[0].future=1},
  z=>{z.rows[0].items[0].i=99999999},z=>{z.rows[0].items[0].slotP=30},
  z=>{z.rows[0].items[0].hi=-1},z=>{z.rows[0].mob=43210},
  z=>{z.rows[0].kind='hook';z.rows[0].mob=99999999},z=>{z.rows='broken'}
 ]){
  const raw=structuredClone(prior);
  invalid(raw[0]);raw[1].rows[0].base=25;
  const {coverage,snapshot}=project(prior,raw);
  assert.equal(coverage.zoneDrops[0].status,'skipped');
  assert.equal(coverage.unsupported.length,1);
  assert.deepEqual(structuredClone(snapshot.tables.zoneDrops),[prior[0],raw[1]]);
 }
 const repeated=structuredClone(prior[0]);
 repeated.rows.push({...repeated.rows[0],base:33});
 const edit=structuredClone(repeated);edit.rows.shift();edit.rows.at(-1).base=45;
 const result=project([repeated],[edit]);
 assert.equal(result.coverage.unsupported[0].reason,'ambiguous-zone-rule');
 assert.deepEqual(structuredClone(result.snapshot.tables.zoneDrops),[repeated]);
 assert.throws(()=>project(prior,[prior[0],prior[0]]),/duplicate/);
});

test('a partial pool never creates an extra roll or drops an existing slot variant',()=>{
 const trigger={kind:'hook',mob:43210,base:10,perMember:0};
 const prior=[{map:2002002,rows:[{...trigger,items:[
  {i:80591,lo:0,hi:0,slotN:2,slotP:50},{i:300006,lo:0,hi:0}
 ]}]}];
 for(const items of [
  [{i:80591,lo:0,hi:0,slotN:2,slotP:50}],
  [{i:80591,lo:0,hi:0},{i:300006,lo:0,hi:0,slotN:2,slotP:50}]
 ]){
  const result=project(prior,[{map:2002002,rows:[{...trigger,items}]}]);
  assert.equal(result.coverage.unsupported[0].reason,'ambiguous-zone-rule');
  assert.deepEqual(structuredClone(result.snapshot.tables.zoneDrops),prior);
 }
});

test('current-site review preserves verified map translations, stat bonuses and real upstream edits',()=>{
 const en=load('strings.en');
 assert.equal(base.maps[4002001].name,'Земли Крампуса');
 assert.equal(en.maps[4002001].n,'Krampus Grounds');
 assert.equal(en.maps[4001003].n,'Pumpkin King’s Domain');
 assert.equal(en.items[51060].n,'Halloween Chest');
 assert.match(en.items[51060].d,/<item 80100>/);
 for(const id of Object.keys(base.maps))assert.ok(en.maps[id]?.n);
 for(const id of Object.keys(base.items))assert.ok(en.items[id]?.n);
 for(const group of ['items','souls','skills'])for(const row of Object.values(en[group]))
  assert.doesNotMatch(row.d||'',/\b(?:SPI|Spi|Sta|VIT)\b(?=\s*[+-]\d)/);
 assert.match(en.skills[320012001].d,/Strength, Agility, and Intellect/);
 assert.match(base.skills[320012001].desc,/проворность/);
 assert.equal(en.items[11212].d.match(/INT \+1/g).length,2,'one base and one conditional bonus');
 const files=['maps','skills','strings.en','meta'];
 const old={meta:{},maps:base.maps,skills:base.skills,'strings.en':en};
 const raw={meta:{},maps:{4002001:{name:'Krampus Grounds (preview)'}},
  skills:{320012001:{desc:'Увеличивает силу, проворство и интеллект цели.'}},
  'strings.en':{locale:'en',items:{11214:{d:en.items[11214].d.replace('SPR','Spi').replace('STA','Sta')}},
   skills:{320012001:{d:en.skills[320012001].d.replace('Intellect','Intelligence')}}}};
 const input=structuredClone(raw);
 const {snapshot,coverage}=review.prepareCurrentSource(old,raw,files);
 assert.deepEqual(raw,input);
 for(const dataset of files.slice(0,-1)){
  assert.equal(coverage.datasets[dataset].supportedChanges,0);
  assert.ok(review.strictEqual(snapshot[dataset],old[dataset]));
 }
 raw.maps[4002001].name='Новое название';
 raw['strings.en'].items[11214].d='Story about SPI.<br>SPI +3, STA +2';
 const updated=review.prepareCurrentSource(old,raw,files).snapshot;
 assert.equal(updated.maps[4002001].name,'Новое название');
 assert.equal(updated['strings.en'].items[11214].d,'Story about SPI.<br>SPR +3, STA +2');
});
