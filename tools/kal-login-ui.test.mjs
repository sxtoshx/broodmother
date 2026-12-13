import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const app = readFileSync('kal/app.js', 'utf8');
const loader = app.slice(app.indexOf('const LOGIN_UNAVAILABLE'), app.indexOf('const welcome'));
const login = app.slice(app.indexOf('function login()'), app.indexOf('const topKind'));
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const scripts=[], timers=new Map(), notes=[], calls=[], passes=[];
  const window={};
  let timer=0, callbacks=0;
  const context = {
    window, get Telegram() { return window.Telegram; },
    document: {
      createElement: () => ({ remove() { this.removed = true; } }),
      head: { appendChild: s => scripts.push(s) }
    },
    setTimeout: fn => { timers.set(++timer, fn); return timer; },
    clearTimeout: id => timers.delete(id),
    LOGIN_SCRIPT: 'https://oauth.telegram.org/js/telegram-login.js?6',
    scriptReady:null, scriptFailed:false, clientId:null, vapidKey:null,
    state:{phase:'gate'}, session:'', gateNote: note => notes.push(note),
    api: async (route, body) => { calls.push([route,body]); return route === '/config' ? {client_id:123} : {session:'mock-session'}; },
    applyState: data => passes.push(data),
    localStorage: {setItem(){}}, SESSION_KEY:'mock',
  };
  runInNewContext(loader+'\n'+login,context);
  const allow = () => { window.Telegram={Login:{auth:(opts,cb)=>{callbacks++;cb({id_token:'mock-token'});}}}; };
  return {context,scripts,timers,notes,calls,passes,allow,count:()=>callbacks};
}
test('timeout clears loader; subsequent click retries; auth only on direct click', async () => {
  const x = fixture();
  x.context.prepare();
  x.context.login();
  assert.equal(x.scripts.length,1);
  [...x.timers.values()][0]();
  await flush();
  assert.match(x.notes.at(-1), /Telegram/);
  assert.equal(x.count(),0);
  assert.equal(x.scripts[0].removed,true);
  x.context.login();
  assert.equal(x.scripts.length,2);
  x.allow();
  x.scripts[1].onload();
  await flush();
  assert.equal(x.count(),0);
  x.context.login();
  await flush();
  assert.equal(x.count(),1);
  assert.equal(x.calls.at(-1)[0],'/login');
  assert.equal(x.calls.at(-1)[1].id_token,'mock-token');
  assert.equal(x.passes[0].session,'mock-session');
});
test('network error and a successful download without library both fail and may be retried', async()=>{
  const x=fixture();
  const a=x.context.prepare();
  x.scripts[0].onerror();
  assert.equal(await a,false);
  const b=x.context.prepare();
  x.scripts[1].onload();
  assert.equal(await b,false);
  assert.equal(x.timers.size,0);
});
