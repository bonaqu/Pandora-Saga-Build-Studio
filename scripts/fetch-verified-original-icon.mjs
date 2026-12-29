// Explicit, testable read-only resolver for authentic OS icon bytes.
// It never guesses filenames, follows redirects, accepts unrelated /img or
// /uploads media, or treats an HTTP 200 HTML SPA fallback as a real image.
import {isWebP,originalIconUrls} from './icon-utils.mjs';
export const MAX_ORIGINAL_ICON_BYTES=3_000_000;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function fetchVerifiedOriginalIcon(kind,stem,{
 version=null,fetchImpl=fetch,retries=2,timeoutMs=14000,wait=sleep
}={}){
 if(typeof fetchImpl!=='function'||typeof wait!=='function'||
  !Number.isInteger(retries)||retries<0||retries>3||
  !Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)
  throw Error('Invalid original image fetch options');
 if(version!==null&&!/^[a-f0-9]{6,32}$/i.test(version))throw Error('Invalid original version');
 const urls=originalIconUrls(kind,stem).map(url=>version?url+'?v='+version:url);
 const attempts=[];
 for(const url of urls){
  let missing=false,failure=null;
  for(let attempt=0;attempt<=retries;attempt++){
   try{
    const response=await fetchImpl(url,{
     method:'GET',redirect:'error',signal:AbortSignal.timeout(timeoutMs)
    });
    if(response?.status===404){missing=true;break;}
    if(response?.status!==200||response.ok!==true)
     throw Error('HTTP '+String(response?.status??'unknown'));
    const length=response.headers?.get?.('content-length');
    if(length&&/^\d+$/.test(length)&&Number(length)>MAX_ORIGINAL_ICON_BYTES)
     throw Error('Original WebP exceeds size limit');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length>MAX_ORIGINAL_ICON_BYTES)
     throw Error('Original WebP exceeds size limit');
    if(!isWebP(bytes))
     throw Error('Response is not a verified RIFF/WebP image');
    return {bytes,url,error:null,attempts:[...attempts,{url,status:'found'}]};
   }catch(error){
    failure=String(error?.message||error);
    if(attempt<retries)await wait(400*(attempt+1));
   }
  }
  attempts.push(missing?{url,status:'HTTP 404'}:
   {url,status:'failed',reason:failure||'unavailable'});
 }
 // Only two observed HTTP 404s constitute confirmed absence across both
 // verified canonical hosts; a rate limit, HTML fallback or server error is
 // not a verified absence. The manifest never stores untrusted image data.
 const all404=attempts.every(row=>row.status==='HTTP 404');
 return {bytes:null,url:null,
  error:all404?'HTTP 404':
   'Source lookup incomplete: '+attempts.filter(x=>x.status!=='HTTP 404')
    .map(x=>x.url+' ('+x.reason+')').join('; '),
  attempts};
}
