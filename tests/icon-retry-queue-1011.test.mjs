import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prioritizeIconRetries} from '../scripts/icon-retry-queue.mjs';

const rows=[
 {kind:'items',stem:'NEW'}, {kind:'items',stem:'I_011307_00'},
 {kind:'items',stem:'I_018113_00'}, {kind:'items',stem:'I_012305_00'},
 {kind:'skills',stem:'skill_old'}, {kind:'skills',stem:'skill_new'}
];
const known=new Set(['items/I_011307_00','items/I_018113_00',
 'items/I_012305_00','skills/skill_old']);
const priority=row=>row.kind==='items'?0:2;
const ids=queue=>queue.map(row=>row.kind+'/'+row.stem);
test('unprobed original icon identities precede known 404 retries, even for skill icons',()=>{
 const out=prioritizeIconRetries(rows,known,priority);
 assert.deepEqual(ids(out),['items/NEW','skills/skill_new',
  'items/I_011307_00','items/I_018113_00','items/I_012305_00',
  'skills/skill_old']);
 assert.deepEqual(rows[0],{kind:'items',stem:'NEW'});
});
test('a different verified catalog Actions run rotates known item 404 batches without omission',()=>{
 const a=prioritizeIconRetries(rows,known,priority,1);
 const b=prioritizeIconRetries(rows,known,priority,2);
 assert.notDeepEqual(ids(a).slice(2,5),ids(b).slice(2,5));
 assert.deepEqual(new Set(ids(a)),new Set(ids(rows)));
 assert.deepEqual(new Set(ids(b)),new Set(ids(rows)));
 assert.deepEqual(ids(a).slice(0,2),['items/NEW','skills/skill_new']);
 assert.equal(ids(a).at(-1),'skills/skill_old');
});
test('zero or unusable seed produces reproducible original ordering',()=>{
 assert.deepEqual(ids(prioritizeIconRetries(rows,known,priority,NaN)),
  ids(prioritizeIconRetries(rows,known,priority,0)));
 assert.deepEqual(ids(prioritizeIconRetries(rows,known,priority,-10)),
  ids(prioritizeIconRetries(rows,known,priority,0)));
 assert.throws(()=>prioritizeIconRetries(null,known,priority),TypeError);
 assert.throws(()=>prioritizeIconRetries(rows,new Set(['items/I_011307_00']),
  ()=>-1),TypeError);
});
test('a bounded verified-catalog run reprobes previously missing icons automatically',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/catalog-icon-reconcile.yml',import.meta.url),'utf8');
 assert.match(workflow,/github\.event_name == 'workflow_run'/);
 assert.match(workflow,/node scripts\/mirror-os-icons\.mjs --retry-404 --limit=90/);
 assert.match(workflow,/inputs\.mode == 'new'/);
 assert.match(workflow,/node scripts\/mirror-os-icons\.mjs --limit=90/);
 assert.doesNotMatch(workflow,/schedule:|cron:/);
 const mirror=readFileSync(new URL('../scripts/mirror-os-icons.mjs',import.meta.url),'utf8');
 assert.match(mirror,/prioritizeIconRetries\(pending,known404,retryPriority,retrySeed\)/);
 assert.match(mirror,/GITHUB_RUN_ID/);
});
