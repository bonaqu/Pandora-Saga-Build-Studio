import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const workflow=read('.github/workflows/deploy-worker-manual.yml');

test('production Worker deployment requires explicit branch and target confirmation',()=>{
 assert.match(workflow,/workflow_dispatch:/);
 assert.match(workflow,/push:/);
 assert.match(workflow,/paths:/);
 assert.match(workflow,/- 'worker\/\*\.js'/,
  'Changes to account and other imported Worker modules must redeploy production');
 assert.doesNotMatch(workflow,/worker\/migrations\/\*\*/,
  'Deploying code must not automatically apply database migrations');
 assert.match(workflow,/sourceEgressProbe:true/);
 assert.match(workflow,/buildLibraryCreatedAt:true/);
 assert.match(workflow,/caps\?\.buildLibraryCreatedAt===true/);
 assert.match(workflow,/buildLibraryAtomicCapacity:true/);
 assert.match(workflow,/caps\?\.buildLibraryAtomicCapacity===true/);
 assert.match(workflow,/node \.\.\/scripts\/check-build-account-only-live\.mjs --require-created-at --require-atomic-capacity/);
 assert.match(workflow,/github\.ref == 'refs\/heads\/bonaqu_projects'/);
 assert.match(workflow,/DEPLOY-0\.362-TO-ps-build-studio-cloud/);
 assert.match(workflow,/test "\$CONFIRM" = 'DEPLOY-0\.362-TO-ps-build-studio-cloud'/);
 assert.match(workflow,/secrets\.CLOUDFLARE_API_TOKEN/);
 assert.match(workflow,/PS_D1_DATABASE_ID:/);
 assert.match(workflow,/node scripts\/prepare-config\.mjs/);
 assert.match(workflow,/wrangler@4 deploy --dry-run/);
 assert.match(workflow,/run: node scripts\/retry-deploy\.mjs/);
 const guardedDeploy=read('worker/scripts/retry-deploy.mjs');
 assert.match(guardedDeploy,/\['--yes','wrangler@4','deploy','--keep-vars'\]/,
  'The reviewed deploy wrapper must use Wrangler with the exact existing --keep-vars semantics');
 assert.match(guardedDeploy,/DEPLOY_ATTEMPTS=3/);
 assert.doesNotMatch(guardedDeploy,/\b(?:migrations apply|d1 execute)\b/i);
 assert.doesNotMatch(workflow,/wrangler@4 d1 (?:execute|migrations apply)/);
 assert.doesNotMatch(workflow,/\b(?:DELETE FROM|DROP TABLE|TRUNCATE TABLE|INSERT INTO)\b/i);
});

test('manual deployment verifies new Worker marker and existing D1 after publish',()=>{
 const worker=read('worker/index.js');
 assert.match(worker,/codeRelease:'0\.362\.0'/);
 assert.match(worker,/'bilingual-item-text'/);
 assert.match(workflow,/api\/runtime-capabilities/);
 assert.match(workflow,/api\/health/);
 assert.match(workflow,/features\?\.catalog===true/);
 assert.match(workflow,/caps\?\.ownerEditors\?\.includes\("bilingual-item-text"\)/);
 assert.match(workflow,/caps\?\.adminD1WriteCheck==="catalog-and-overrides"/);
 assert.match(workflow,/caps\?\.catalogSourceFailover===true/);
 assert.match(workflow,/caps\?\.sourceEgressProbe===true/);
 assert.match(workflow,/caps\?\.sourceInstancesArray===true/);
 assert.match(workflow,/source-health\?scope=all/);
 assert.match(workflow,/catalogPublishCASRequired===true/);
 assert.match(workflow,/catalogBackupCASGuard:true/);
 assert.match(workflow,/catalogBackupCASGuard===true/);
 assert.match(workflow,/catalogProvenanceCors===true/);
 assert.match(workflow,/caps\?\.catalogSnapshotCache===true/);
 assert.match(workflow,/catalogSnapshotCache:true/);
 assert.match(workflow,/catalogCacheSingleFlight:true/);
 assert.match(workflow,/catalogSnapshotCacheTTLSeconds:86400/);
 assert.match(workflow,/corsQuotaRetryAfter:true/);
 assert.match(workflow,/corsQuotaRetryAfter===true/);
 assert.match(workflow,/Retry-After/);
 assert.match(workflow,/caps\?\.catalogCacheSingleFlight===true/);
 assert.match(workflow,/caps\?\.catalogSnapshotCacheTTLSeconds===86400/);
 assert.match(workflow,/access-control-expose-headers/);
 assert.match(read('scripts/check-live-connections.mjs'),/Live English item editing in D1/);
});
