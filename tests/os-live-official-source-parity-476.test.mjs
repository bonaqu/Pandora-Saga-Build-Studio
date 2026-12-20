import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {REVIEWED_OS_CALCULATORS,verifyReviewedOsCalculator}
 from '../scripts/reviewed-os-calculator.mjs';
import {
 reconcileOfficialGamedata,fetchOfficialGamedata,auditOfficialOsSnapshot,
 OFFICIAL_GAMEDATA_SETS,OFFICIAL_COUNTED_GAMEDATA_SETS,
 OFFICIAL_SOURCE_HOSTS,officialSourceSummaryMarkdown
} from '../scripts/audit-official-os-source.mjs';

test('strict OS fields and units; local formatting and translations never override them',()=>{
 const api={1:{id:1,W:90,desc:'Меч.ПРВ +1.',effects:[{func:'EP_ATTACK_CONST',a:9}]}};
 const local=structuredClone(api);
 local[1].desc='Меч.<br><br>ПРВ +1.';
 const old=JSON.stringify(local),live=JSON.stringify(api);
 const row=reconcileOfficialGamedata('items',api,local);
 assert.equal(row.ok,true);
 assert.equal(row.localExtras.formattedDescriptions,1);
 assert.equal(JSON.stringify(api),live);
 assert.equal(JSON.stringify(local),old);
 const drift=structuredClone(local);
 drift[1].W=91;
 const diff=reconcileOfficialGamedata('items',api,drift);
 assert.equal(diff.ok,false);
 assert.deepEqual(diff.differences.map(x=>x.path),['1.W']);
 const effect=structuredClone(local);
 effect[1].effects[0].a=10;
 assert.equal(reconcileOfficialGamedata('items',api,effect).ok,false);
 const extra=structuredClone(local);
 extra[1].desc='Меч.<br>Неофициальная атака +15.';
 assert.equal(reconcileOfficialGamedata('items',api,extra).ok,false);
});

test('souls, instances and source-file fingerprints have explicit narrowly-scoped exceptions',()=>{
 const soul={101004:{id:101004,desc:'Атака +15.',effects:[{func:'EP_ATTACK_CONST',a:15}]}};
 assert.equal(reconcileOfficialGamedata('souls',soul,{
  101004:{...soul[101004],desc:'Атака +15.<br>'}
 }).ok,true);
 const inst=[{id:1,name:'Instance',level:50}];
 const local=[{...inst[0],blurbRu:'Русский перевод'}];
 assert.equal(reconcileOfficialGamedata('instances',inst,local).ok,true);
 local[0].level=51;
 assert.equal(reconcileOfficialGamedata('instances',inst,local).ok,false);
 const meta={schemaVersion:1,sha:{'skill/skill.csv':'1234567890abcdef'},counts:{skills:571}};
 const ours={schemaVersion:1,counts:{skills:571},curated:{ru:true}};
 const checked=reconcileOfficialGamedata('meta',meta,ours);
 assert.equal(checked.ok,true);
 assert.equal(checked.localExtras.upstreamFileFingerprints,1);
 assert.equal(checked.localExtras.localCuratedMetadata,true);
 assert.equal(reconcileOfficialGamedata('meta',{
  ...meta,counts:{skills:572}
 },ours).ok,false);
 assert.throws(()=>reconcileOfficialGamedata('meta',{counts:{skills:571}},ours),
  /missing file fingerprints/);
});

test('current checked-in meta curated:true is valid and source drift remains strict',()=>{
 const local=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8'));
 assert.equal(local.curated,true,'production catalog uses a boolean provenance flag');
 const official=structuredClone(local);
 delete official.curated;
 official.sha={'skill/skill.csv':'5470e489b52a24aa'};
 const report=reconcileOfficialGamedata('meta',official,local);
 assert.equal(report.ok,true);
 assert.equal(report.localExtras.localCuratedMetadata,true);
 assert.equal(report.localExtras.upstreamFileFingerprints,1);
 const changed=structuredClone(local);
 changed.counts.skills++;
 const drift=reconcileOfficialGamedata('meta',official,changed);
 assert.equal(drift.ok,false);
 assert.deepEqual(drift.differences.map(x=>x.path),['counts.skills']);
 for(const wrong of [false,null,0,'true',[]]){
  const broken=structuredClone(local);
  broken.curated=wrong;
  assert.throws(()=>reconcileOfficialGamedata('meta',official,broken),
   /Invalid local curated metadata/);
 }
});

