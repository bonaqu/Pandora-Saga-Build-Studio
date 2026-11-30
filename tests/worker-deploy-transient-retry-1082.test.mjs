import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 DEPLOY_ATTEMPTS,RETRY_DELAYS_MS,isTransientDeployFailure,runDeployWithRetry
} from '../worker/scripts/retry-deploy.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const logger={info(){},warn(){}};

test('Cloudflare Worker deploy retries only transient API failures',()=>{
 for(const error of [
  'GET /accounts/example/workers/services/site -> 503 Service Unavailable',
  'POST /accounts/example/workers/scripts/site/versions -> 503 Service Unavailable',
  'HTTP 502 Bad Gateway','HTTP 504 Gateway Timeout',
  '429 Too Many Requests','500 Internal Server Error',
  'upstream connect error or disconnect/reset before headers',
  'reset reason: connection termination','ECONNRESET','ETIMEDOUT'
 ])assert.equal(isTransientDeployFailure(error),true,error);
 for(const error of [
  '401 Unauthorized','403 Forbidden','Missing CLOUDFLARE_API_TOKEN',
  'Deployment syntax error','D1 schema migration failed','Value cannot be empty',
  '',null
 ])assert.equal(isTransientDeployFailure(error),false,String(error));
});

test('same-code deploy retries bounded transient failures, then stops at success',async()=>{
 const waits=[],warns=[];let calls=0;
 const result=await runDeployWithRetry({
  run:async()=>({exitCode:++calls===3?0:1,
   transcript:'POST /workers/scripts/site/versions -> 503 Service Unavailable'}),
  wait:async ms=>waits.push(ms),
  logger:{info(){},warn:message=>warns.push(message)}
 });
 assert.deepEqual(result,{attempts:3});
 assert.equal(calls,3);
 assert.deepEqual(waits,[15000,45000]);
 assert.equal(warns.length,2);
 assert.equal(DEPLOY_ATTEMPTS,3);
 assert.deepEqual([...RETRY_DELAYS_MS],[15000,45000]);
});

test('non-transient deploy errors fail closed without further API calls',async()=>{
 let calls=0,waits=0;
 await assert.rejects(runDeployWithRetry({
  run:async()=>{calls++;return{exitCode:1,transcript:'403 Forbidden'}},
  wait:async()=>{waits++},logger
 }),/non-retryable error/);
 assert.equal(calls,1);
 assert.equal(waits,0);
});

test('persistent Cloudflare 503 stops after three attempts and never reports success',async()=>{
 let calls=0;const delays=[];
 await assert.rejects(runDeployWithRetry({
  run:async()=>{calls++;return{exitCode:1,
   transcript:'GET /workers/services/site -> 503 Service Unavailable'}},
  wait:async delay=>delays.push(delay),logger
 }),/transient API failure after 3 attempts/);
 assert.equal(calls,3);
 assert.deepEqual(delays,[15000,45000]);
});

test('protected workflow still performs preflight, dry run and postflight checks',()=>{
 const workflow=read('.github/workflows/deploy-worker-manual.yml');
 const script=read('worker/scripts/retry-deploy.mjs');
 assert.match(workflow,/Check live Worker health before updating code \(read-only\)/);
 assert.match(workflow,/Compile Worker safely without upload/);
 assert.match(workflow,/deploy --dry-run --outdir/);
 assert.match(workflow,/run: node scripts\/retry-deploy\.mjs/);
 assert.match(workflow,/caps\?\.ownerSoulSocketMax===3/);
 assert.match(workflow,/Verify exact Worker release, D1 admin diagnostics and health \(read-only\)/);
 assert.match(script,/\['--yes','wrangler@4','deploy','--keep-vars'\]/);
 assert.match(script,/maxAttempts>DEPLOY_ATTEMPTS/);
 assert.doesNotMatch(script,/spawn\([^]*?\['[^']*d1'[^]*?\]/i);
});
