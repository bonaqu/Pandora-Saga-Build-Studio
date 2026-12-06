// Read-only release guard for the live Worker. Never posts or mutates D1.
const worker='https://ps-build-studio-cloud.bonaqu.workers.dev';
const origin='https://bonaqu.github.io';
const key='f'.repeat(64);
// Pages and Worker publish independently. The deploy job requires the new
// marker after upload; an earlier Pages readiness run only reports its state.
const requireCreatedAt=process.argv.includes('--require-created-at');
const requireAtomicCapacity=process.argv.includes('--require-atomic-capacity');
const required=['buildLibraryRequiresAccount','sharedPreviewRequiresAccount',
 'legacyAccountImportPreview',...(requireCreatedAt?['buildLibraryCreatedAt']:[]),
 ...(requireAtomicCapacity?['buildLibraryAtomicCapacity']:[])];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function get(path,token=null){
 // A transient 15s read timeout is not proof that the Worker allows guests.
 // Retry transport failures only; never convert a 403/500/405 into HTTP 401.
 for(let retry=0;retry<3;retry++){
  try{
   return await fetch(worker+path,{
    method:'GET',
    headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{})},
    cache:'no-store',signal:AbortSignal.timeout(15000)
   });
  }catch(error){
   if(retry===2)throw Error('Read-only Worker check failed: '+path,{cause:error});
   await pause(500*(retry+1));
  }
 }
}
let capabilities=null;
for(let attempt=0;attempt<30;attempt++){
 try{
  const r=await get('/api/runtime-capabilities');
  if(r.ok)capabilities=await r.json();
  if(required.every(k=>capabilities?.[k]===true))break;
 }catch(err){
  if(attempt===29)throw err;
 }
 if(attempt<29)await pause(5000);
}
if(!required.every(k=>capabilities?.[k]===true))
 throw Error('Production Worker has not deployed the required build-library capabilities');
console.log('OK live account-only Worker capability markers');
console.log((capabilities?.buildLibraryCreatedAt===true?'OK ':'WARN ')+
 'Worker creation-date preservation '+(capabilities?.buildLibraryCreatedAt===true?
  'confirmed':'not yet deployed; the compatible client retains known local dates'));
console.log((capabilities?.buildLibraryAtomicCapacity===true?'OK ':'WARN ')+
 'Worker atomic capacity '+(capabilities?.buildLibraryAtomicCapacity===true?
  'confirmed':'not yet deployed; the compatible client checks local library capacity'));
const attempts=[
 {path:'/api/library',type:'anonymous library'},
 {path:'/api/library',token:key,type:'legacy guest-key library'},
 {path:'/api/shared/A1234567890',type:'anonymous shared build'},
 {path:'/api/shared/A1234567890',token:key,type:'legacy guest-key shared build'},
 {path:'/api/library/legacy-preview',token:key,type:'guest-key migration preview'}
];
for(const check of attempts){
 // Pages can finish first while the Worker deploy is still in progress.
 // The previous Worker returned 405 for guest GET legacy-preview. Retry only
 // that known transient response; never accept an old Worker as healthy.
 let status=0;
 for(let attempt=0;attempt<24;attempt++){
  const response=await get(check.path,check.token);
  status=response.status;
  if(status===401)break;
  if(check.path!=='/api/library/legacy-preview'||status!==405||attempt===23)break;
  await pause(3000);
 }
 if(status!==401)
  throw Error(check.type+' expected HTTP 401; received '+status);
 console.log('OK denied '+check.type+' (HTTP 401)');
}
console.log('Account-only Worker checks passed; no D1 writes or account access performed');
