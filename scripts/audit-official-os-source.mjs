#!/usr/bin/env node
// #476: exact live source-value parity; HTML breaks and local translations
// are deliberately kept separate from upstream numeric/mechanical fields.
// No SQL, worker credentials, login or HTTP writes.
import {readFileSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';

export const OFFICIAL_GAMEDATA_SETS=Object.freeze([
 'meta','classes','skills','items','souls','monsters','drops','maps',
 'instances','racialPassives','itemForth','unison','trades','tables',
 'expertise','chests','strings.en'
]);
export const OFFICIAL_SOURCE_HOSTS=Object.freeze([
 'https://pandorasaga-os.com','https://www.pandorasaga-os.com'
]);
const safeSets=new Set(OFFICIAL_GAMEDATA_SETS);
const stripOnlyBreaks=text=>text.replace(/<br\s*\/?>/gi,'');
const asObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const count=data=>Array.isArray(data)?data.length:Object.keys(data).length;
// The metadata declares sizes for these 12 exported record collections.
// Some JSON files are envelopes rather than flat maps (notably trades).
export const OFFICIAL_COUNTED_GAMEDATA_SETS=Object.freeze([
 'items','skills','monsters','drops','maps','instances','classes',
 'souls','racialPassives','itemForth','unison','trades'
]);
const countableSets=new Set(OFFICIAL_COUNTED_GAMEDATA_SETS);
const sourceRecordCount=(name,data)=>
 name==='trades'?(Array.isArray(data?.trades)?data.trades.length:null):
 (Array.isArray(data)||asObject(data))?count(data):null;
const deepCopy=value=>structuredClone(value);
let currentSourceReview;

// Compare by existing weapon ID, even when the response omits slot itself.
// The merged snapshot is only a retention check, never the source of a match.
function weaponPenCoverage(local,source,merged){
 const valid=value=>Number.isSafeInteger(value)&&value>=0;
 const counts={weapons:0,localNumeric:0,missingItem:0,missingField:0,
  retainedNumeric:0,equal:0,different:0,invalid:0};
 for(const [id,item] of Object.entries(local)){
  if(item?.slot!=='weapon')continue;
  counts.weapons++;
  if(valid(item.PEN))counts.localNumeric++;
  if(!Object.hasOwn(source,id))counts.missingItem++;
  else if(!asObject(source[id])||String(source[id].id??id)!==id){counts.invalid++;continue}
  else if(!Object.hasOwn(source[id],'PEN'))counts.missingField++;
  else{
   const pen=source[id].PEN;
   if(!valid(pen))counts.invalid++;
   else if(pen===item.PEN)counts.equal++;
   else counts.different++;
   continue;
  }
  if(valid(item.PEN)&&merged[id]?.PEN===item.PEN)counts.retainedNumeric++;
 }
 return counts;
}

// Additive diagnostics use the same partial-export adapter as the owner UI.
// They never replace strict file parity, checksums, coherence checks or exits.
export function summarizeOfficialSourceSemantics(official,local){
 const unavailable=(reason,details={})=>({status:'unavailable',reason,
  actualGameplayChanges:null,omittedRetained:null,unsupportedCount:null,...details});
 const missingDatasets=OFFICIAL_GAMEDATA_SETS.filter(name=>
  !asObject(official)||!Object.hasOwn(official,name)||
  !asObject(local)||!Object.hasOwn(local,name));
 if(missingDatasets.length)return unavailable('incomplete-datasets',{missingDatasets});
 try{
  if(!currentSourceReview){
   const host={};
   runInNewContext(readFileSync(new URL('../pandora-os-catalog-review.js',import.meta.url),'utf8'),
    {window:host},{filename:'pandora-os-catalog-review.js',timeout:1000});
   currentSourceReview=host.PandoraOSCatalogReview;
  }
  const {coverage,snapshot}=currentSourceReview.prepareCurrentSource(local,official,[...OFFICIAL_GAMEDATA_SETS]);
  const datasets=OFFICIAL_GAMEDATA_SETS.map(name=>{
   const row=coverage.datasets[name];
   return {name,actualGameplayChanges:row.supportedChanges,
    omittedRetained:{records:row.retainedRecords,fields:row.retainedFields},
    unsupportedCount:row.unsupported.length};
  });
  return {status:coverage.requiresReview?'requires-review':'compared',
   scope:'compatible supplied values only; omitted records and fields are retained, not revalidated',
   // Like the owner review, this counts changed catalog records / atomic
   // groups, including text; it is not a count of numeric balance changes.
   changeUnit:'supported catalog records or atomic groups, including text',
   actualGameplayChanges:datasets.reduce((total,row)=>total+row.actualGameplayChanges,0),
   omittedRetained:{records:coverage.retainedRecords,fields:coverage.retainedFields},
   matchedCompactSummaries:coverage.matchedSummaries,
   weaponPen:weaponPenCoverage(local.items,official.items,snapshot.items),
   unsupportedCount:coverage.unsupported.length,
   emptySourceDatasets:[...coverage.emptyDatasets],datasets};
 }catch(error){
  return unavailable('source-schema-not-compared',{
   error:String(error?.message||error).slice(0,180)});
 }
}

export function reconcileOfficialGamedata(name,official,local,{maxDifferences=30}={}){
 if(!safeSets.has(name))throw Error('Unknown official dataset '+String(name));
 if(!(asObject(official)||name==='instances'&&Array.isArray(official))||
  !(asObject(local)||name==='instances'&&Array.isArray(local)))
  throw Error('Expected official/local JSON data for '+name);
 if(!Number.isSafeInteger(maxDifferences)||maxDifferences<1||maxDifferences>100)
  throw Error('Invalid difference report limit');
 const source=deepCopy(official),snapshot=deepCopy(local);
 const localExtras={formattedDescriptions:0,translatedInstanceBlurbs:0,
  localCuratedMetadata:false,upstreamFileFingerprints:0};
 if(name==='meta'){
  if(!asObject(source.sha)||Object.values(source.sha).some(v=>
   typeof v!=='string'||!/^[0-9a-f]{16}$/i.test(v)))
   throw Error('Official OS metadata missing file fingerprints');
  localExtras.upstreamFileFingerprints=Object.keys(source.sha).length;
  delete source.sha;
  if(Object.hasOwn(snapshot,'curated')){
   // The shipped Build Studio source marks editorial provenance with
   // curated:true; older metadata may carry a detailed curated object.
   // Neither variant is an upstream OS game parameter.
   if(snapshot.curated!==true&&!asObject(snapshot.curated))
    throw Error('Invalid local curated metadata');
   localExtras.localCuratedMetadata=true;
   delete snapshot.curated;
  }
 }
 if(name==='instances'){
  if(!Array.isArray(source)||!Array.isArray(snapshot))throw Error('Expected OS instances array');
  for(const entry of snapshot){
   if(Object.hasOwn(entry,'blurbRu')){
    if(typeof entry.blurbRu!=='string'||!entry.blurbRu.trim())
     throw Error('Invalid curated Russian instance blurb');
    delete entry.blurbRu;
    localExtras.translatedInstanceBlurbs++;
   }
  }
 }
 if(name==='items'||name==='souls'){
  for(const [id,entry] of Object.entries(snapshot)){
   const current=source[id];
   if(!asObject(entry)||!asObject(current))continue;
   if(typeof entry.desc!=='string'||typeof current.desc!=='string')continue;
   if(entry.desc!==current.desc&&stripOnlyBreaks(entry.desc)===current.desc){
    entry.desc=current.desc;
    localExtras.formattedDescriptions++;
   }
  }
 }
 // Display the operational difference without mistaking diagnostics for
 // an attack/defense/skill coefficient. Repeated notices remain distinct.
 let diagnosticWarnings=null;
 if(name==='meta'&&Array.isArray(official.warnings)&&
    Array.isArray(local.warnings)&&
    [...official.warnings,...local.warnings].every(x=>typeof x==='string')){
  const counts=values=>{
   const map=new Map();
   for(const v of values)map.set(v,(map.get(v)||0)+1);
   return map;
  };
  const expected=counts(official.warnings),cached=counts(local.warnings);
  const added=[...expected].reduce((n,[v,c])=>n+Math.max(0,c-(cached.get(v)||0)),0);
  const removed=[...cached].reduce((n,[v,c])=>n+Math.max(0,c-(expected.get(v)||0)),0);
  diagnosticWarnings={sourceCount:official.warnings.length,
   storedCount:local.warnings.length,added,removed,
   orderOnly:added===0&&removed===0&&
    !isDeepStrictEqual(official.warnings,local.warnings)};
 }
 const differences=[];
 const same=(a,b,path)=>{
  if(isDeepStrictEqual(a,b))return;
  if(differences.length>=maxDifferences)return;
  if(Array.isArray(a)||Array.isArray(b)){
   if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length){
    differences.push({path,kind:'array-length-or-type'});return;
   }
   for(let i=0;i<a.length;i++)same(a[i],b[i],path+'['+i+']');
  }else if(asObject(a)&&asObject(b)){
   for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()){
    if(differences.length>=maxDifferences)break;
    if(!Object.hasOwn(a,k)||!Object.hasOwn(b,k))
     differences.push({path:path?path+'.'+k:k,
      kind:!Object.hasOwn(a,k)?'only-in-local':'only-in-source'});
    else same(a[k],b[k],path?path+'.'+k:k);
   }
  }else differences.push({path,kind:'changed-value',
   officialType:typeof a,localType:typeof b});
 };
 same(source,snapshot,'');
 // A single, known metadata warning-list difference is operational drift,
 // not evidence that the exported class/skill/item formulas changed. A
 // malformed warning list or ANY other path is never downgraded.
 // Diagnostic-only classification must use the FULL compared object.
 // The path inventory above is intentionally bounded; after 30 different
 // warnings it could otherwise hide a real field change sorted later.
 const withoutWarnings=value=>{
  const {warnings:_ignored,...rest}=value;
  return rest;
 };
 const diagnosticOnly=name==='meta'&&diagnosticWarnings!==null&&
  differences.length>0&&
  isDeepStrictEqual(withoutWarnings(source),withoutWarnings(snapshot));
 return {name,ok:differences.length===0,diagnosticOnly,
  officialRecords:sourceRecordCount(name,official),
  localRecords:sourceRecordCount(name,local),
  localExtras,...(diagnosticWarnings?{diagnosticWarnings}:{}),
  differences,confidence:'exact-original-fields-only',
  note:'Source fields must match exactly; only local HTML <br>, curated metadata and RU instance blurbs are allowed'};
}