test('official game files: allowlisted HTTPS GET, no redirects and bounded immutable report',async()=>{
 const source={1:{id:1,name:'Test'}};
 const calls=[];
 const reply={ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(source)};
 const fetched=await fetchOfficialGamedata('skills',{
  fetchImpl:async(url,params)=>{calls.push({url,params});return reply}
 });
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,OFFICIAL_SOURCE_HOSTS[0]+'/gamedata/skills.json');
 assert.equal(calls[0].params.method,'GET');
 assert.equal(calls[0].params.redirect,'manual');
 assert.deepEqual(fetched.data,source);
 assert.match(fetched.sha256,/^[a-f0-9]{64}$/);
 assert.throws(()=>reconcileOfficialGamedata('unknown',{},{}),/Unknown official dataset/);
 await assert.rejects(fetchOfficialGamedata('https://evil.invalid/something'),
  /Unknown official dataset/);
 assert.equal(OFFICIAL_GAMEDATA_SETS.length,17);
});

test('17 datasets classify an unreachable upstream separately from a confirmed data drift',async()=>{
 const wanted=['skills','classes','items'];
 const sources={skills:{1:{id:1}},classes:{W:{id:'W'}},items:{2:{id:2,W:15}}};
 const current={skills:{1:{id:1}},classes:{W:{id:'W'}},items:{2:{id:2,W:16}}};
 const report=await auditOfficialOsSnapshot({
  names:wanted,
  readLocal:async name=>current[name],
  fetchSource:async name=>({url:'https://pandorasaga-os.com/gamedata/'+name+'.json',
   sha256:'a'.repeat(64),data:sources[name]}),
  concurrency:2
 });
 assert.deepEqual(report.summary,{requested:3,matched:2,different:1,unavailable:0});
 assert.deepEqual(report.datasets.map(x=>x.name),wanted);
 assert.equal(report.datasets[2].differences[0].path,'2.W');
 const failed=await auditOfficialOsSnapshot({
  names:['skills'],readLocal:async()=>({}),
  fetchSource:async()=>{const e=new Error('both hosts timed out');e.reasons=[{}];throw e}
 });
 assert.deepEqual(failed.summary,{requested:1,matched:0,different:0,unavailable:1});
 assert.match(report.certainty,/NOT automatically/);
});

test('meta warning drift remains visible and independent from numeric/source mechanics',()=>{
 const source={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:{skills:571},warnings:['unavailable item','old notification','duplicated','duplicated']};
 const local={schemaVersion:1,counts:{skills:571},warnings:['old notification','duplicated','deprecated']};
 const before=JSON.stringify(source),stored=JSON.stringify(local);
 const out=reconcileOfficialGamedata('meta',source,local);
 assert.equal(out.ok,false);
 assert.deepEqual(out.differences.map(x=>x.path),['warnings']);
 assert.deepEqual(out.diagnosticWarnings,{sourceCount:4,storedCount:3,
  added:2,removed:1,orderOnly:false});
 assert.equal(JSON.stringify(source),before);
 assert.equal(JSON.stringify(local),stored);
 const onlyOrder=reconcileOfficialGamedata('meta',
  {...source,warnings:['one','two']},{...local,warnings:['two','one']});
 assert.deepEqual(onlyOrder.diagnosticWarnings,{sourceCount:2,
  storedCount:2,added:0,removed:0,orderOnly:true});
 assert.equal(onlyOrder.ok,false,'reordering source diagnostics is still drift');
});

