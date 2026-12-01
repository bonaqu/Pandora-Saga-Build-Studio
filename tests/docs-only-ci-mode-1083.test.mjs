import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 isDocumentationPath,pureDocumentationPaths,docsOnlyImpact
} from '../scripts/docs-ci-mode.mjs';
import {selectBrowserSuite} from '../scripts/select-browser-suite.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const candidate=(paths,status='M',mode='100644')=>({
 event:'pull_request',parents:2,changes:paths.map(path=>({path,status,mode}))
});

test('docs-only PR: allow only normal markdown sources under docs or recognized root documents',()=>{
 const paths=['README.md','ROADMAP.md','CHANGELOG.md','AGENTS.md',
  'docs/ISSUES_ACCEPTANCE_MATRIX_2026-11-09.md',
  'docs/history/agents/README.md'];
 for(const path of paths)assert.equal(isDocumentationPath(path),true,path);
 assert.equal(pureDocumentationPaths(paths),true);
 assert.equal(docsOnlyImpact(candidate(paths)),true);
 assert.equal(selectBrowserSuite(paths),'docs');
});

test('docs-only PR: source, tests, configuration and front-end changes always demand full Node',()=>{
 const hazardous=[
  'index.html','site-version.json','package.json','worker/index.js',
  '.github/workflows/quality.yml','.github/workflows/browser-smoke.yml',
  'scripts/release-version.mjs','scripts/docs-ci-mode.mjs','tests/foo.test.mjs',
  'data/os/items.json','assets/game-image.webp','pandora-studio-theme.css',
  'pandora-studio-app.js','docs/embedded.html','docs/config.json',
  'docs/../worker/index.js','docs/../README.md','docs/./README.md',
  'docs/.metadata/README.md','docs/README.md/asset.js'
 ];
 for(const path of hazardous){
  assert.equal(isDocumentationPath(path),false,path);
  assert.equal(docsOnlyImpact(candidate(['README.md',path])),false,path);
  assert.notEqual(selectBrowserSuite(['README.md',path]),'docs',path);
 }
});

test('docs-only PR: fail closed on empty, duplicate, unknown event, merge, rename or file mode',()=>{
 assert.equal(docsOnlyImpact(candidate([])),false);
 assert.equal(docsOnlyImpact(candidate(['README.md','README.md'])),false);
 assert.equal(docsOnlyImpact({...candidate(['README.md']),event:'push'}),false);
 assert.equal(docsOnlyImpact({...candidate(['README.md']),parents:1}),false);
 assert.equal(docsOnlyImpact({...candidate(['README.md']),parents:3}),false);
 for(const status of ['D','R100','C100','T','U','M100'])
  assert.equal(docsOnlyImpact(candidate(['docs/README.md'],status)),false,status);
 for(const mode of ['100755','120000','160000'])
  assert.equal(docsOnlyImpact(candidate(['README.md'],'M',mode)),false,mode);
 assert.equal(docsOnlyImpact({event:'pull_request',parents:2,changes:null}),false);
 assert.equal(docsOnlyImpact({event:'pull_request',parents:2,changes:[null]}),false);
 const huge=Array.from({length:65},(_,i)=>'docs/entry-'+i+'.md');
 assert.equal(docsOnlyImpact(candidate(huge)),false);
});

test('docs-only PR: keep release key and catalog-only flows outside this lane',()=>{
 assert.notEqual(selectBrowserSuite(['README.md','index.html'],
  {releaseOnlyFiles:['index.html']}),'docs');
 assert.equal(selectBrowserSuite(['pandora-studio-theme.css']),'layout');
 assert.equal(selectBrowserSuite(['pandora-studio-ui-locale.js']),'quick');
 assert.equal(selectBrowserSuite(['data/os/items.json']),'full');
});

test('docs-only PR: mandatory Node and Chromium status checks still execute',()=>{
 const quality=read('.github/workflows/quality.yml');
 const browser=read('.github/workflows/browser-smoke.yml');
 const smoke=read('tests/browser-smoke.mjs');
 assert.match(quality,/Run full Node test suite \(all code and unknown PR changes\)/);
 assert.match(quality,/steps\.docs\.outputs\.mode != 'docs'/);
 assert.match(quality,/node --test tests\/docs-only-ci-mode-1083\.test\.mjs/);
 assert.match(quality,/npm run release:check/);
 assert.match(quality,/node --check scripts\/check-live-d1-ephemeral\.mjs/);
 assert.match(browser,/node tests\/browser-smoke\.mjs --docs/);
 assert.match(browser,/Choose full or targeted browser regression suite/);
 assert.match(smoke,/const selected=docs\?\[\]:/);
 assert.match(smoke,/if\(!reduced\)await runEncyclopediaPerformanceSmoke/);
 assert.match(smoke,/Chromium desktop smoke passed/);
 assert.match(smoke,/Chromium mobile smoke passed/);
});
