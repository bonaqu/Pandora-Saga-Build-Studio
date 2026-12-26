/** Project-specific runtime dependency and stale-source audit. */
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const html=readFileSync(join(root,'index.html'),'utf8'),errors=[];
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(x=>x[1].split('?')[0]);
const styles=[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)]
 .map(x=>x[1].split('?')[0]);
const all=[...scripts,...styles];
if(new Set(all).size!==all.length)errors.push('Duplicate runtime URL');
for(const name of all){
 if(!/^[A-Za-z0-9_-]+\.(?:js|css)$/.test(name))errors.push('Invalid resource path: '+name);
 else if(!existsSync(join(root,name)))errors.push('Missing HTML resource: '+name);
}
// The retired hit simulator has no live runtime, global API or load path.
// Historical source-audit documents may describe it; shipped modules must not.
const retiredTargetFile='pandora-studio-target-damage.js';
if(existsSync(join(root,retiredTargetFile)))
 errors.push('Retired target-damage runtime is still present');
if(scripts.includes(retiredTargetFile))
 errors.push('Retired target-damage runtime is still loaded');
for(const name of readdirSync(root).filter(name=>name.endsWith('.js'))){
 const source=readFileSync(join(root,name),'utf8');
 if(source.includes('PandoraOSTargetDamage')||source.includes(retiredTargetFile))
  errors.push('Retired target-damage dependency in '+name);
}
const required=[
 ['pandora-studio-origin-model.js','pandora-studio-app.js'],
 ['pandora-studio-attribute-progression.js','pandora-studio-app.js'],
 ['pandora-os-character-calculator.js','pandora-studio-app.js'],
 ['pandora-studio-enchantment.js','pandora-studio-equipment-ui.js'],
 ['pandora-studio-equipment-ui.js','pandora-studio-app.js'],
 ['pandora-studio-numeric-field.js','pandora-studio-hero-book-loader.js'],
 ['pandora-studio-search-field.js','pandora-studio-hero-book-loader.js'],
 ['pandora-studio-hero-book-loader.js','pandora-studio-app.js'],
 ['pandora-studio-catalog-admin-loader.js','pandora-studio-app.js'],
 ['pandora-studio-item-owner-editor.js','pandora-studio-app.js'],
 ['pandora-studio-app.js','pandora-studio-update-manager.js']
];
for(const [a,b] of required)if(scripts.indexOf(a)<0||scripts.indexOf(b)<0||
 scripts.indexOf(a)>=scripts.indexOf(b))errors.push('Bad module load order: '+a+' -> '+b);
// Preserve a second, explicit dependency graph for same-origin tools that
// must load only after owner authentication. Do not remove file/order checks
// just because the JS/CSS is no longer parser-loaded by every guest.
const lazyFiles=[
 'pandora-os-catalog-import.js','pandora-os-catalog-diff.js',
 'pandora-os-catalog-review.js','pandora-os-catalog-human-review.js',
 'pandora-studio-catalog-safety.js','pandora-os-catalog-workbench.js'
];
const lazyStyle='pandora-os-catalog-workbench.css';
const lazyLoader='pandora-studio-catalog-admin-loader.js';
const loader=readFileSync(join(root,lazyLoader),'utf8');
if(!scripts.includes(lazyLoader))errors.push('Owner catalog loader missing from eager HTML');
for(const [index,name] of lazyFiles.entries()){
 if(!existsSync(join(root,name)))errors.push('Missing lazy owner module: '+name);
 if(scripts.includes(name))errors.push('Owner-only module unexpectedly eager: '+name);
 if(!loader.includes("'"+name+"'"))errors.push('Owner loader omits module: '+name);
 if(index>0&&loader.indexOf("'"+lazyFiles[index-1]+"'")>=
  loader.indexOf("'"+name+"'"))
  errors.push('Lazy owner module order changed: '+lazyFiles[index-1]+' -> '+name);
}
if(!existsSync(join(root,lazyStyle)))errors.push('Missing lazy owner CSS: '+lazyStyle);
if(styles.includes(lazyStyle))errors.push('Owner-only CSS unexpectedly eager');
if(!loader.includes("moduleUrl('"+lazyStyle+"')"))
 errors.push('Owner loader omits lazy CSS');
