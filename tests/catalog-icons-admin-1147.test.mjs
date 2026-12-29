import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import worker from '../worker/index.js';
import {artworkVersion} from '../scripts/os-artwork-version.mjs';
import {fetchVerifiedOriginalIcon} from '../scripts/fetch-verified-original-icon.mjs';
const get=path=>read(new URL('../'+path,import.meta.url),'utf8');
const repo='bonaqu/Pandora-Saga-Build-Studio',api='https://api.github.com/repos/'+repo;
const token='editor-'+'x'.repeat(38),secret='bridge-'+'y'.repeat(38);
const session=(logged=true)=>({GITHUB_CATALOG_TOKEN:secret,DB:{
 prepare(sql){
  assert.match(sql,/^SELECT id FROM sessions/);
  return {bind(){return this},async first(){return logged?{id:2}:null}};
 }
}});
const path='/api/admin/catalog/icons';
const call=(env,{ticket,body}={})=>worker.fetch(new Request('https://ps-build-studio-cloud.bonaqu.workers.dev'+
 path+(ticket?'?requestId='+ticket:''),{method:body?'POST':'GET',
 headers:{Origin:'https://bonaqu.github.io',Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:body?JSON.stringify(body):undefined}),env);
const row={id:12345,head_branch:'bonaqu_projects',repository:{full_name:repo},status:'completed',
 path:'.github/workflows/catalog-icon-reconcile.yml',event:'repository_dispatch',conclusion:'success',
 updated_at:'2026-12-29T11:00:00Z',display_title:'Studio icons '+'5'.repeat(32)};
const stats={expected:1525,present:1260,missing:265};
function mock(t,runs,handle){
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push(url);
  assert.equal(init.redirect,'error');
  if(url==='https://bonaqu.github.io/Pandora-Saga-Build-Studio/assets/os-icon-manifest.json'){
   assert.equal(init.headers,undefined);
   return Response.json({count:stats});
  }
  assert.ok(url.startsWith(api+'/'));
  assert.equal(init.headers.Authorization,'Bearer '+secret);
  if(url===api+'/actions/workflows/catalog-icon-reconcile.yml/runs?branch=bonaqu_projects&per_page=30')
   return Response.json({workflow_runs:runs});
  if(handle)return handle(url,init);
  throw Error('unexpected network call');
 });
 return calls;
}
test('owner session, exact refresh body, no credential relay or arbitrary repository input',async t=>{
 const calls=mock(t,[]);
 for(const body of [undefined,{mode:'refresh'}])
  assert.equal((await call(session(false),{body})).status,401);
 for(const body of [{mode:'refresh',source:'outside'},{mode:'retry-404'},{mode:'refresh',ref:'fork'},{}])
  assert.equal((await call(session(),{body})).status,400);
 assert.equal((await call(session(),{ticket:'invalid'})).status,400);
 assert.equal(calls.length,0);
 const env=session();delete env.GITHUB_CATALOG_TOKEN;
 assert.deepEqual(await (await call(env)).json(),{enabled:false,status:'unavailable',...stats});
 assert.equal((await call(env,{body:{mode:'refresh'}})).status,503);
 assert.equal(calls.length,1);
});
test('the latest background run never inherits a successful older manual report',async t=>{
 const bg={...row,id:12346,event:'push',status:'in_progress',conclusion:null};
 mock(t,[bg,row]);
 const read=async()=>await (await call(session())).json();
 assert.deepEqual(await read(),{...stats,enabled:true,status:'in_progress',background:true,runId:bg.id});
 bg.status='completed';bg.conclusion='failure';
 assert.deepEqual(await read(),{...stats,enabled:true,status:'failure',background:true,
  runId:bg.id,finishedAt:bg.updated_at});
});
test('a ticket cannot claim an older success or a run of a different branch or workflow',async t=>{
 const id='6'.repeat(32),own={...row,display_title:'Studio icons '+id,id:12346};
 const runs=[row,{...own,head_branch:'other'},{...own,path:'.github/workflows/other.yml'},
  {...own,repository:{full_name:'other'}},{...own,event:'push'}];
 const jobs=[{name:'mirror',conclusion:'success',steps:[{name:'Icon result 1525 38 1 4',conclusion:'success'}]}];
 mock(t,runs,url=>{
  assert.equal(url,api+'/actions/runs/12346/jobs?per_page=10');
  return Response.json({jobs});
 });
 const read=async()=>await (await call(session(),{ticket:id})).json();
 assert.deepEqual(await read(),{enabled:true,status:'queued',...stats});
 runs.unshift({...own,status:'in_progress',conclusion:null});
 assert.deepEqual(await read(),{enabled:true,status:'in_progress',runId:12346,...stats});
 assert.equal((await call(session(),{body:{mode:'refresh'}})).status,409);
 runs[0]=own;
 assert.deepEqual(await read(),{enabled:true,...stats,runId:12346,status:'success',
  checked:1525,added:38,updated:1,failed:4,finishedAt:row.updated_at});
 jobs[0].steps[0].name='Icon result 15 38 1 4';
 assert.equal((await read()).status,'unavailable');
 runs[0]={...own,conclusion:'failure'};
 assert.equal((await read()).status,'failure');
});
test('no false acceptance on GitHub denial, fixed repository dispatch and duplicate detection',async t=>{
 let requestId,deny=true;
 const calls=mock(t,[],(url,init)=>{
  assert.equal(url,api+'/dispatches');
  assert.equal(init.method,'POST');
  const payload=JSON.parse(init.body);
  requestId=payload.client_payload.request_id;
  assert.match(requestId,/^[a-f0-9]{32}$/);
  assert.deepEqual(payload,{event_type:'studio-original-icons',client_payload:{request_id:requestId}});
  if(deny)return Response.json({message:secret},{status:403});
  return new Response(null,{status:204});
 });
 const env=session(),body={mode:'refresh'};
 assert.deepEqual(await (await call(env)).json(),{enabled:true,status:'idle',...stats});
 const bad=await call(env,{body});
 assert.equal(bad.status,503);assert.ok(!(await bad.text()).includes(secret));
 deny=false;
 const ok=await call(env,{body});
 assert.equal(ok.status,202);
 assert.deepEqual(await ok.json(),{queued:true,requestId});
 assert.equal((await call(env,{body})).status,409);
 assert.equal(calls.filter(s=>s.endsWith('/dispatches')).length,2);
});
test('OS version discovery uses only the public module paths and never evaluates scripts',async()=>{
 const paths=[],assets=['<script src="/assets/index-X.js"></script>',
  '["assets/uiConstants-a_2.js"]','const l="e04838df",f=t=>`/icons/items/x.webp?v=${l}`;throw Error("no evaluation")'];
 const version=await artworkVersion(async (url,options)=>{
  assert.equal(options.redirect,'error');
  paths.push(url);return new Response(assets.shift());
 });
 assert.equal(version,'e04838df');
 assert.deepEqual(paths,['https://pandorasaga-os.com/','https://pandorasaga-os.com/assets/index-X.js',
  'https://pandorasaga-os.com/assets/uiConstants-a_2.js']);
 assert.equal(await artworkVersion(async()=>new Response('<script src="https://elsewhere/assets/index-X.js">')),null);
 const urls=[];
 const found=await fetchVerifiedOriginalIcon('souls','I_101000_00',{version,fetchImpl:async url=>{
  urls.push(url);return new Response(null,{status:404})}});
 assert.equal(found.error,'HTTP 404');
 assert.deepEqual(urls,['https://pandorasaga-os.com/icons/items/I_101000_00.webp?v=e04838df',
  'https://www.pandorasaga-os.com/icons/items/I_101000_00.webp?v=e04838df']);
 await assert.rejects(fetchVerifiedOriginalIcon('items','I_1',{version:'abc?test'}),/version/);
});
test('refresh plans every identity offline, does not mutate evidence, and requires parity before execution',()=>{
 const path='assets/os-icon-manifest.json',before=get(path);
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/mirror-os-icons.mjs',import.meta.url)),
  '--refresh','--dry-run'],{encoding:'utf8',timeout:30000});
 assert.equal(result.status,0,result.stderr);
 const report=JSON.parse(result.stdout.trim().split('\n').at(-1));
 assert.equal(report.planned,JSON.parse(before).count.expected);
 assert.equal(report.processed,0);assert.equal(get(path),before);
 const yaml=get('.github/workflows/catalog-icon-reconcile.yml');
 assert.match(yaml,/repository_dispatch:\s+types: \[studio-original-icons\]/);
 assert.match(yaml,/npm run catalog:parity:live\s+node scripts\/mirror-os-icons\.mjs --refresh/);
 assert.match(yaml,/Icon result .*steps\.scan\.outputs\.counts/);
 assert.doesNotMatch(yaml,/run:.*client_payload/);
});

