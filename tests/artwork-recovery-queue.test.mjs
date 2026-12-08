import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const manifest=JSON.parse(readFileSync(new URL('../assets/os-icon-manifest.json',import.meta.url),'utf8'));
const items=JSON.parse(readFileSync(new URL('../data/os/items.json',import.meta.url),'utf8'));
const root=fileURLToPath(new URL('../',import.meta.url));

test('missing-artwork queue uses exact OS IDs, no placeholder downloads or substitutions',()=>{
 const output=execFileSync(process.execPath,['scripts/report-missing-original-artwork.mjs'],
  {cwd:root,encoding:'utf8',maxBuffer:1024*1024*5});
 const report=JSON.parse(output);
 const confirmed=manifest.missing.filter(x=>x.error==='HTTP 404');
 assert.equal(report.count,confirmed.length);
 for(const kind of ['skills','items','souls'])
  assert.equal(report.byKind[kind]||0,confirmed.filter(x=>x.kind===kind).length);
 assert.equal(report.count,manifest.count.known404);
 assert.equal(report.automaticSubstitutions,0);
 const historical=JSON.parse(readFileSync(new URL('../data/localization/remaked-skill-artwork.v1.json',import.meta.url),'utf8'));
 const stats=report.remakedSkillArtwork;
 assert.equal(stats.checkedImages,historical.entries.length);
 assert.equal(stats.withApprovedName,historical.entries.filter(row=>row.ru).length);
 assert.equal(stats.restoredOriginals,0);
 const matched=report.entries.filter(row=>row.historicalRemakedCandidates.length);
 assert.equal(stats.matchedMissingStems,matched.length);
 assert.equal(stats.alreadyUsingLocalAlias,matched.filter(row=>row.displayReuse).length);
 assert.equal(stats.withoutLocalAlias,matched.filter(row=>!row.displayReuse).length);
 const autoguard=matched.find(row=>row.stem==='skill_168051002');
 assert.ok(autoguard?.historicalRemakedCandidates.some(row=>row.path==='image/icon/0506.png'&&row.identityCrosswalk));
 assert.ok(autoguard.displayReuse,'existing authentic OS donor retains priority');
 const stun=report.entries.find(row=>row.stem==='skill_500000002');
 assert.deepEqual(stun.historicalRemakedCandidates,[],
  'Historical English Stun attack is not the Russian Оглушение status');
 for(const row of matched)for(const candidate of row.historicalRemakedCandidates){
  const source=historical.entries.find(x=>x.key===candidate.legacyKey);
  assert.ok(source);assert.equal(candidate.path,source.path);assert.equal(candidate.blobSha,source.blobSha);
  assert.ok(row.recordIds.includes(candidate.recordId));
  assert.equal(candidate.skillName.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '),
   source.ru.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '));
 }
 assert.equal(report.skillImpact.withClassAssignments,45);
 assert.equal(report.skillImpact.withClassAndMasteryRequirements,5);
 assert.equal(report.skillImpact.learnableWithClassAssignments,0);
 assert.equal(report.skillImpact.referencedByOtherSkills,
  report.entries.filter(row=>row.kind==='skills'&&
   row.skillContext.invokedBySkills.length>0).length,
  'Count all missing originals linked by other skills');
 assert.ok(report.skillImpact.referencedByOtherSkills>=91,
  'Previously inventoried missing skill references must not disappear');
 const temple=report.entries.find(row=>row.stem==='skill_310023002');
 assert.deepEqual(temple.skillContext.invokedBySkills,
  [{id:310023001,name:'Храм'}]);
 assert.equal(temple.skillContext.metadataLearnable,true);
 assert.equal(temple.skillContext.hasClassAssignments,false);
 const wind=report.entries.find(row=>row.stem==='skill_260006002');
 assert.equal(wind.skillContext.metadataLearnable,true);
 assert.equal(wind.skillContext.hasClassAssignments,false);
 assert.deepEqual(wind.skillContext.invokedBySkills,[]);
 assert.equal(new Set(report.entries.map(row=>row.kind+'/'+row.stem)).size,report.count);
 // Each observed missing original must have a real item identity and exactly
 // the same source icon stem. New catalogue items may add genuine 404s.
 const itemRows=report.entries.filter(row=>row.kind==='items');
 assert.deepEqual(itemRows.map(row=>row.stem).sort(),
  confirmed.filter(row=>row.kind==='items').map(row=>row.stem).sort());
 for(const row of itemRows){
  assert.ok(row.recordIds.length>0,'Missing record IDs for '+row.stem);
  for(const id of row.recordIds)
   assert.equal(items[String(id)]?.icon,row.stem,'Unmatched item source icon '+id);
 }
 for(const row of report.entries){
  assert.ok(row.originalUrl.startsWith('https://pandorasaga-os.com/icons/'));
  assert.match(row.originalUrl,/\.webp$/);
  assert.equal(row.status,'Original OS URL returned 404 when last mirrored');
  for(const c of row.candidatesForManualVisualReview){
   assert.ok(c.path.startsWith('assets/skills/icons/'));
   assert.match(c.path,/\.webp$/);
  }
 }
});