test('warnings-only source drift has a separate CI signal but does not become an exact match',async()=>{
 const src={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:{skills:571},warnings:['old source note','new source note']};
 const current={schemaVersion:1,counts:{skills:571},warnings:['stale notice']};
 const data={meta:src,skills:{1:{id:1,W:90}}};
 const stored={meta:current,skills:{1:{id:1,W:90}}};
 const report=await auditOfficialOsSnapshot({
  names:['meta','skills'],concurrency:2,
  readLocal:async name=>stored[name],
  fetchSource:async name=>({url:'https://pandorasaga-os.com/gamedata/'+name+'.json',
   sha256:'e'.repeat(64),data:data[name]})
 });
 assert.deepEqual(report.summary,{requested:2,matched:1,different:1,unavailable:0});
 assert.deepEqual(report.signals,{diagnosticOnly:1,sourceValueOrSchemaDrift:0,unavailable:0});
 assert.equal(report.datasets[0].ok,false);
 assert.equal(report.datasets[0].diagnosticOnly,true);
 assert.equal(report.datasets[1].diagnosticOnly,false);
 const md=officialSourceSummaryMarkdown(report);
 assert.match(md,/\| meta \| NOTICE-ONLY \|/);
 assert.match(md,/\| skills \| MATCH \|/);
 assert.match(md,/Diagnostic classification/);
 assert.doesNotMatch(md,/old source note|stale notice/,
  'automated summary keeps private and lengthy note text out of CI output');
});
test('a change in gameplay meta fields is never hidden behind warnings-only status',async()=>{
 const upstream={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:{skills:571},warnings:['a']};
 const local={schemaVersion:1,counts:{skills:572},warnings:['b']};
 const changed=reconcileOfficialGamedata('meta',upstream,local);
 assert.equal(changed.diagnosticOnly,false);
 assert.deepEqual(changed.differences.map(x=>x.path),['counts.skills','warnings[0]']);
 const malformed=reconcileOfficialGamedata('meta',upstream,{...local,warnings:'invalid'});
 assert.equal(malformed.diagnosticOnly,false);
 const report=await auditOfficialOsSnapshot({
  names:['meta'],readLocal:async()=>local,
  fetchSource:async()=>({data:upstream,url:'https://pandorasaga-os.com/gamedata/meta.json'})
 });
 assert.deepEqual(report.signals,{diagnosticOnly:0,sourceValueOrSchemaDrift:1,unavailable:0});
 assert.match(officialSourceSummaryMarkdown(report),/\| meta \| DRIFT \|/);
});
test('source-unavailable stays its own risk even if another dataset has warnings-only drift',async()=>{
 const source={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},warnings:['new']};
 const ours={schemaVersion:1,warnings:['old']};
 const report=await auditOfficialOsSnapshot({
  names:['meta','skills'],readLocal:async name=>name==='meta'?ours:{},
  fetchSource:async name=>{
   if(name==='skills'){const e=Error('timeout');e.reasons=[{}];throw e}
   return {data:source,url:'https://pandorasaga-os.com/gamedata/meta.json'}
  }
 });
 assert.deepEqual(report.signals,{diagnosticOnly:1,sourceValueOrSchemaDrift:0,unavailable:1});
 assert.deepEqual(report.summary,{requested:2,matched:0,different:1,unavailable:1});
 const out=officialSourceSummaryMarkdown(report);
 assert.match(out,/\| skills \| UNAVAILABLE \|/);
});

test('bounded warning diffs cannot conceal a later real gameplay/schema change',()=>{
 const notices=Array.from({length:45},(_,i)=>'message '+i);
 const upstream={schemaVersion:1,
  sha:{'skills.csv':'1234567890abcdef'},warnings:notices,
  zzCombatTable:{strengthBonus:72}};
 const local={schemaVersion:1,
  warnings:notices.map(x=>'changed '+x),
  zzCombatTable:{strengthBonus:80}};
 const mixed=reconcileOfficialGamedata('meta',upstream,local,{maxDifferences:30});
 assert.equal(mixed.differences.length,30,'public diagnostics stay bounded');
 assert.equal(mixed.diagnosticOnly,false,'full metadata proves gameplay/schema change');
 assert.equal(mixed.ok,false);
 const onlyWarnings=reconcileOfficialGamedata('meta',upstream,{
  ...local,zzCombatTable:{strengthBonus:72}
 },{maxDifferences:30});
 assert.equal(onlyWarnings.diagnosticOnly,true,'real warning-only drift remains separate');
 assert.equal(onlyWarnings.ok,false);
});

