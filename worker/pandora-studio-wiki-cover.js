// The shared cover is a single owner override. Only this key can hold pixels.
// The cap includes the crop metadata and bounds both sides of a CAS update.
export const WIKI_COVER_KEY='visual.wikiCover';
export const WIKI_COVER_LIMIT=96000;
const prefix='data:image/webp;base64,';
const inRange=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

// Check the WebP container and dimensions without decoding raster pixels on
// the Worker. Canvas emits a still VP8/VP8L frame, sometimes with ICC and alpha.
// Restrict the extended form to those chunks, in order, and reject animations,
// metadata, unbounded sizes, and extra frames or bytes after the first frame.
function stillWebP(src){
 if(typeof src!=='string'||!src.startsWith(prefix))return false;
 const encoded=src.slice(prefix.length);
 let bytes;
 try{bytes=atob(encoded)}catch{return false}
 if(btoa(bytes)!==encoded||bytes.slice(0,4)!=='RIFF'||bytes.slice(8,12)!=='WEBP')return false;
 const u8=i=>bytes.charCodeAt(i);
 const u16=i=>u8(i)+u8(i+1)*256;
 const u24=i=>u16(i)+u8(i+2)*65536;
 const u32=i=>u24(i)+u8(i+3)*16777216;
 if(u32(4)!==bytes.length-8)return false;
 let p=12;
 function chunk(tag,min,max=bytes.length){
  if(p+8>bytes.length||bytes.slice(p,p+4)!==tag)return 0;
  const length=u32(p+4),start=p+8,end=start+length;
  if(length<min||length>max||end>bytes.length||((length&1)&&bytes[end]!=='\0'))return 0;
  p=end+(length&1);
  return start;
 }
 const extended=chunk('VP8X',10,10);
 let alpha=false,width,height;
 if(extended){
  const flags=u32(extended);
  if(flags&~0x30)return false;
  if((flags&0x20)&&!chunk('ICCP',128,8192))return false;
  alpha=Boolean(flags&0x10);
  width=1+u24(extended+4);
  height=1+u24(extended+7);
 }
 let w,h;
 const lossless=chunk('VP8L',6);
 if(lossless){
  const dimensions=u32(lossless+1);
  if(u8(lossless)!==0x2f||dimensions>>>29)return false;
  w=1+(dimensions&0x3fff);h=1+((dimensions>>>14)&0x3fff);
 }else{
  if(alpha&&!chunk('ALPH',2))return false;
  const frame=chunk('VP8 ',11);
  if(!frame||(u8(frame)&0x19)!==0x10||u24(frame+3)!==0x2a019d)return false;
  w=u16(frame+6);h=u16(frame+8);
 }
 return p===bytes.length&&inRange(w,1,960)&&inRange(h,1,960)&&
  (!extended||(width===w&&height===h));
}

export function validWikiCover(value){
 if(typeof value!=='string'||value.length>WIKI_COVER_LIMIT)return false;
 let cover;
 try{cover=JSON.parse(value)}catch{return false}
 if(!cover||typeof cover!=='object'||Array.isArray(cover)||
  Object.keys(cover).sort().join(',')!=='mode,shape,src,x,y,zoom')return false;
 const {mode,shape,src,x,y,zoom}=cover;
 return ['cover','contain'].includes(mode)&&['oval','arch','panel'].includes(shape)&&
  inRange(x,-1000,1000)&&inRange(y,-1000,1000)&&inRange(zoom,100,450)&&
  stillWebP(src)&&JSON.stringify(cover)===value;
}