export async function fetchOfficialGamedata(name,{fetchImpl=fetch,timeoutMs=12000}={}){
 if(!safeSets.has(name))throw Error('Unknown official dataset '+String(name));
 if(typeof fetchImpl!=='function'||!Number.isSafeInteger(timeoutMs)||
  timeoutMs<100||timeoutMs>60000)throw Error('Invalid read-only source fetch options');
 const failures=[];
 for(const host of OFFICIAL_SOURCE_HOSTS){
  const url=host+'/gamedata/'+name+'.json';
  try{
   const response=await fetchImpl(url,{
    method:'GET',headers:{accept:'application/json'},redirect:'manual',
    signal:AbortSignal.timeout(timeoutMs)
   });
   if(!response?.ok||response.status!==200){
    failures.push({host,status:response?.status??null});continue;
   }
   const length=Number(response.headers?.get?.('content-length')||0);
   if(length>3750000)throw Error('Official JSON exceeds size ceiling');
   const raw=await response.text();
   if(raw.length>1250000)throw Error('Official JSON exceeds character ceiling');
   const data=JSON.parse(raw);
   if(!(asObject(data)||name==='instances'&&Array.isArray(data)))
    throw Error('Unexpected game-data root shape');
   return {name,url,data,bytes:Buffer.byteLength(raw,'utf8'),
    sha256:createHash('sha256').update(raw).digest('hex')};
  }catch(error){failures.push({host,reason:String(error?.message||error).slice(0,100)})}
 }
 const fail=new Error('Official OS source unavailable for '+name+' from both allowlisted hosts');
 fail.reasons=failures;
 throw fail;
}

