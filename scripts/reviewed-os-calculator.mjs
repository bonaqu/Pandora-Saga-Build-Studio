// Offline provenance gate shared by the independent OS numerical audits.
// Every accepted revision was inspected separately. Unknown bytes never run;
// a familiar filename, matching length or reachable URL is not sufficient.
import {createHash} from 'node:crypto';

export const REVIEWED_OS_CALCULATORS=Object.freeze([
 Object.freeze({
  sourceUrl:'https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js',
  sha256:'1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455',
  bytes:39952,reviewedAt:'2026-12-05'
 }),
 Object.freeze({
  sourceUrl:'https://pandorasaga-os.com/assets/BuildCalculator-Bfkk3FEf.js',
  sha256:'064a0d7815683e701a3e2c8f75493f1cbab177926b660e2f2096eaf2928b6785',
  bytes:39952,reviewedAt:'2026-12-12'
 })
]);

export function verifyReviewedOsCalculator(bytes){
 if(!(bytes instanceof Uint8Array))throw new TypeError('Expected original OS asset bytes');
 const buffer=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const sha256=createHash('sha256').update(buffer).digest('hex');
 const reviewed=REVIEWED_OS_CALCULATORS.find(entry=>
  entry.sha256===sha256&&entry.bytes===buffer.length);
 if(!reviewed)throw new Error('Unreviewed OS asset: SHA-256 or length does not match');
 return {...reviewed,source:buffer.toString('utf8')};
}