test('refresh replaces changed bytes, restores a 404 and preserves existing icons on 404 or timeout',async t=>{
 const {mkdtempSync,rmSync,mkdirSync,writeFileSync,copyFileSync}=await import('node:fs');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'studio-icon-refresh-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const dir of ['scripts','data/os','assets/items/icons'])mkdirSync(join(root,dir),{recursive:true});
 for(const name of ['mirror-os-icons','icon-utils','icon-catalog-identities',
  'skill-icon-display-aliases','icon-retry-queue','fetch-verified-original-icon','os-artwork-version']){
  const path='scripts/'+name+'.mjs';
  copyFileSync(new URL('../'+path,import.meta.url),join(root,path));
 }
 const path=id=>'assets/items/icons/'+id+'.webp',names=['cold','changed','unavailable','missing','same','invalid'];
 const icons=Object.fromEntries(names.slice(1).map(name=>[name,path(name)]));
 const original=read(new URL('../assets/items/icons/I_000001_00.webp',import.meta.url)),
  replacement=read(new URL('../assets/items/icons/I_000011_00.webp',import.meta.url));
 assert.notDeepEqual(original,replacement);
 for(const p of Object.values(icons))writeFileSync(join(root,p),original);
 const json=(p,data)=>writeFileSync(join(root,p+'.json'),JSON.stringify(data));
 json('data/os/items',names.map(icon=>({icon})));
 json('data/os/skills',{});json('data/os/souls',{});
 json('assets/os-icon-manifest',{icons:{items:icons},missing:[{kind:'items',stem:'cold',error:'HTTP 404'}]});
 const run=spawnSync(process.execPath,['--input-type=module','-e',[
  'process.argv.push("mirror-os-icons.mjs","--refresh");',
  'globalThis.fetch=async url=>{',
  ' if(url.endsWith("/"))return new Response("");',
  ' if(url.includes("/invalid."))return new Response(Buffer.from("524946460c000000574542505650382000000000","hex"));',
  ' if(url.includes("/missing."))return new Response(null,{status:404});',
  ' if(url.includes("/unavailable."))throw Error("timeout");',
  ' return new Response(Buffer.from(url.includes("/same.")?"'+original.toString('base64')+'":"'+replacement.toString('base64')+'","base64"));',
  '};await import("./scripts/mirror-os-icons.mjs");'].join('\n')],
  {cwd:root,env:{GITHUB_OUTPUT:join(root,'counters')},encoding:'utf8',timeout:30000});
 assert.equal(run.status,0,run.stderr);
 const file=p=>read(join(root,p));
 assert.equal(file('counters').toString().trim(),'counts=6 1 1 2');
 for(const name of names)assert.deepEqual(file(path(name)),['cold','changed'].includes(name)?replacement:original);
 const manifest=JSON.parse(file('assets/os-icon-manifest.json'));
 assert.deepEqual(Object.keys(manifest.revisions),[path('changed')]);
 assert.equal(manifest.count.present,6);assert.deepEqual(manifest.missing,[]);
});