export async function auditOfficialOsSnapshot({
 names=OFFICIAL_GAMEDATA_SETS,readLocal,fetchSource=fetchOfficialGamedata,concurrency=3
}={}){
 if(!Array.isArray(names)||!names.length||new Set(names).size!==names.length||
  names.some(name=>!safeSets.has(name))||
  !Number.isSafeInteger(concurrency)||concurrency<1||concurrency>4||
  typeof readLocal!=='function'||typeof fetchSource!=='function')
  throw Error('Invalid official game-data audit settings');
 // A source deployment can happen during a 17-file fetch. Read the
 // fingerprint-bearing metadata before and after the batch. Without this
 // guard, 17 individually valid responses need not form ONE source revision.
 // Subset audits without meta keep their existing isolated semantics.
 const checkSnapshot=names.length>1&&names.includes('meta');
 let initialMeta=null;
 if(checkSnapshot){
  try{initialMeta=await fetchSource('meta');}
  catch{ /* The missing preflight will explicitly fail consistency below. */ }
 }
 const result=Array(names.length),sourceCounts=Array(names.length);
 const officialValues={},localValues={};
 let next=0;
 await Promise.all(Array.from({length:Math.min(concurrency,names.length)},async()=>{
  while(next<names.length){
   const index=next++,name=names[index];
   try{
    const [remote,local]=await Promise.all([
     name==='meta'&&initialMeta?initialMeta:fetchSource(name),
     readLocal(name)
    ]);
    // Keep received JSON for semantic diagnostics even when strict source
    // metadata requirements fail. The existing failure remains unchanged.
    officialValues[name]=remote.data;localValues[name]=local;
    const comparison=reconcileOfficialGamedata(name,remote.data,local);
    if(countableSets.has(name))sourceCounts[index]=sourceRecordCount(name,remote.data);
    result[index]={...comparison,sourceUrl:remote.url,sourceSha256:remote.sha256};
   }catch(error){
    result[index]={name,ok:false,sourceUnavailable:!!error?.reasons,
     error:String(error?.message||error).slice(0,180)};
   }
  }
 }));
 let snapshotConsistency=null;
 if(checkSnapshot){
  if(!initialMeta) snapshotConsistency={status:'unverified',
   reason:'source-meta-preflight-unavailable'};
  else{
   // Metadata on the public compact export has no fingerprints. Like the
   // owner workbench, compare a second complete read before reporting any
   // stable values. These reads cannot attest fields absent from both.
   const full=names.length===OFFICIAL_GAMEDATA_SETS.length;
   const changed=[],unverified=[];
   if(full){
    let cursor=0;
    await Promise.all(Array.from({length:concurrency},async()=>{
     while(cursor<names.length){
      const name=names[cursor++];
      if(name==='meta')continue;
      if(!Object.hasOwn(officialValues,name)){unverified.push(name);continue}
      try{
       const repeated=await fetchSource(name);
       if(!isDeepStrictEqual(officialValues[name],repeated.data))changed.push(name);
      }catch{unverified.push(name)}
     }
    }));
   }
   try{
    const finalMeta=await fetchSource('meta');
    snapshotConsistency={
     status:!isDeepStrictEqual(initialMeta.data,finalMeta.data)||changed.length?
      'changed':unverified.length?'unverified':'stable',
     criterion:full?'all 17 JSON values read twice':'source meta double-read, including file fingerprints',
     ...(full?{changed:changed.sort(),unverified:unverified.sort()}:{} )
    };
   }catch{
    snapshotConsistency={status:'unverified',
     reason:'source-meta-postflight-unavailable'};
   }
  }
 }
 // In a complete 17-file audit, compare all 12 declared meta counts
 // with the ACTUAL source payloads. Matching local files alone cannot
 // identify a self-inconsistent upstream export. Subsets preserve isolated
 // read-only semantics and do not claim a complete count check.
 let sourceCountConsistency=null;
 if(checkSnapshot&&names.length===OFFICIAL_GAMEDATA_SETS.length){
  const declared=initialMeta?.data?.counts;
  const mismatches=[],unverified=[];
  for(const name of OFFICIAL_COUNTED_GAMEDATA_SETS){
   const index=names.indexOf(name);
   const observed=sourceCounts[index];
   const expected=asObject(declared)?declared[name]:undefined;
   if(!Number.isSafeInteger(expected)||expected<0){
    mismatches.push({name,reason:'missing-or-invalid-source-meta-count'});
   }else if(!Number.isSafeInteger(observed)||observed<0){
    unverified.push(name);
   }else if(expected!==observed){
    mismatches.push({name,declared:expected,observed});
   }
  }
  // An unavailable preflight must not be reported as a confirmed source
  // mismatch, even though its declared counts could not be inspected.
  const unavailableMeta=!initialMeta;
  const absent=initialMeta?.data&&!Object.hasOwn(initialMeta.data,'counts');
  sourceCountConsistency={
   status:unavailableMeta?'unverified':absent?'undeclared':mismatches.length?'mismatch':
    unverified.length?'unverified':'matched',
   checked:OFFICIAL_COUNTED_GAMEDATA_SETS.length-mismatches.length-
    unverified.length,
   declaredSets:absent?0:OFFICIAL_COUNTED_GAMEDATA_SETS.length,
   ...(absent?{undeclared:[...OFFICIAL_COUNTED_GAMEDATA_SETS]}:{}),
   ...(mismatches.length&&!unavailableMeta&&!absent?{mismatches}:{}),
   ...(unverified.length?{unverified}:{}),
   ...(unavailableMeta?{reason:'source-meta-preflight-unavailable'}:{})
  };
 }
 const signals={
  diagnosticOnly:result.filter(r=>r.diagnosticOnly===true).length,
  sourceValueOrSchemaDrift:result.filter(r=>r.ok===false&&
   !r.sourceUnavailable&&!r.diagnosticOnly).length,
  unavailable:result.filter(r=>r.sourceUnavailable===true).length
 };
 if(snapshotConsistency?.status==='changed')
  signals.sourceChangedDuringAudit=1;
 if(snapshotConsistency?.status==='unverified')
  signals.sourceConsistencyUnverified=1;
 if(sourceCountConsistency?.status==='undeclared')
  signals.sourceCountUndeclared=sourceCountConsistency.undeclared.length;
 if(sourceCountConsistency?.status==='mismatch')
  signals.sourceCountMismatch=sourceCountConsistency.mismatches.length;
 if(sourceCountConsistency?.status==='unverified')
  signals.sourceCountUnverified=1;
 return {source:'https://pandorasaga-os.com/gamedata/*.json (read-only GET)',
  certainty:'OS files are authoritative for exported values, NOT automatically for hidden combat algorithms',
  checkedAt:new Date().toISOString(),
  summary:{requested:names.length,matched:result.filter(r=>r.ok).length,
   different:result.filter(r=>r.ok===false&&!r.sourceUnavailable).length,
   unavailable:result.filter(r=>r.sourceUnavailable).length},
  // Keep the historical strict MATCH/DRIFT summary for existing consumers.
  // These signals separate owner-reviewable diagnostics from unknown gameplay
  // or source reachability problems without silencing either category.
  signals,
  ...(snapshotConsistency?{snapshotConsistency}:{}),
  ...(sourceCountConsistency?{sourceCountConsistency}:{}),
  ...(names.length===OFFICIAL_GAMEDATA_SETS.length?{semanticDiagnostics:{
   ...summarizeOfficialSourceSemantics(officialValues,localValues),
   provisional:snapshotConsistency?.status!=='stable'||sourceCountConsistency?.status!=='matched'
  }}:{}),
  datasets:result};
}

