import {readFileSync} from 'node:fs';
import {pbkdf2Sync} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {runInNewContext} from 'node:vm';
import worker from '../../worker/index.js';

const root=new URL('../../',import.meta.url),host={};
for(const name of ['pandora-os-catalog-import.js','pandora-os-catalog-review.js'])
 runInNewContext(readFileSync(new URL(name,root),'utf8'),{window:host});
export const importer=host.PandoraCatalogImport,review=host.PandoraOSCatalogReview;
export const API='https://ps-build-studio-cloud.bonaqu.workers.dev';
export const PASSWORD='Isolated catalogue fixture password!';
export const INITIAL='ps-fixture-1130-initial';
export const readCatalog=()=>Object.fromEntries(importer.files.map(name=>[
 name,JSON.parse(readFileSync(new URL('data/os/'+name+'.json',root),'utf8'))]));
export const readLegacy=()=>JSON.parse(readFileSync(
 new URL('data/localization/legacy-approved.v1.json',root),'utf8'));

// Real local SQLite, including production schema, SQL conditions and atomic
// transactions. This implements the D1 call surface; it is not a Cloudflare
// service/emulator and never has a remote database binding or credential.
export function createCatalogD1Fixture({catalog=readCatalog(),overrides={}}={}){
 const sqlite=new DatabaseSync(':memory:'),trace=[];
 for(const name of ['0001_initial.sql','0002_catalog.sql','0006_catalog_backup_jobs.sql'])
  sqlite.exec(readFileSync(new URL('worker/migrations/'+name,root),'utf8'));
 const salt='isolated-catalog-fixture';
 sqlite.prepare('INSERT INTO admins(id,username,salt,password_hash) VALUES(1,?,?,?)')
  .run('administrator',salt,pbkdf2Sync(PASSWORD,salt,100000,32,'sha256').toString('base64url'));
 const hooks={beforeBatch:null};
 const DB={prepare(sql){
  const statement=sqlite.prepare(sql);let params=[];
  const execute=()=>{
   trace.push({sql,params:[...params]});
   const result=statement.run(...params);
   return {success:true,meta:{changes:Number(result.changes)}};
  };
  return {sql,bind(...values){params=values;return this},execute,
   async run(){return execute()},
   async first(){return statement.get(...params)||null},
   async all(){return {success:true,results:statement.all(...params)}}};
 },async batch(statements){
  hooks.beforeBatch?.(statements);
  sqlite.exec('BEGIN');
  try{
   const result=statements.map(statement=>statement.execute());
   sqlite.exec('COMMIT');return result;
  }catch(error){sqlite.exec('ROLLBACK');throw error}
 }};
 const env={DB};
 const normalized=importer.normalize(catalog,readLegacy());
 function seed(snapshot,source=normalized,{activate=true}={}){
  sqlite.exec('BEGIN');
  const insert=sqlite.prepare('INSERT INTO catalog_entries(snapshot,dataset,record_key,name,kind,slot,is_costume_overlay,payload) VALUES(?,?,?,?,?,?,?,?)');
  for(const dataset of source.datasets)for(const record of source.entries[dataset]){
   const value=record.value;
   insert.run(snapshot,dataset,record.key,String(value.name||''),String(value.kind||''),
    String(value.slot||''),Number(String(value.kind||'').startsWith('DECO_')),JSON.stringify(value));
  }
  if(activate)sqlite.prepare('INSERT INTO catalog_current(id,snapshot,published_at,expected_counts) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot,published_at=excluded.published_at,expected_counts=excluded.expected_counts')
   .run(snapshot,Date.now(),JSON.stringify(source.counts));
  sqlite.exec('COMMIT');
 }
 seed(INITIAL);
 for(const [key,value] of Object.entries(overrides))
  sqlite.prepare('INSERT INTO overrides(key,value,updated_at) VALUES(?,?,?)').run(key,value,1);
 const handle=request=>worker.fetch(request,env);
 const request=(path,body,token='')=>handle(new Request(API+path,{
  method:body===undefined?'GET':'POST',
  headers:{Origin:'https://bonaqu.github.io','Content-Type':'application/json',
   ...(token?{Authorization:'Bearer '+token}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 }));
 const login=async()=>{
  const response=await request('/api/admin/login',{username:'administrator',password:PASSWORD});
  if(!response.ok)throw Error('Fixture login failed: '+await response.text());
  return (await response.json()).token;
 };
 async function stage(snapshot,prepared,token,{omit=null}={}){
  for(const dataset of prepared.datasets){
   if(dataset===omit)continue;
   const rows=prepared.entries[dataset];
   for(let offset=0;offset<rows.length;){
    const records=[];let size=0;
    while(offset<rows.length&&records.length<30){
     const bytes=JSON.stringify(rows[offset]).length;
     if(records.length&&size+bytes>42000)break;
     records.push(rows[offset++]);size+=bytes;
    }
    const response=await request('/api/admin/catalog/batch',{snapshot,dataset,records},token);
    if(!response.ok)throw Error('Fixture staging failed: '+await response.text());
   }
  }
 }
 return {sqlite,DB,env,hooks,trace,catalog,normalized,request,handle,login,stage,seed,
  active:()=>sqlite.prepare('SELECT snapshot FROM catalog_current WHERE id=1').get().snapshot,
  backup:snapshot=>sqlite.prepare('SELECT * FROM catalog_backup_jobs WHERE snapshot=?').get(snapshot)||null,
  close:()=>sqlite.close()};
}
