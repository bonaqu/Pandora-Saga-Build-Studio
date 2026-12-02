import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Wiki skill-insights source is removed from guest HTML, with only a tiny loader',()=>{
 const html=read('index.html');
 const release=JSON.parse(read('site-version.json')).release;
 assert.match(release,/^\d{4}\.\d{2}\.\d{2}\.\d{4}$/);
 assert.doesNotMatch(html,/<script[^>]+src="pandora-studio-wiki-skill-insights\.js\?/);
 assert.ok(html.includes('src="pandora-studio-wiki-insights-loader.js?v='+release+'"'));
 assert.equal((html.match(/<script\b[^>]+src=/g)||[]).length,54);
 assert.ok(read('pandora-studio-wiki-skill-insights.js').length>30000);
});

test('Wiki insights loader uses pinned same-origin source with bounded timeout and retry',()=>{
 const source=read('pandora-studio-wiki-insights-loader.js');
 for(const pattern of [
  /document\.currentScript/,
  /new URL\(self\.src,document\.baseURI\)/,
  /if\(base\.origin!==location\.origin\)throw/,
  /const path='pandora-studio-wiki-skill-insights\.js'/,
  /new URL\(path\+base\.search,base\)/,
  /url\.origin!==base\.origin\|\|directory\(url\.pathname\)!==directory\(base\.pathname\)/,
  /element\.async=false/,
  /element\.dataset\.wikiInsightsLazy='true'/,
  /element\.onerror=\(\)=>finish/,
  /setTimeout\(\(\)=>finish\(Error\('Wiki insights download timed out'\)\),20000\)/,
  /if\(pending\)return pending/,
  /pending=download\(\)\.then/,
  /error=>\{pending=null;throw error\}/,
  /root\.PandoraWikiInsightsLoader=Object\.freeze\(\{ensure,ready\}\)/
 ])assert.match(source,pattern);
 assert.doesNotMatch(source,/fetch\(|Authorization|Bearer |\/api\/|CLOUDFLARE_API_TOKEN/);
});

test('Wiki index never hides missing verified skill evidence as empty optional results',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('async function loadWiki(){'),end=app.indexOf('\nfunction wikiPosition()',start);
 assert.ok(start>=0&&end>start,'Wiki loader must remain inspectable');
 const body=app.slice(start,end);
 assert.match(body,/const insightsLoader=window\.PandoraWikiInsightsLoader/);
 assert.match(body,/const insightsPending=insightsLoader\.ensure\(\)/);
 assert.match(body,/\.then\(\(\)=>\(\{ok:true\}\),error=>\(\{ok:false,error\}\)\)/);
 assert.ok(body.indexOf('const insightsPending=')<body.indexOf('window.PandoraWikiCatalog.load('));
 assert.match(body,/const insightsOutcome=await insightsPending/);
 assert.match(body,/if\(!insightsOutcome\.ok\)throw insightsOutcome\.error/);
 assert.ok(body.indexOf('if(!insightsOutcome.ok)')<
  body.indexOf('const index=window.PandoraWikiData.build(resolved)'));
 assert.match(app,/text:wt\('Повторить загрузку','Retry loading'\)/);
 assert.match(app,/void drawWhenCurrent\(\)\.catch\(showWikiLoadError\)/);
});

test('full Chromium exercises real on-demand script, 404 recovery, caching and no D1 writes',()=>{
 const testSource=read('tests/browser-wiki-insights-lazy-1090.mjs');
 assert.match(read('tests/browser-smoke.mjs'),/wiki-insights-lazy-1090/);
 for(const pattern of [
  /assert\.equal\(requests\.length,0/,
  /const retry=panel\.getByRole\('button',\{name:'Повторить загрузку'\}\)/,
  /assert\.equal\(requests\.length,1/,
  /await retry\.click\(\)/,
  /assert\.equal\(requests\.length,2/,
  /PandoraWikiInsightsLoader\.ready\(\)/,
  /assert\.deepEqual\(pageErrors,\[\]/,
  /assert\.equal\(remoteWrites,0/
 ])assert.match(testSource,pattern);
});