test('two meta reads detect an upstream revision change during the multi-file audit',async()=>{
 const sourceMeta=sha=>({
  schemaVersion:1,sha:{'skills.csv':sha},counts:{skills:1},warnings:[]
 });
 const local={meta:{schemaVersion:1,counts:{skills:1},warnings:[]},
  skills:{1:{id:1,W:90}}};
 let metaCalls=0;
 const source=await auditOfficialOsSnapshot({
  names:['meta','skills'],readLocal:async name=>local[name],
  fetchSource:async name=>{
   if(name==='meta')return {data:sourceMeta(
    ++metaCalls===1?'1111111111111111':'2222222222222222'
   ),url:'https://pandorasaga-os.com/gamedata/meta.json'};
   return {data:local.skills,url:'https://pandorasaga-os.com/gamedata/skills.json'};
  }
 });
 assert.equal(metaCalls,2);
 assert.equal(source.summary.matched,2,'individual file matches can be provisional');
 assert.equal(source.snapshotConsistency.status,'changed');
 assert.equal(source.signals.sourceChangedDuringAudit,1);
 assert.match(officialSourceSummaryMarkdown(source),/Source snapshot double-read: changed/);
 assert.equal(source.signals.sourceValueOrSchemaDrift,0);
});

test('stable meta double-read and isolated audits preserve historical counters',async()=>{
 const meta={schemaVersion:1,sha:{'skills.csv':'1111111111111111'},
  counts:{skills:1},warnings:[]};
 const local={meta:{schemaVersion:1,counts:{skills:1},warnings:[]},
  skills:{1:{id:1}}};
 const counts={meta:0,skills:0};
 const source=async name=>{
  counts[name]++;
  return {data:name==='meta'?structuredClone(meta):local.skills,
   url:'https://pandorasaga-os.com/gamedata/'+name+'.json'};
 };
 const full=await auditOfficialOsSnapshot({
  names:['meta','skills'],readLocal:async name=>local[name],fetchSource:source
 });
 assert.equal(full.snapshotConsistency.status,'stable');
 assert.deepEqual(full.signals,{diagnosticOnly:0,sourceValueOrSchemaDrift:0,unavailable:0});
 assert.deepEqual(counts,{meta:2,skills:1});
 const subset=await auditOfficialOsSnapshot({
  names:['skills'],readLocal:async()=>local.skills,fetchSource:source
 });
 assert.equal(Object.hasOwn(subset,'snapshotConsistency'),false);
 assert.deepEqual(counts,{meta:2,skills:2},'single-dataset audit must not request meta');
});

test('failed final source metadata verification remains visibly unverified',async()=>{
 const meta={schemaVersion:1,sha:{'skills.csv':'1111111111111111'},warnings:[]};
 const local={meta:{schemaVersion:1,warnings:[]},skills:{1:{id:1}}};
 let calls=0;
 const report=await auditOfficialOsSnapshot({
  names:['meta','skills'],readLocal:async name=>local[name],
  fetchSource:async name=>{
   if(name==='meta'&&++calls===2)throw Error('failed final meta GET');
   return {data:name==='meta'?meta:local.skills,
    url:'https://pandorasaga-os.com/gamedata/'+name+'.json'};
  }
 });
 assert.equal(report.summary.matched,2);
 assert.equal(report.snapshotConsistency.status,'unverified');
 assert.equal(report.snapshotConsistency.reason,'source-meta-postflight-unavailable');
 assert.equal(report.signals.sourceConsistencyUnverified,1);
 assert.match(officialSourceSummaryMarkdown(report),/Source snapshot double-read: unverified/);
});

test('checked-in OS snapshot has complete numeric source counts for all 12 sets',()=>{
 const meta=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8'));
 assert.equal(OFFICIAL_COUNTED_GAMEDATA_SETS.length,12);
 assert.equal(new Set(OFFICIAL_COUNTED_GAMEDATA_SETS).size,12);
 for(const name of OFFICIAL_COUNTED_GAMEDATA_SETS){
  const payload=JSON.parse(readFileSync(
   new URL('../data/os/'+name+'.json',import.meta.url),'utf8'));
  const actual=name==='trades'?payload.trades.length:
   Array.isArray(payload)?payload.length:Object.keys(payload).length;
  assert.ok(Number.isSafeInteger(meta.counts[name]),name+' declared count');
  assert.equal(actual,meta.counts[name],name+' checked-in payload count');
 }
});

