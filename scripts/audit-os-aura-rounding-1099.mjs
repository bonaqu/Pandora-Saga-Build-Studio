#!/usr/bin/env node
// Offline comparison of the independent additive aura stage. The whole
// reviewed asset is hashed, but no imports or target functions are executed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const sourceUrl='https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js';
const expectedSha='1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455';
const usage='Usage: node scripts/audit-os-aura-rounding-1099.mjs --source /path/to/BuildCalculator-B87CSUEA.js';
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--help'){
 console.log(usage);process.exit(0);
}
if(args.length!==2||args[0]!=='--source'||!args[1]){
 console.error(usage);process.exit(1);
}
const bytes=readFileSync(args[1]);
const sha256=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256,expectedSha,'Unreviewed primary asset: SHA-256 does not match');
assert.equal(bytes.length,39952);
const source=bytes.toString('utf8');
assert.ok(source.includes('EP_AURADAMAGE:{target:"auraDamage"}'));
assert.ok(source.includes('case"auraDamage":c==="scale"?t.auraDamage.s+=n:t.auraDamage.c+=n;'));
assert.ok(source.includes('{auraScale:i.auraDamage.s,auraConst:i.auraDamage.c}'));
// Read the enclosing function only to establish the stage boundary. Do not
// execute xe, Ct, resistance, spread, a target object or the later clamp.
const start=source.indexOf('function xe('),end=source.indexOf('function Ct(');
assert.ok(start>=0&&end>start);
const surrounding=source.slice(start,end);
const expression=surrounding.match(/let c=H\(\((e\+H\(\(n\.auraScale\|\|0\)\*e\/100\)\+\(n\.auraConst\|\|0\))\)\*\(100-i\)\/100\);/)?.[1];
const trunc=source.match(/H=e=>Math\.trunc\(e\)/)?.[0];
assert.ok(expression&&trunc,'The reviewed independent source stage must remain identifiable');
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
vm.runInContext('const '+trunc+';globalThis.primary=(e,n)=>('+expression+');',
 context,{timeout:2000,filename:'pinned-independent-aura-stage.js'});
const host={};
Function('window',readFileSync(new URL('../pandora-os-character-calculator.js',import.meta.url),'utf8'))(host);
const values={
 fire:[3,4,5,7,9,12,15,18,22,26],
 ice:[1,2,3,5,6,9,11,14,16,20],
 lightning:[5,6,8,11,14,18,23,28,34,41],
 poison:[1,2,3,5,6,9,11,14,16,20],
 light:[4,5,7,9,12,16,20,24,30,36],
 dark:[4,5,7,9,12,16,20,24,30,36]
};
const differences=[];
let vectors=0;
for(const [element,bases] of Object.entries(values))for(const [index,base] of bases.entries())
 for(const flat of [-3,0,2,22])for(const rate of [-25,-2,0,20,50,54,58,100]){
  const expected=context.primary(base,{auraScale:rate,auraConst:flat});
  const result=host.PandoraOSCalculator.auraDamagePreview({
   gemstones:{auras:{[element]:base}},
   records:[['fixture:numeric-aura-channels',{effects:[
    {func:'EP_AURADAMAGE_CONST',a:flat},
    {func:'EP_AURADAMAGE_SCALE',a:rate}
   ]},0]]});
  const actual=result.elements[element]?.known;
  assert.equal(result.verified,false);
  if(actual!==expected)differences.push({element,grade:index+1,base,flat,rate,expected,actual});
  vectors++;
 }
console.log(JSON.stringify({sourceUrl,sha256,bytes:bytes.length,expression,
 vectors,mismatches:differences.length,differences,
 scope:'Shared percentage/flat stage applied to base weapon auras only. No target, resistance, spread, final hit clamp or external caster formula execution.'
},null,2));
if(differences.length)process.exitCode=1;