for(const name of ['pandora-studio-pen-panel.js','pandora-studio-pen-panel.css']){
 if(!existsSync(join(root,name))||!loader.includes("'"+name+"'"))
  errors.push('Missing owner PEN dependency: '+name);
 if(scripts.includes(name)||styles.includes(name))
  errors.push('Owner-only PEN asset unexpectedly eager: '+name);
}
if(!loader.includes('name+loaderURL.search')||
 !loader.includes('loaderURL.origin!==location.origin'))
 errors.push('Owner loader did not preserve release cache key or same-origin restriction');
// Hero Book is shared by portrait and saved-build comparison. Keep its file,
// source URL and prerequisites covered after removing the eager script tag.
const bookFile='pandora-studio-hero-book.js';
const bookLoader=readFileSync(join(root,'pandora-studio-hero-book-loader.js'),'utf8');
if(!existsSync(join(root,bookFile)))errors.push('Missing lazy Hero Book module');
if(scripts.includes(bookFile))errors.push('Hero Book module unexpectedly eager');
if(!bookLoader.includes("new URL('"+bookFile+"'+base.search,base)")||
 !bookLoader.includes('base.origin!==location.origin')||
 !bookLoader.includes('directory(target.pathname)!==directory(base.pathname)'))
 errors.push('Hero Book loader did not preserve release URL or same-origin directory');
for(const path of ['pandora-studio-theme.css','pandora-studio-equipment-tooltip.css',
 'pandora-studio-item-owner-editor.css'])if(!styles.includes(path))errors.push('Missing CSS: '+path);
const meta=html.match(/<meta name="ps-studio-release" content="([^"]+)"/)?.[1];
for(const match of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)\?v=([^"]+))"/g))
 if(match[2]!==meta)errors.push('Asset cache version differs: '+match[1]);
const old=["app.js","style.css","account-ui.js","attribute-progression.js","build-comparison.js","build-library-merge.js","build-scope.js","enchant-model.js","equipment-plan.js","game-navigation.js","hero-path.js","item-presentation.js","origin-model.js","os-calculator.js","rules.js","skill-milestones.js","skill-progression.js","skill-results.js","stage-attributes.js","stage-item-tooltip.css","stage-item-ui.js","ui-locale.js","ui-planner.js","updates.js","wiki-catalog.js","wiki-data.js"];
function walk(dir=''){
 for(const file of readdirSync(join(root,dir),{withFileTypes:true})){
  const path=join(dir,file.name).replaceAll('\\','/');
  if(file.isDirectory()){
   if(['.git','.github','assets','node_modules','data','artifacts'].includes(file.name))continue;
   walk(path);continue;
  }
  if(!/\.(?:js|mjs|css|html|md)$/.test(path)||
   ['scripts/refactor-studio-runtime.mjs','scripts/audit-studio-dependencies.mjs'].includes(path))continue;
  const contents=readFileSync(join(root,path),'utf8');
  for(const name of old){
   const test=new RegExp('(?<![A-Za-z0-9-])'+name.replaceAll('.','\\.'));
   if(test.test(contents))errors.push('Old source reference '+name+' in '+path);
  }
 }
}
walk();
for(const file of ['data/os/meta.json','data/os/tables.json'])if(!existsSync(join(root,file)))
 errors.push('Missing protected source file: '+file);
if(errors.length){
 for(const e of errors)console.error('FAIL '+e);
 process.exitCode=1;
}else console.log('Studio graph check passed: '+scripts.length+' scripts, '+styles.length+
 ' stylesheets, '+required.length+' eager links, '+lazyFiles.length+
 ' owner-only modules and no stale filenames');