test('full source snapshot reconciles all 12 declared counts, including trades envelope',async()=>{
 const source=Object.fromEntries(OFFICIAL_GAMEDATA_SETS.map(name=>[
  name,name==='instances'?[]:name==='trades'?{
   trades:[{id:71}],npcs:{},mapNames:{},limitMeta:{}
  }:{}
 ]));
 const expected=Object.fromEntries(OFFICIAL_COUNTED_GAMEDATA_SETS.map(
  name=>[name,name==='trades'?1:0]));
 source.meta={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:expected,warnings:[]};
 const stored=structuredClone(source);
 delete stored.meta.sha;
 const audit=async(src=source,local=stored,excluded=null)=>
  auditOfficialOsSnapshot({
   names:OFFICIAL_GAMEDATA_SETS,concurrency:3,
   readLocal:async name=>local[name],
   fetchSource:async name=>{
    if(name===excluded){const error=Error('source offline');
     error.reasons=[{host:'source'}];throw error}
    return {data:structuredClone(src[name]),
     url:'https://pandorasaga-os.com/gamedata/'+name+'.json'};
   }
  });
 const before=JSON.stringify(source);
 const initial=await audit();
 assert.deepEqual(initial.summary,{requested:17,matched:17,different:0,unavailable:0});
 assert.deepEqual(initial.sourceCountConsistency,{
  status:'matched',checked:12,declaredSets:12
 });
 assert.deepEqual(initial.signals,{
  diagnosticOnly:0,sourceValueOrSchemaDrift:0,unavailable:0
 });
 const trade=initial.datasets.find(row=>row.name==='trades');
 assert.equal(trade.officialRecords,1,'count trade records, not four envelope keys');
 assert.equal(trade.localRecords,1);
 assert.match(officialSourceSummaryMarkdown(initial),/Source declared record counts: matched \(12\/12/);
 const changed=structuredClone(source),changedStored=structuredClone(stored);
 changed.skills={200:{id:200}};
 changedStored.skills=structuredClone(changed.skills);
 const inconsistent=await audit(changed,changedStored);
 assert.equal(inconsistent.summary.matched,17,
  'local parity cannot certify upstream meta/payload coherence');
 assert.equal(inconsistent.sourceCountConsistency.status,'mismatch');
 assert.deepEqual(inconsistent.sourceCountConsistency.mismatches,[
  {name:'skills',declared:0,observed:1}
 ]);
 assert.equal(inconsistent.signals.sourceCountMismatch,1);
 const missing=structuredClone(source),missingLocal=structuredClone(stored);
 delete missing.meta.counts.skills;
 delete missingLocal.meta.counts.skills;
 const invalid=await audit(missing,missingLocal);
 assert.equal(invalid.summary.matched,17);
 assert.equal(invalid.sourceCountConsistency.status,'mismatch');
 assert.deepEqual(invalid.sourceCountConsistency.mismatches,[
  {name:'skills',reason:'missing-or-invalid-source-meta-count'}
 ]);
 const offline=await audit(source,stored,'skills');
 assert.equal(offline.sourceCountConsistency.status,'unverified');
 assert.deepEqual(offline.sourceCountConsistency.unverified,['skills']);
 assert.equal(offline.signals.sourceCountUnverified,1);
 assert.equal(offline.summary.unavailable,1);
 assert.equal(JSON.stringify(source),before,'source snapshot never mutated');
});

test('partial source checks never claim 12-set metadata count verification',async()=>{
 const meta={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:{skills:99},warnings:[]};
 const report=await auditOfficialOsSnapshot({
  names:['meta','skills'],
  readLocal:async name=>name==='meta'?{
   schemaVersion:1,counts:{skills:99},warnings:[]
  }:{1:{id:1}},
  fetchSource:async name=>({data:name==='meta'?meta:{1:{id:1}},
   url:'https://pandorasaga-os.com/gamedata/'+name+'.json'})
 });
 assert.equal(report.snapshotConsistency.status,'stable');
 assert.equal(Object.hasOwn(report,'sourceCountConsistency'),false);
 assert.equal(report.summary.matched,2);
});

function partialExportAuditFixture(){
 const local=Object.fromEntries(OFFICIAL_GAMEDATA_SETS.map(name=>[name,
  JSON.parse(readFileSync(new URL('../data/os/'+name+'.json',import.meta.url),'utf8'))]));
 const source=structuredClone(local);
 source.meta={baseLocale:'ru',locales:['ru','en'],branchLabels:local.meta.branchLabels};
 source.items={'1':{id:1,name:local.items['1'].name,W:local.items['1'].W}};
 source.skills=Object.fromEntries(Object.entries(source.skills).slice(0,1));
 source.unison={};source.expertise={};
 const calls=new Map();
 const audit=async({unavailable=null,names=OFFICIAL_GAMEDATA_SETS}={})=>
  auditOfficialOsSnapshot({names,readLocal:async name=>local[name],fetchSource:async name=>{
   calls.set(name,(calls.get(name)||0)+1);
   if(name===unavailable)throw Object.assign(Error('Isolated source unavailable'),{reasons:[{}]});
   return {data:source[name],url:'https://pandorasaga-os.com/gamedata/'+name+'.json',
    sha256:'d'.repeat(64)};
  }});
 return {source,local,calls,audit};
}

test('full audit adds semantic partial-export diagnostics without reclassifying strict raw drift',async()=>{
 const {source,local,calls,audit}=partialExportAuditFixture();
 const before=JSON.stringify(source),stored=JSON.stringify(local);
 const report=await audit();
 assert.ok(report.summary.different>0,'Missing source records remain strict raw differences');
 assert.equal(report.sourceCountConsistency.status,'undeclared','An omitted count is not a contradictory value');
 assert.match(report.datasets.find(row=>row.name==='meta').error,/missing file fingerprints/);
 assert.equal(report.datasets.find(row=>row.name==='items').sourceSha256,'d'.repeat(64));
 assert.equal(report.semanticDiagnostics.status,'compared');
 assert.equal(report.semanticDiagnostics.provisional,true,
  'Missing declared counts do not certify a complete coherent source revision');
 assert.match(report.semanticDiagnostics.scope,/omitted records and fields are retained, not revalidated/);
 assert.equal(report.semanticDiagnostics.actualGameplayChanges,0);
 assert.equal(report.semanticDiagnostics.unsupportedCount,0);
 assert.ok(report.semanticDiagnostics.omittedRetained.records>1000);
 assert.ok(report.semanticDiagnostics.omittedRetained.fields>0);
 assert.equal(report.semanticDiagnostics.datasets.length,17);
 assert.deepEqual(report.semanticDiagnostics.emptySourceDatasets.sort(),['expertise','unison']);
 assert.equal(calls.get('meta'),2);
 for(const name of OFFICIAL_GAMEDATA_SETS.filter(name=>name!=='meta'))assert.equal(calls.get(name),2);
 assert.equal(JSON.stringify(source),before);assert.equal(JSON.stringify(local),stored);
 const markdown=officialSourceSummaryMarkdown(report);
 assert.match(markdown,/Semantic current-source comparison: compared/);
 assert.match(markdown,/Supported catalog record\/group changes: 0/);
 assert.match(markdown,/Unresolved source values\/schemas: 0/);
 assert.match(markdown,/DRIFT counts raw representation differences/);
});

test('weapon PEN coverage distinguishes absent rows, missing fields, zero, invalid and changed values',async()=>{
 const {source,local,audit}=partialExportAuditFixture();
 const weapons=Object.values(local.items).filter(item=>item.slot==='weapon');
 const count=weapons.length;
 for(const [id,PEN] of [[51,0],[1482,local.items[1482].PEN+1],[1451,null]])
  source.items[id]={id,PEN};
 const report=await audit();
 assert.deepEqual(report.semanticDiagnostics.weaponPen,{
  weapons:count,localNumeric:count,missingItem:count-4,missingField:1,
  retainedNumeric:count-3,equal:1,different:1,invalid:1
 });
 assert.match(officialSourceSummaryMarkdown(report),/Missing PEN on 1 existing items/);
 const offline=await audit({unavailable:'items'});
 assert.equal(offline.semanticDiagnostics.weaponPen,undefined);
});

test('semantic audit exposes a real supplied value change separately from omitted source coverage',async()=>{
 const {source,audit}=partialExportAuditFixture();
 source.items['1'].W++;
 const report=await audit();
 assert.equal(report.semanticDiagnostics.status,'compared');
 assert.equal(report.semanticDiagnostics.actualGameplayChanges,1);
 assert.equal(report.semanticDiagnostics.unsupportedCount,0);
 assert.equal(report.semanticDiagnostics.datasets.find(row=>row.name==='items').actualGameplayChanges,1);
 assert.ok(report.semanticDiagnostics.omittedRetained.records>1000);
 assert.ok(report.datasets.find(row=>row.name==='items').differences.some(row=>row.path==='1.W'));
});

test('unsupported and unavailable source values never become a fully compared semantic zero',async()=>{
 const {source,audit}=partialExportAuditFixture();
 source.items['1'].W={raw:100};
 const unresolved=await audit();
 assert.equal(unresolved.semanticDiagnostics.status,'requires-review');
 assert.equal(unresolved.semanticDiagnostics.actualGameplayChanges,0);
 assert.ok(unresolved.semanticDiagnostics.unsupportedCount>0);
 assert.match(officialSourceSummaryMarkdown(unresolved),/Semantic current-source comparison: requires-review/);
 const offline=await audit({unavailable:'skills'});
 assert.equal(offline.summary.unavailable,1);
 assert.equal(offline.semanticDiagnostics.status,'unavailable');
 assert.equal(offline.semanticDiagnostics.actualGameplayChanges,null);
 assert.equal(offline.semanticDiagnostics.unsupportedCount,null);
 assert.deepEqual(offline.semanticDiagnostics.missingDatasets,['skills']);
 const subset=await audit({names:['items']});
 assert.equal(Object.hasOwn(subset,'semanticDiagnostics'),false,
  'Subset audits keep isolated semantics and do not claim a whole-catalog comparison');
});

test('semantic zero cannot turn strict CLI raw drift into success; observe keeps its existing exit',()=>{
 const {source}=partialExportAuditFixture();
 const directory=mkdtempSync(join(tmpdir(),'pandora-semantic-audit-'));
 try{
  writeFileSync(join(directory,'source.json'),JSON.stringify(source));
  const preload=join(directory,'source-fetch.mjs');
  writeFileSync(preload,`import {readFileSync} from 'node:fs';
const source=JSON.parse(readFileSync(new URL('./source.json',import.meta.url),'utf8'));
globalThis.fetch=async (input,options)=>{
 const url=new URL(input),name=url.pathname.replace(/^\\/gamedata\\//,'').replace(/\\.json$/,'');
 if(url.protocol!=='https:'||!['pandorasaga-os.com','www.pandorasaga-os.com'].includes(url.hostname)||
   options.method!=='GET'||!Object.hasOwn(source,name))throw Error('Unexpected fixture request');
 return new Response(JSON.stringify(source[name]),{headers:{'content-type':'application/json'}});
};
`);
  for(const [flag,expectedExit] of [['--all',1],['--observe',0]]){
   const run=spawnSync(process.execPath,['--import',preload,
    fileURLToPath(new URL('../scripts/audit-official-os-source.mjs',import.meta.url)),flag],
    {encoding:'utf8',timeout:20000,maxBuffer:2*1024*1024,
     env:{...process.env,GITHUB_STEP_SUMMARY:''}});
   assert.equal(run.error,undefined,flag);
   assert.equal(run.status,expectedExit,flag+' retains its prior exit contract: '+run.stderr);
   const report=JSON.parse(run.stdout.slice(0,run.stdout.indexOf('\n::')));
   assert.equal(report.semanticDiagnostics.actualGameplayChanges,0);
   assert.ok(report.summary.different>0);
   assert.equal(report.sourceCountConsistency.status,'undeclared');
   assert.equal(report.signals.sourceCountUndeclared,12);
   assert.equal(report.signals.sourceCountMismatch,undefined);
   assert.match(run.stdout,/::warning::Source metadata record counts/);
  }
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('same-length edited notice text also stays diagnostic-only, never an unknown gameplay drift',()=>{
 const upstream={schemaVersion:1,sha:{'skills.csv':'1234567890abcdef'},
  counts:{skills:571},warnings:['old source note','unchanged']};
 const stored={schemaVersion:1,counts:{skills:571},warnings:['new source note','unchanged']};
 const report=reconcileOfficialGamedata('meta',upstream,stored);
 assert.equal(report.ok,false);
 assert.equal(report.diagnosticOnly,true);
 assert.deepEqual(report.differences.map(x=>x.path),['warnings[0]']);
 assert.deepEqual(report.diagnosticWarnings,{
  sourceCount:2,storedCount:2,added:1,removed:1,orderOnly:false
 });
});

test('offline calculator audits preserve historical provenance and reject unknown bytes',()=>{
 assert.deepEqual(REVIEWED_OS_CALCULATORS.map(entry=>[entry.sha256,entry.bytes]),[
  ['1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455',39952],
  ['064a0d7815683e701a3e2c8f75493f1cbab177926b660e2f2096eaf2928b6785',39952]
 ]);
 assert.ok(Object.isFrozen(REVIEWED_OS_CALCULATORS));
 assert.ok(REVIEWED_OS_CALCULATORS.every(Object.isFrozen));
 for(const bytes of [Buffer.alloc(0),Buffer.alloc(39952),
  Buffer.from('<html>upstream fallback</html>'),
  Buffer.from('const y={};throw Error("UNREVIEWED_SOURCE_EXECUTED");function Fe(){}')])
  assert.throws(()=>verifyReviewedOsCalculator(bytes),/Unreviewed OS asset/);
 for(const value of [null,undefined,{},[],39952,'reviewed filename'])
  assert.throws(()=>verifyReviewedOsCalculator(value),/Expected original OS asset bytes/);
});

test('all four offline CLIs reject a familiar filename and matching length before executing source',()=>{
 const directory=mkdtempSync(join(tmpdir(),'pandora-source-gate-'));
 try{
  const file=join(directory,'BuildCalculator-Bfkk3FEf.js');
  const source='const y={};throw Error("UNREVIEWED_SOURCE_EXECUTED");function Fe(){}';
  writeFileSync(file,source.padEnd(39952,' '));
  for(const name of ['audit-os-physical-attack-1096.mjs',
   'audit-os-physical-gems-1097.mjs','audit-os-aura-rounding-1099.mjs',
   'audit-os-magical-gems-1101.mjs']){
   const run=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/'+name,import.meta.url)),
    '--source',file],{encoding:'utf8',timeout:10000});
   assert.equal(run.error,undefined,name);
   assert.equal(run.status,1,name);
   assert.match(run.stderr,/Unreviewed OS asset: SHA-256 or length does not match/,name);
   assert.doesNotMatch(run.stderr,/UNREVIEWED_SOURCE_EXECUTED/,name);
   assert.equal(run.stdout,'',name+' must not print an audit for rejected source bytes');
  }
 }finally{rmSync(directory,{recursive:true,force:true});}
});

test('stable metadata cannot hide a changing compact payload between two full reads',async()=>{
 const {source,local}=partialExportAuditFixture();
 let calls=0;
 const report=await auditOfficialOsSnapshot({readLocal:name=>local[name],fetchSource:async name=>{
  const data=structuredClone(source[name]);
  if(name==='items'&&++calls===2)data['1'].W++;
  return {data};
 }});
 assert.equal(report.snapshotConsistency.status,'changed');
 assert.deepEqual(report.snapshotConsistency.changed,['items']);
 assert.equal(report.semanticDiagnostics.provisional,true);
 assert.equal(report.signals.sourceChangedDuringAudit,1);
});
