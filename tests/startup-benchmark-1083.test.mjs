import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('startup A/B compares only ordered defer tags on an identical site revision',()=>{
 const js=read('scripts/benchmark-startup.mjs');
 assert.match(js,/const original=readFileSync\(resolve\(ROOT,'index\.html'\)/);
 assert.match(js,/const blocking=original\.replace\(pattern,/);
 assert.match(js,/src\.startsWith\('pandora-studio-update-manager\.js\?'\)/);
 assert.match(js,/classicCount\+\+/);
 assert.match(js,/Object\.freeze\(\{blocking,deferred:original\}\)/);
 assert.match(js,/scriptLatencyMs:latencyMs/);
 assert.match(js,/latencyMs>0&&request\.resourceType\(\)==='script'/);
});

test('startup A/B never contacts production Worker, user accounts or D1',()=>{
 const js=read('scripts/benchmark-startup.mjs');
 assert.match(js,/BASE='http:\/\/127\.0\.0\.1:4173\/'/);
 assert.match(js,/if\(!url\.startsWith\(BASE\)\)return route\.abort\(\)/);
 assert.doesNotMatch(js,/https:\/\/ps-build-studio-cloud|\/api\/admin|CLOUDFLARE_API_TOKEN/);
 assert.match(js,/document\.querySelector\('#raceGrid'\)/);
 assert.match(js,/assert\.deepEqual\(errors,\[\]/);
 assert.match(js,/assert\.deepEqual\(failed,\[\]/);
 assert.match(js,/assert\.equal\(state\.level,'1'/);
});

test('optional benchmark does not add a schedule or replace required Node and Chromium',()=>{
 const wf=read('.github/workflows/startup-performance.yml');
 assert.match(wf,/workflow_dispatch:/);
 assert.match(wf,/pull_request:/);
 assert.match(wf,/scripts\/benchmark-startup\.mjs/);
 assert.doesNotMatch(wf,/^\s*schedule:|^\s*-\s*cron:/m);
 assert.match(wf,/permissions:\n  contents: read/);
 assert.match(wf,/node scripts\/dev-server\.mjs &/);
 assert.match(wf,/node scripts\/benchmark-startup\.mjs/);
 assert.match(wf,/if-no-files-found: ignore/);
 assert.match(read('.github/workflows/quality.yml'),/run: npm test/);
 assert.match(read('.github/workflows/browser-smoke.yml'),/node tests\/browser-smoke\.mjs$/m);
});


test('revision comparison is opt-in and never replaces full CI',()=>{
 const wf=read('.github/workflows/startup-revisions-performance.yml');
 assert.match(wf,/workflow_dispatch:/);
 assert.match(wf,/permissions:\n  contents: read/);
 assert.match(wf,/--revisit 1/);
 assert.doesNotMatch(wf,/^\s*schedule:|^\s*-\s*cron:|secrets\./m);
 const js=read('scripts/benchmark-startup-revisions.mjs');
 assert.match(js,/if\(options\.revisit>1\)throw Error/);
 assert.match(js,/context\.storageState\(\)/);
 assert.match(js,/return \{sample,storageState:saved\}/);
 assert.match(js,/const \{sample:repeat\}=await runTrial/);
 assert.match(js,/Network\.setCacheDisabled',\{cacheDisabled:true\}/);
});
