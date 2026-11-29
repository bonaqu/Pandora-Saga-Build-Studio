import test from 'node:test';
import assert from 'node:assert/strict';
import {assessBranchRetention} from '../scripts/branch-retention-postflight.mjs';
const repo='bonaqu/Pandora-Saga-Build-Studio',base='bonaqu_projects';
const open=branch=>({state:'open',head:{ref:branch,repo:{full_name:repo}},
 base:{ref:base,repo:{full_name:repo}}});
test('a completed release with just protected production passes',()=>{
 assert.equal(assessBranchRetention([base],[]).ok,true);
});
test('a temporary branch is allowed only for a currently open protected PR',()=>{
 const result=assessBranchRetention([base,'fix/1011-test'],[open('fix/1011-test')]);
 assert.equal(result.ok,true);
 assert.deepEqual(result.activePrBranches,['fix/1011-test']);
 assert.deepEqual(result.unexpected,[]);
});
test('unmerged development branches without an open PR are not quietly ignored',()=>{
 const result=assessBranchRetention([base,'catalog/orphan'],[]);
 assert.equal(result.ok,false);
 assert.deepEqual(result.unexpected,['catalog/orphan']);
});
test('closed, fork and wrong-base PRs cannot exempt local orphans',()=>{
 for(const bad of [
  {...open('catalog/orphan'),state:'closed'},
  {...open('catalog/orphan'),head:{ref:'catalog/orphan',repo:{full_name:'other/repo'}}},
  {...open('catalog/orphan'),base:{ref:'staging',repo:{full_name:repo}}}
 ]){
  assert.equal(assessBranchRetention([base,'catalog/orphan'],[bad]).ok,false);
 }
});
test('fail safely if the default branch is absent or branch listing corrupt',()=>{
 assert.equal(assessBranchRetention([],[]).ok,false);
 assert.equal(assessBranchRetention([base,base],[]).ok,false);
 assert.equal(assessBranchRetention([base],null).ok,false);
});
