import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateActionsPRPermission,nonexistentProbeHead} from
 '../scripts/probe-actions-pr-creation.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only GitHub 422 validation of deliberately absent head proves Actions PR access',()=>{
 assert.equal(evaluateActionsPRPermission(422,{message:'Validation Failed'}).ok,true);
 for(const [status,payload] of [[403,{message:'GitHub Actions is not permitted to create or approve pull requests.'}],
  [401,{message:'Bad credentials'}],[404,{message:'Not Found'}],
  [201,{number:1}], [422,{message:'Unrelated error'}], [500,{}]]){
  assert.equal(evaluateActionsPRPermission(status,payload).ok,false,String(status));
 }
});
test('permission probe uses unique unavailable branch identity without creating a ref',()=>{
 const name=nonexistentProbeHead('46281012377','1');
 assert.equal(name,'catalog/permission-probe-nonexistent-46281012377-1');
 assert.notEqual(name,nonexistentProbeHead('46281012377','2'));
 for(const bad of [{a:'0',b:'1'},{a:'oops',b:'1'},{a:'46281012377',b:'0'},
  {a:'46281012377',b:'a'}])
  assert.throws(()=>nonexistentProbeHead(bad.a,bad.b),/trusted workflow/);
 const source=read('scripts/probe-actions-pr-creation.mjs');
 assert.match(source,/process\.env\.GITHUB_ACTIONS!=='true'/);
 assert.match(source,/process\.env\.GITHUB_REF!=='refs\/heads\/'/);
 assert.doesNotMatch(source,/\/git\/refs|create_branch|git push|git checkout/);
});
test('workflow change on protected main triggers one probe and full HTTP404 recheck, never cron',()=>{
 const yml=read('.github/workflows/catalog-icon-reconcile.yml');
 assert.match(yml,/push:\s*\n\s*branches: \[bonaqu_projects\]\s*\n\s*paths:/);
 assert.match(yml,/\.github\/workflows\/catalog-icon-reconcile\.yml/);
 assert.match(yml,/github\.event_name == 'push'/);
 assert.match(yml,/node scripts\/probe-actions-pr-creation\.mjs/);
 assert.match(yml,/node scripts\/mirror-os-icons\.mjs --retry-404\s*\n/);
 assert.match(yml,/github\.event_name == 'workflow_run'/);
 assert.match(yml,/--retry-404 --limit=90/);
 assert.match(yml,/workflow_dispatch:/);
 assert.doesNotMatch(yml,/cron:|schedule:|wrangler d1/);
 const probe=yml.indexOf('node scripts/probe-actions-pr-creation.mjs');
 const mirror=yml.indexOf('run: node scripts/mirror-os-icons.mjs --retry-404\n');
 assert.ok(probe>=0&&mirror>probe,'Permission must be checked before full recovery');
});
