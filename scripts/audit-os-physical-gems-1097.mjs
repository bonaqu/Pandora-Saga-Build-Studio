#!/usr/bin/env node
// Offline comparison with the current primary physical-gem base function.
// No network, credentials, target-damage execution or file writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const sourceUrl='https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js';
const expectedSha='1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455';
const usage='Usage: node scripts/audit-os-physical-gems-1097.mjs --source /path/to/BuildCalculator-B87CSUEA.js';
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
const start=source.indexOf('const y='),constantsEnd=source.indexOf('function F(');
const functionStart=source.indexOf('function Mt(');
assert.ok(start>=0&&constantsEnd>start&&functionStart>constantsEnd);
// The pinned source's Mt body contains no quoted braces. Extract the exact
// original function, including its returned object, without rewriting it.
let end=source.indexOf('{',functionStart),depth=0;
assert.ok(end>functionStart);
do{
 if(source[end]==='{')depth++;
 else if(source[end]==='}')depth--;
 end++;
}while(depth>0&&end<source.length);
assert.equal(depth,0);
assert.ok(source.includes('m.gem==="PHYSICAL"&&m.aura!=="NONE"&&(m.plus||0)>=1'),
 'The primary caller must guard physical, nonempty, refined weapon gems');
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
vm.runInContext(source.slice(start,constantsEnd)+source.slice(functionStart,end)+
 ';globalThis.primary=Mt;',context,{timeout:2000,filename:'pinned-physical-gem-base.js'});
const host={};
Function('window',readFileSync(new URL('../pandora-os-character-calculator.js',import.meta.url),'utf8'))(host);
const rows=[],differences=[];
for(const [element,primaryElement] of [
 ['fire','FIRE'],['ice','COLD'],['lightning','LIGHTNING'],
 ['poison','POISON'],['light','HOLY'],['dark','DARK']
]){
 const values=[];
 for(let grade=1;grade<=10;grade++){
  const expected=context.primary(primaryElement,grade)?.val;
  assert.ok(Number.isSafeInteger(expected)&&expected>0);
  const actual=host.PandoraOSCalculator.gemstonePreview([
   {slot:'weapon',itemId:1483,grade,gem:{type:'physical',element}}
  ]).auras[element];
  values.push(expected);
  if(actual!==expected)differences.push({element,grade,expected,actual});
 }
 assert.deepEqual(host.PandoraOSCalculator.gemstonePreview([
  {slot:'weapon',itemId:1483,grade:0,gem:{type:'physical',element}}
 ]).auras,{},'Unrefined '+element+' is excluded by the primary caller');
 rows.push({element,primaryElement,values});
}
console.log(JSON.stringify({sourceUrl,sha256,bytes:bytes.length,
 vectors:60,zeroGradeControls:6,mismatches:differences.length,differences,rows,
 scope:'Physical weapon-gem base only; no target, resistance, spread, status chance, armor or magical-gem inference'
},null,2));
if(differences.length)process.exitCode=1;
