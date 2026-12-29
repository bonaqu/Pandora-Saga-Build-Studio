// Resolve the cache key in the public OS icon component. Never evaluate external
// JS, import a remote module or follow a URL supplied by the catalog.
const origin='https://pandorasaga-os.com';
async function source(path,fetchImpl,limit){
 const res=await fetchImpl(origin+path,{redirect:'error',signal:AbortSignal.timeout(14000)});
 if(!res.ok||Number(res.headers.get('content-length'))>limit)throw Error('Artwork metadata unavailable');
 const text=await res.text();
 if(text.length>limit)throw Error('Artwork metadata too large');
 return text;
}
export async function artworkVersion(fetchImpl=fetch){
 const html=await source('/',fetchImpl,100000);
 const index=html.match(/<script\b[^>]*\bsrc=["'](\/assets\/index-[a-zA-Z0-9_-]{1,60}\.js)["']/)?.[1];
 if(!index)return null;
 const app=await source(index,fetchImpl,4000000);
 const utils=app.match(/["'](assets\/uiConstants-[a-zA-Z0-9_-]{1,60}\.js)["']/)?.[1];
 if(!utils)return null;
 const code=await source('/'+utils,fetchImpl,300000);
 const name=code.match(/\.webp\?v=\$\{([a-zA-Z_][\w]{0,20})\}/)?.[1];
 if(!name)return null;
 return code.match(new RegExp('\\b'+name+'=["\']([a-f0-9]{6,32})["\']','i'))?.[1]||null;
}

