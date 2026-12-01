import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html');
const release=JSON.parse(read('site-version.json')).release;
const scripts=[...html.matchAll(/<script\b([^>]*)>/g)].map(m=>({
 attrs:m[1],offset:m.index,
 src:m[1].match(/\bsrc="([^"]+)"/)?.[1],
 deferred:/\bdefer\b/.test(m[1]),
 async:/\basync\b/.test(m[1]),
 module:/\btype="module"/.test(m[1])
}));
const external=scripts.filter(x=>x.src),module=external.find(x=>x.module);
const classics=external.filter(x=>!x.module&&!x.src.startsWith('pandora-studio-update-manager.js'));

test('startup watchdog still owns first script and blocks unverified editor',()=>{
 assert.ok(scripts.length>0);
 assert.equal(scripts[0].src,undefined,'Bootstrap watchdog must be inline');
 assert.match(html,/Bootstrap asset watchdog: fail closed/);
 assert.match(html,/const inertBefore=new Map\(\)/);
 assert.match(html,/window\.__psPrebootInert/);
 assert.match(html,/inertObserver\?\.observe\(document\.body/);
 assert.ok(scripts[0].offset<external[0].offset);
});

test('all eager classic gameplay dependencies are deferred; owner catalog is lazy',()=>{
 assert.equal(external.length,54);
 assert.equal(classics.length,52);
 assert.ok(classics.every(x=>x.deferred),'Unexpected parser-blocking classic JavaScript');
 assert.ok(classics.every(x=>!x.async),'Async would lose dependency execution order');
 assert.equal(new Set(external.map(x=>x.src)).size,external.length);
 assert.ok(classics.every(x=>x.offset<module.offset),
  'Every classic dependency must be declared before the application module');
 assert.ok(classics[0].src.startsWith('pandora-studio-guild-skills.js'));
 assert.ok(classics.at(-1).src.startsWith('pandora-studio-online-gate.js'));
});

test('ES module entrypoint and release banner retain their loading contracts',()=>{
 assert.ok(module,'Missing app module');
 assert.equal(module.deferred,false,'Modules are implicitly deferred; do not use async');
 assert.equal(module.async,false);
 assert.equal(module.src,'pandora-studio-app.js?v='+release);
 const update=external.find(x=>x.src.startsWith('pandora-studio-update-manager.js'));
 assert.ok(update&&update.deferred&&!update.async);
 assert.ok(module.offset<update.offset);
 assert.ok(external.every(x=>x.src.endsWith('?v='+release)),
  'All script assets must use the exact current release to prevent stale JS');
 const keys=[...html.matchAll(/\?v=(\d{4}\.\d{1,2}\.\d{1,2}\.\d+)/g)].map(m=>m[1]);
 assert.ok(keys.length>=external.length);
 assert.ok(keys.every(key=>key===release),
  'No obsolete CSS/JS/social cache key may remain in published HTML');
});

test('deferred loading preserves the preboot online-only safety and admin gates',()=>{
 const app=read('pandora-studio-app.js');
 const gate=read('pandora-studio-online-gate.js');
 assert.match(app,/startupOverlay/);
 assert.match(app,/catalog/);
 assert.match(gate,/D1|d1/);
 assert.match(html,/startupRetry/);
 assert.match(html,/window\.addEventListener\('error'/);
});