// Render only provenance/counts and a bounded set of paths, never tokens or player data.
export function officialSourceSummaryMarkdown(report){
 if(!Array.isArray(report?.datasets)||!report?.summary)
  throw Error('Expected official source audit report');
 const semantic=report.semanticDiagnostics,pen=semantic?.weaponPen;
 const table=report.datasets.map(row=>{
  const matched=semantic?.datasets?.find(info=>info.name===row.name);
  const status=row.ok?'MATCH':row.sourceUnavailable?'UNAVAILABLE':
   row.diagnosticOnly?'NOTICE-ONLY':'DRIFT';
  return '| '+row.name+' | '+status+' | '+(row.officialRecords??'-')+
   ' | '+(row.localRecords??'-')+' | '+
   (row.localExtras?.formattedDescriptions??0)+' | '+
   (row.differences?.length??'-')+' | '+(matched?.actualGameplayChanges??'-')+' | '+
   (matched?.omittedRetained.records??'-')+' | '+(matched?.omittedRetained.fields??'-')+
   ' | '+(matched?.unsupportedCount??'-')+' |';
 }).join('\n');
 return ['### Original Pandora Saga OS source vs current Build Studio catalog',
  'Checked: '+report.checkedAt+' · **read-only**, no D1 SQL/write.',
  '| Dataset | Status | Official records | Local records | Line breaks | Sampled paths | Changes | Retained rows | Retained fields | Unresolved |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|',table,
  'Summary: '+JSON.stringify(report.summary),
  'Diagnostic classification: '+JSON.stringify(report.signals||{}),
  'DRIFT counts raw representation differences; it is not a count of changed gameplay properties.',
  ...(semantic?[
   'Semantic current-source comparison: '+semantic.status+
    (semantic.provisional?' (provisional: source revision not verified).':'.'),
   'Supported catalog record/group changes: '+(semantic.actualGameplayChanges??'unknown')+
    ' (includes text; not a numeric-balance count).',
   'Retained omissions: '+(semantic.omittedRetained?
    semantic.omittedRetained.records+' records, '+semantic.omittedRetained.fields+' fields':'unknown')+'.',
   'Unresolved source values/schemas: '+(semantic.unsupportedCount??'unknown')+'.',
   'Semantic diagnostics cover compatible supplied values only. Omitted records and fields are retained, not revalidated; strict parity and source-coherence gates remain unchanged.'
  ]:[]),
  ...(pen?[
   'Weapon PEN by local weapon ID: '+pen.localNumeric+'/'+pen.weapons+' numeric locally. '+
    'OS supplied '+pen.equal+' equal, '+pen.different+' different, '+pen.invalid+' unusable. '+
    'Missing PEN on '+pen.missingField+' existing items, '+pen.missingItem+' items absent. '+
    'Numeric values retained for omissions: '+pen.retainedNumeric+'.'
  ]:[]),
  ...(report.snapshotConsistency?[
   'Source snapshot double-read: '+report.snapshotConsistency.status+' · '+report.snapshotConsistency.criterion+
    ' (a changed or unverified source revision makes individual matches provisional).'
  ]:[]),
  ...(report.sourceCountConsistency?[
   report.sourceCountConsistency.status==='undeclared'?
    'No counts in OS metadata. Observed file sizes are not official totals.':
   'Source declared record counts: '+report.sourceCountConsistency.status+
    ' ('+report.sourceCountConsistency.checked+'/'+
    report.sourceCountConsistency.declaredSets+' verified; mismatches and unavailable records block a coherent-source claim).'
  ]:[]),
  'NOTICE-ONLY means the diagnostic warnings list changed, not a confirmed gameplay formula change.',
  'Confirmed source fields are authoritative; this does not prove hidden server hit/rounding mechanics.'
 ].join('\n')+'\n';
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.some(x=>!['--all','--observe'].includes(x))||args.length>1)
  throw Error('Usage: node scripts/audit-official-os-source.mjs [--all|--observe]');
 const local=name=>JSON.parse(readFileSync(new URL('../data/os/'+name+'.json',import.meta.url),'utf8'));
 const report=await auditOfficialOsSnapshot({readLocal:local});
 console.log(JSON.stringify(args.includes('--all')?report:{
  ...report,datasets:report.datasets.map(({differences,...rest})=>({
   ...rest,differences:differences?.slice(0,5)
  }))
 },null,2));
 if(process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,officialSourceSummaryMarkdown(report));
 const revisionUnverified=report.snapshotConsistency&&
  report.snapshotConsistency.status!=='stable';
 const countUnverified=report.sourceCountConsistency&&
  report.sourceCountConsistency.status!=='matched';
 if(report.summary.matched!==report.summary.requested||
    revisionUnverified||countUnverified){
  const diagnostics=report.signals?.diagnosticOnly||0;
  const comparison=report.semanticDiagnostics;
  const undeclared=report.sourceCountConsistency?.status==='undeclared';
  if(revisionUnverified||comparison?.status!=='compared'){
   console.log('::warning::Incomplete or changing OS source. Check repeated reads and unsupported data before drawing conclusions. No D1 writes.');
  }else if(undeclared){
   console.log('::warning::Source metadata record counts are absent. Verified two reads of 17 files. '+
    comparison.actualGameplayChanges+' supported record/group changes. '+
    comparison.omittedRetained.records+' records and '+comparison.omittedRetained.fields+
    ' fields omitted by OS and retained. Full parity unverified. No D1 writes.');
  }else if(countUnverified)
   console.log('::warning::Source metadata record counts do not match exported datasets or could not be verified. Treat individual file matches as provisional. No D1 writes.');
  else if(diagnostics>0&&report.signals?.sourceValueOrSchemaDrift===0&&
     report.signals?.unavailable===0)
   console.log('::notice::Only catalog diagnostic warnings changed ('+
    diagnostics+' metadata dataset); no exported gameplay dataset drift found. Owner review remains required. No D1 writes.');
  else
   console.log('::warning::Game source values/schema differ or are unreachable. Inspect exact datasets before changing the catalog. No D1 writes.');
  // A non-observation audit remains strict even for warnings-only drift:
  // the source is NOT exactly equal and must not silently pass.
  if(!args.includes('--observe'))process.exitCode=1;
 }
}
