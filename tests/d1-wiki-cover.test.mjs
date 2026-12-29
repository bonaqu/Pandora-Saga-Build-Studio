import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogD1Fixture} from './helpers/catalog-d1-fixture.mjs';

const key='visual.wikiCover';
const data=bytes=>'data:image/webp;base64,'+bytes.toString('base64');
const cover=(changes={})=>JSON.stringify({
 src:data(webp()),shape:'oval',mode:'cover',zoom:100,x:0,y:0,...changes
});

// A static black 160px square from canvas and a raw opacity plane. This
// gives a real WebP above the normal CAS limit without storing a large file.
const frame=Buffer.from(
 'VlA4IFoAAADQCACdASqgAKAAPp1OpE4lpCOiIGgAsBOJaW7hd1AALdrLuR778tejLxHLXoy8Ry16MvEctejLxHLXoy8Ry16MvEctejLxHLXoy8Ry12AAAP77ZQAAAAAAAAA=','base64');
function chunk(tag,bytes){
 const head=Buffer.alloc(8);
 head.write(tag);head.writeUInt32LE(bytes.length,4);
 return Buffer.concat([head,bytes,Buffer.alloc(bytes.length%2)]);
}
function webp({width=160,flags=16,extra=null,simple=false}={}){
 const size=Buffer.alloc(10);
 size[0]=flags;size.writeUIntLE(width-1,4,3);size.writeUIntLE(159,7,3);
 const opacity=Buffer.alloc(1+160*160,128);opacity[0]=0;
 const parts=simple?[]:[chunk('VP8X',size),chunk('ALPH',opacity)];
 if(extra)parts.push(extra);
 return chunk('RIFF',Buffer.concat([Buffer.from('WEBP'),...parts,frame]));
}

test('wiki cover on D1 uses the existing owner CAS, survives public reads and stays out of catalog exports',async t=>{
 const other={'visual.race.0.f':'assets/elf_f.webp','itemdesc.123':'Existing text'};
 const db=createCatalogD1Fixture({overrides:other});
 t.after(()=>db.close());
 const {request}=db,token=await db.login();
 const values=async()=>(await (await request('/api/overrides')).json()).values;
 const review=async()=>(await (await request('/api/admin/catalog/owner-review',undefined,token)).json());
 const originalReview=await review();
 assert.equal(originalReview.count,1);
 assert.equal((await (await request('/api/runtime-capabilities')).json()).wikiCoverEditing,true);
 const save=(value,expectedValue,auth=token)=>request('/api/admin/override',{key,value,expectedValue},auth);
 const reset=(expectedValue,auth=token)=>request('/api/admin/reset',{key,expectedValue},auth);
 const first=cover(),second=cover({shape:'arch',mode:'contain',zoom:450,x:-1000,y:1000});
 assert.ok(first.length>24000&&second.length>24000);
 assert.equal((await save(first,null,'')).status,401);
 assert.equal((await save(first,undefined)).status,428);
 assert.deepEqual(await values(),other);
 assert.equal((await save(first,null)).status,200);
 assert.equal((await save(second,null)).status,409);
 assert.deepEqual(await values(),{...other,[key]:first});
 const change=await save(second,first);
 assert.equal(change.status,200);
 assert.equal((await change.json()).value,second);
 assert.equal((await save(first,first)).status,409);
 assert.equal((await reset(first)).status,409);
 assert.equal((await reset(second,'')).status,401);
 assert.deepEqual(await values(),{...other,[key]:second});
 assert.deepEqual(await review(),originalReview);
 assert.equal((await reset(second)).status,200);
 assert.deepEqual(await values(),other);
});

test('only the cover accepts this format and invalid crops or images never reach the row',async t=>{
 const db=createCatalogD1Fixture();
 t.after(()=>db.close());
 const token=await db.login();
 const save=(value,name=key,expectedValue=null)=>db.request('/api/admin/override',
  {key:name,value,expectedValue},token);
 const clean=cover({src:data(webp({simple:true})),shape:'panel'});
 assert.ok(clean.length<240,'also exercise the standard visual path validation');
 for(const bad of [
  'assets/elf_f.webp','{}','{',' '.repeat(96000)+clean,
  cover({alt:'unexpected'}),cover({shape:'other'}),cover({mode:'fill'}),
  cover({x:-1001}),cover({y:1001}),cover({zoom:99}),cover({zoom:451}),cover({zoom:100.5}),
  cover({src:'https://example.org/a.webp'}),cover({src:'data:image/svg+xml;base64,PHN2Zy8+'}),
  cover({src:'data:image/webp;base64,bad!'}),cover({src:data(Buffer.from('<svg/>'))}),
  cover({src:data(webp().subarray(0,55))}),cover({src:data(webp({width:961}))}),
  cover({src:data(webp({width:161}))}),cover({src:data(webp({flags:18}))}),
  cover({src:data(webp({extra:chunk('ANIM',Buffer.alloc(6))}))}),
  cover({src:data(webp({extra:frame}))})
 ])assert.equal((await save(bad)).status,400);
 assert.equal((await save(clean,'visual.logo')).status,400);
 assert.equal((await save(clean,'visual.wikiCover.more')).status,400);
 assert.equal((await save(clean,key,'x'.repeat(96001))).status,400);
 assert.deepEqual((await (await db.request('/api/overrides')).json()).values,{});
 assert.equal((await save(clean)).status,200);
});
