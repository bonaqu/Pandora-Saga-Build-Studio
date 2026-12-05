#!/usr/bin/env node
// Offline comparison with an explicitly downloaded, SHA-256-pinned primary
// OS asset. Reads only local files; no network, credentials or file writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const sourceUrl='https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js';
const expectedSha='1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455';
const usage='Usage: node scripts/audit-os-physical-attack-1096.mjs --source /path/to/BuildCalculator-B87CSUEA.js';
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--help'){
 console.log(usage);
 process.exit(0);
}
if(args.length!==2||args[0]!=='--source'||!args[1]){
 console.error(usage);
 process.exit(1);
}

const bytes=readFileSync(args[1]);
const sha256=createHash('sha256').update(bytes).digest('hex');
// Verify the entire upstream file BEFORE executing any part of it. A new
// upstream revision requires inspection and a separately recorded audit.
assert.equal(sha256,expectedSha,'Unreviewed OS asset: SHA-256 does not match');
assert.equal(bytes.length,39952,'Unexpected primary asset length');
const source=bytes.toString('utf8');
const start=source.indexOf('const y='),end=source.indexOf('function Fe(');
assert.ok(start>=0&&end>start,'Expected standalone numerical prefix');
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
vm.runInContext(source.slice(start,end)+';globalThis.OS={pt,we,dt};',context,
 {timeout:2000,filename:'pinned-os-build-calculator-numerical-prefix.js'});

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
const calc=host.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const weapons=Object.values(items).filter(item=>
 item.slot==='weapon'&&Number.isSafeInteger(item.W)&&item.W>=0);
assert.ok(weapons.length>0,'Current catalog must contain physical weapon values');
const strengths=[1,19,20,49,50,59,60,69,70,71,72,79,80,89,90,99,100,
 109,110,119,120,129,130,139,140,149,150,159,160,169,170,179,180,
 189,190,199,200];
let vectors=0,mismatches=0;
const examples=[];
for(const weapon of weapons)for(const str of strengths)for(let grade=0;grade<=10;grade++){
 const official=context.OS.pt([10,str,72,40,5,1],45,
  {...weapon,plus:grade,gem:'PHYSICAL'},56,tables.weaponPlus,context.OS.we());
 const studio=calc.weaponAttackPreview({str,weapon,grade,weaponPlus:tables.weaponPlus});
 vectors++;
 if(!studio||official.damage_rate!==studio.known){
  mismatches++;
  if(examples.length<20)examples.push({itemId:weapon.id,str,grade,
   primary:official.damage_rate,studio:studio?.known??null});
 }
}
// The actual character's flat equipment ATK and matching Strong Arms rate
// are explicit inputs. The published web minimum is a different model from
// the observed client-sheet minimum; do not compare or overwrite that model.
const modifiers=context.OS.dt([{func:'EP_DAMAGERATE_CONST',a:11}]);
modifiers.weapon.damageRate.s=12;
const enkidu=context.OS.pt([10,72,72,40,5,1],45,
 {...items[1483],plus:8,gem:'PHYSICAL'},56,tables.weaponPlus,modifiers);
assert.equal(enkidu.damage_max,219);
assert.equal(enkidu.damage_min,187);
console.log(JSON.stringify({sourceUrl,sha256,bytes:bytes.length,
 weapons:weapons.length,strengths,physicalGrades:[0,1,2,3,4,5,6,7,8,9,10],
 vectors,mismatches,examples,
 enkiduPrimary:{maximum:enkidu.damage_max,webMinimum:enkidu.damage_min},
 scope:'Base physical weapon attack only; no class legality, server parity, percentage stacking, honor or mounted claims'
},null,2));
if(mismatches)process.exitCode=1;
