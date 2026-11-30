// Retry only transient Cloudflare API failures when publishing the SAME Worker code.
// This command never applies D1 migrations or modifies D1 records.
// A failed API response may arrive after an upload: retrying the identical source
// with --keep-vars is safe, and the protected workflow verifies live capabilities.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export const DEPLOY_ATTEMPTS=3;
export const RETRY_DELAYS_MS=Object.freeze([15000,45000]);

export function isTransientDeployFailure(output){
 const text=String(output||'');
 return /\b(?:429\s+Too Many Requests|500\s+Internal Server Error|502\s+Bad Gateway|503\s+Service Unavailable|504\s+Gateway Timeout|ETIMEDOUT|ECONNRESET|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT)\b/i.test(text)||
  /upstream connect error|disconnect\/reset before headers|reset reason:\s*connection termination/i.test(text);
}

export async function runDeployWithRetry({run,wait,logger,maxAttempts=DEPLOY_ATTEMPTS}){
 if(typeof run!=='function'||typeof wait!=='function'||!logger||
  !Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>DEPLOY_ATTEMPTS)
  throw new TypeError('Invalid guarded Worker deployment runner');
 for(let attempt=1;attempt<=maxAttempts;attempt++){
  const result=await run();
  if(result?.exitCode===0){
   logger.info?.('Worker deployment command succeeded on attempt '+attempt+'/'+maxAttempts);
   return {attempts:attempt};
  }
  const transient=isTransientDeployFailure(result?.transcript);
  if(!transient||attempt===maxAttempts){
   throw new Error('Worker deployment did not complete ('+
    (transient?'transient API failure after '+attempt+' attempts':'non-retryable error')+
    ', exit '+String(result?.exitCode??'unknown')+'). Live Worker was NOT verified.');
  }
  const delay=RETRY_DELAYS_MS[attempt-1];
  logger.warn?.('Cloudflare transient API failure on Worker deploy attempt '+
   attempt+'/'+maxAttempts+'; retry identical code after '+delay/1000+'s');
  await wait(delay);
 }
 throw new Error('Unexpected deployment retry control flow');
}

function deploySameWorkerCode(){
 return new Promise((resolveResult,reject)=>{
  const executable=process.platform==='win32'?'npx.cmd':'npx';
  const command=spawn(executable,
   ['--yes','wrangler@4','deploy','--keep-vars'],{
    cwd:process.cwd(),env:process.env,stdio:['ignore','pipe','pipe']
   });
  let transcript='';
  const collect=(stream,target)=>stream.on('data',chunk=>{
   target.write(chunk);
   transcript=(transcript+String(chunk)).slice(-24000);
  });
  collect(command.stdout,process.stdout);
  collect(command.stderr,process.stderr);
  command.on('error',reject);
  command.on('close',(exitCode,signal)=>resolveResult({
   exitCode:exitCode??1,signal,transcript
  }));
 });
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 await runDeployWithRetry({
  run:deploySameWorkerCode,
  wait:ms=>new Promise(done=>setTimeout(done,ms)),
  logger:console
 }).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
 });
}
