import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skillCatalog=JSON.parse(read('data/os/skills.json'));
const english=JSON.parse(read('data/os/strings.en.json'));
test('three Honor tome titles match the current RU and EN game snapshots, not old legacy names',()=>{
 const source=[
  [950000003,'Том огня','Tome of the Inferno','EP_ELEMENT_DAMAGE_SCALE_FIRE'],
  [950000004,'Том бури','Tome of the Blizzard','EP_ELEMENT_DAMAGE_SCALE_COLD'],
  [950000005,'Том грозы','Tome of the Fulmination','EP_ELEMENT_DAMAGE_SCALE_LIGHTNING']
 ];
 for(const [id,ru,en,ep] of source){
  assert.equal(skillCatalog[String(id)].name,ru);
  assert.equal(english.skills[String(id)].n,en);
  assert.equal(skillCatalog[String(id)].funcs.at(-1).ep,ep);
  assert.deepEqual(skillCatalog[String(id)].funcs.at(-1).fv1,[0,0,0,5]);
 }
});
test('Book Honor selection uses D1 Russian/English skill name, numeric effect has no new card',()=>{
 const book=read('pandora-studio-hero-book.js');
 assert.match(book,/gameTerms\.skills\?\.\[String\(950000000\+id\)\]\?\.name/);
 assert.match(book,/gameTerms\.englishSkills\?\.\[String\(950000000\+id\)\]\?\.n/);
 assert.doesNotMatch(book,/hitResult\.honorAverageGain|targetMonsterId/);
 assert.match(book,/Титул чести/);
 assert.doesNotMatch(book,/stage-material-actions|function materialSkillResults\(/);
});
