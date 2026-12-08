// Read-only comparison: the historical Remaked case ATK vs current source model.
// Neither model establishes complete current-game damage/rounding semantics.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const historicalRates=[0,2,4,6,8,10,12,15,19,24,30];
const historicalFlat=[0,2,4,6,8,11,15,20,26,33,40];
const oldStrengthTiers=[[130,90],[120,75],[110,60],[100,50],[90,40],
 [80,32],[70,24],[60,18],[50,12],[40,8],[30,4],[20,2]];
const STR=[0,19,20,29,30,39,40,49,50,59,60,69,70,79,80,89,90,99,
 100,109,110,119,120,129,130,139,140,150];
const WEAPONS=[9,20,67,100,260];
function valid(str,w,grade){
 if(!Number.isSafeInteger(str)||str<0||str>300||
  !Number.isSafeInteger(w)||w<1||w>1000||
  !Number.isInteger(grade)||grade<0||grade>10)
  throw Error('Invalid bounded weapon audit input');
}
function sourceTable(table){
 if(!table||typeof table!=='object'||Array.isArray(table)||
  Object.keys(table).length!==10)
  throw Error('Expected exactly ten OS weapon refinement grades');
 for(let grade=1;grade<=10;grade++){
  const tier=table[String(grade)];
  if(!tier||Object.keys(tier).sort().join(',')!=='flat,ratio'||
   !Number.isSafeInteger(tier.flat)||tier.flat<0||tier.flat>1000||
   !Number.isSafeInteger(tier.ratio)||tier.ratio<0||tier.ratio>100)
   throw Error('Unknown OS refinement source tier '+grade);
 }
}
export function legacyWeaponStage({str,weaponBase:w,grade}){
 valid(str,w,grade);
 const strengthPercent=oldStrengthTiers.find(([at])=>str>=at)?.[1]??0;
 const ref=Math.floor(w*historicalRates[grade]/100)+historicalFlat[grade];
 // Remaked js/calc.js case ATK, no buffs, Honor, skill/caster conditions.
 return Math.ceil(Math.floor(str/2)+(w+ref)*(100+strengthPercent)/100);
}
export function currentWeaponStage({str,weaponBase:w,grade,weaponPlus}){
 valid(str,w,grade);sourceTable(weaponPlus);
 const strengthPercent=Math.floor(Math.floor(str/10)**2/2);
 const ref=grade?Math.floor(w*weaponPlus[grade].ratio/100)+weaponPlus[grade].flat:0;
 return Math.floor(str/2)+Math.floor(w*(100+strengthPercent)/100)+ref;
}
export function auditWeaponStages({weaponPlus,calculator,includeRows=false}={}){
 sourceTable(weaponPlus);
 if(typeof calculator?.weaponAttackPreview!=='function')
  throw Error('Real Studio calculator is required');
 let inspected=0,different=0,gradeZero=0,gradeTen=0;
 const rows=[];let example=null;
 for(const str of STR)for(const weaponBase of WEAPONS)for(let grade=0;grade<=10;grade++){
  const expected=currentWeaponStage({str,weaponBase,grade,weaponPlus});
  const real=calculator.weaponAttackPreview({str,weapon:{W:weaponBase},grade,weaponPlus});
  if(!real||real.known!==expected||real.verified!==false)
   throw Error('Real source model diverged or claimed verification: '+str+'/'+weaponBase+'/'+grade);
  const old=legacyWeaponStage({str,weaponBase,grade});
  inspected++;
  if(old!==expected){different++;if(grade===0)gradeZero++;if(grade===10)gradeTen++;}
  const row={str,weaponBase,grade,remakedLegacy:old,studioSourceModel:expected};
  if(str===120&&weaponBase===100&&grade===10)example=row;
  if(includeRows)rows.push(row);
 }
 return {source:'Remaked case ATK vs checked-in OS weaponPlus',
  historicalGitBlob:'10422f21b61acba0e2c69f17f65e57a2230b84bc',
  modelStatus:'unverified-final-attack',serverParityProved:false,
  vectorCount:inspected,modelMatches:inspected,differentFromRemaked:different,
  noGradeDifferent:gradeZero,gradeTenDifferent:gradeTen,example,
  ...(includeRows?{rows}:{})};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const source=JSON.parse(readFileSync(new URL('../data/os/tables.json',import.meta.url),'utf8'));
 const host={};
 Function('window',readFileSync(new URL('../pandora-os-character-calculator.js',import.meta.url),'utf8'))(host);
 console.log(JSON.stringify(auditWeaponStages({weaponPlus:source.weaponPlus,
  calculator:host.PandoraOSCalculator,includeRows:process.argv.includes('--all')}),null,2));
}
