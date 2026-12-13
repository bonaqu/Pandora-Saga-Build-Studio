import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import workerAPI from '../worker/index.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const client=read('scripts/check-live-connections.mjs');
const worker=read('worker/index.js');

test('readonly readiness probe uses current Worker owner editor capability marker',()=>{
 assert.match(worker,/codeRelease:'0\.362\.0'/);
 assert.ok(worker.includes("'bilingual-item-text'"));
 assert.ok(worker.includes("adminD1WriteCheck:'catalog-and-overrides'"));
 assert.ok(worker.includes('catalogSourceFailover:true'));
 assert.ok(worker.includes('sourceEgressProbe:true'));
 assert.ok(worker.includes('sourceInstancesArray:true'));
 assert.ok(worker.includes('sourceFullProbe:true'));
 assert.ok(worker.includes('catalogPublishCASRequired:true'));
 assert.ok(worker.includes('catalogBackupCASGuard:true'));
 assert.ok(client.includes('payload?.catalogBackupCASGuard===true'));
 assert.ok(worker.includes('catalogProvenanceCors:true'));
 assert.ok(worker.includes('catalogSnapshotCache:true'));
 assert.ok(worker.includes('catalogCacheSingleFlight:true'));
 assert.ok(worker.includes('catalogSnapshotCacheTTLSeconds:86400'));
 assert.ok(client.includes('payload?.catalogCacheSingleFlight===true'));
 assert.ok(client.includes('payload?.catalogSnapshotCacheTTLSeconds===86400'));

 assert.ok(client.includes('payload?.catalogSnapshotCache===true'));
 assert.match(client,/Snapshot-bound D1 public catalog cache/);
 assert.ok(client.includes('catalogSourceFailover'));
 assert.ok(client.includes("'bilingual-item-text'"));
 assert.ok(client.includes("'catalog-and-overrides'"));
 for(const capability of [
  'itemedit','tradeedit','acquireedit','wikiedit','dropedit',
  'chestedit','spawnedit','virtual-town-wiki','bilingual-wiki'
 ]){
  assert.ok(client.includes("'"+capability+"'"),capability);
  assert.ok(worker.includes("'"+capability+"'"),capability);
 }
 assert.ok(client.includes("Number(release?.[1]||0)>=322"));
 assert.ok(!client.includes("payload?.codeRelease==='0.311.0'"));
});
test('readiness version predicate accepts current and future compatible releases',()=>{
 const predicate=version=>{
  const release=/^0\.(\d+)\.0$/.exec(String(version||''));
  return Number(release?.[1]||0)>=322;
 };
 assert.equal(predicate('0.311.0'),false);
 assert.equal(predicate('0.322.0'),true);
 assert.equal(predicate('0.323.0'),true);
 assert.equal(predicate('garbled'),false);
});

test('read-only Worker acceptance waits for creation metadata and atomic capacity without account or D1 writes',async()=>{
 const response=await workerAPI.fetch(new Request(
  'https://ps-build-studio-cloud.bonaqu.workers.dev/api/runtime-capabilities'),
  {DB:{prepare(){throw Error('Capability marker must not query D1')}}});
 assert.equal(response.status,200);
 const caps=await response.json();
 assert.equal(caps.buildLibraryCreatedAt,true);
 assert.equal(caps.buildLibraryAtomicCapacity,true);
 const source=read('scripts/check-build-account-only-live.mjs');
 const run=async(values,strict=true)=>{
  const calls=[],messages=[];
  const exec=Object.getPrototypeOf(async()=>{}).constructor('fetch','setTimeout','console','process',source);
  const promise=exec(async(url,options)=>{
   calls.push(new URL(url).pathname);
   assert.equal(options.method,'GET','Release acceptance may never issue a live mutation');
   return new URL(url).pathname==='/api/runtime-capabilities'?
    new Response(JSON.stringify(values),{status:200}):new Response('{}',{status:401});
  },callback=>{callback();return 0},{log:message=>messages.push(message)},
  {argv:['node','check-build-account-only-live.mjs',...(strict?[
   '--require-created-at','--require-atomic-capacity']:[])]});
  return {promise,calls,messages};
 };
 const ready=await run(caps);await ready.promise;
 assert.ok(ready.calls.includes('/api/library'));
 const {buildLibraryCreatedAt:ignored,...old}=caps;
 const prior=await run(old);
 await assert.rejects(prior.promise,/Worker|creation|capabilit/i);
 assert.equal(prior.calls.every(path=>path==='/api/runtime-capabilities'),true,
  'An old deployment must not pass acceptance simply because account-only access is ready');
 const pages=await run(old,false);await pages.promise;
 assert.ok(pages.calls.includes('/api/library'));
 assert.ok(pages.messages.some(message=>message.startsWith('WARN ')&&message.includes('creation-date')),
  'Pages can publish before Worker: retain guest-denial checks and report the missing optional capability');
 const {buildLibraryAtomicCapacity:oldCapacity,...nonAtomic}=caps;
 const pendingCapacity=await run(nonAtomic);
 await assert.rejects(pendingCapacity.promise,/Worker|capabilit/i);
 assert.equal(pendingCapacity.calls.every(path=>path==='/api/runtime-capabilities'),true);
 const earlierPages=await run(nonAtomic,false);await earlierPages.promise;
 assert.ok(earlierPages.calls.includes('/api/library'));
 assert.ok(earlierPages.messages.some(message=>message.startsWith('WARN ')&&message.includes('atomic capacity')),
  'An independently published client remains compatible with a Worker lacking atomic capacity');
});
