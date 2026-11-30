import test from 'node:test';
import assert from 'node:assert/strict';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';
test('Chromium cancelled image socket hang-up fails the asset only, not the runner',async()=>{
 let aborted=0,fulfilled=0;
 const route={fetch:async()=>{throw Error('route.fetch: socket hang up')},
  abort:async code=>{assert.equal(code,'failed');aborted++},
  fulfill:async()=>{fulfilled++}};
 await assert.doesNotReject(relayLocalAsset(route,'http://127.0.0.1:4173/image.webp'));
 assert.equal(aborted,1);assert.equal(fulfilled,0);
});
test('a fulfilled local asset still forwards response exactly once',async()=>{
 let fulfilled;
 const route={fetch:async()=>({ok:true,id:123}),
  fulfill:async x=>{fulfilled=x}};
 await relayLocalAsset(route,'http://127.0.0.1:4173/asset.js');
 assert.deepEqual(fulfilled,{response:{ok:true,id:123}});
});
test('unrelated asset processing errors remain test failures',async()=>{
 const route={fetch:async()=>{throw Error('Unexpected image integrity failure')},
  abort:async()=>{throw Error('Should not abort')}};
 await assert.rejects(relayLocalAsset(route,'http://127.0.0.1:4173/image.webp'),
  /Unexpected image integrity failure/);
});
