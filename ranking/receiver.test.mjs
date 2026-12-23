import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const source = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const week = '2026-12-21';
const base = {op:'score', token:'a'.repeat(64), name:'おもち', id:'a'.repeat(32), week, total:10, correct:8};
function receiver() {
  const rows = [];
  let now = Date.parse('2026-12-27T14:59:59Z'), locked = false;
  const sheet = {
    getLastRow: () => rows.length + 1,
    appendRow: r => rows.push(r),
    getRange: () => ({
      getValues: () => rows.slice(),
      clearContent: () => { rows.length = 0; },
      setValues: updated => rows.splice(0,rows.length,...updated.filter(r=>r[0])),
    }),
  };
  const app = vm.createContext({
    Date: class extends Date { constructor(value = now) { super(value); } },
    ContentService: {createTextOutput: text => ({setMimeType: () => JSON.parse(text)}), MimeType:{JSON:'json'}},
    Utilities: {base64EncodeWebSafe: b=>b.toString('base64url'), DigestAlgorithm:{SHA_256:'sha256'},
      computeDigest: (alg,v)=>createHash(alg).update(v).digest()},
    PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'test'})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
    LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})},
  });
  vm.runInContext(source,app);
  return {rows, get:()=>app.doGet(), post:(data={})=>app.doPost({postData:{contents:JSON.stringify({...base,...data})}}),
    monday:()=>{now+=1000;}, busy:()=>{locked=true;}};
}
test('no placeholder players, retry is idempotent, equal totals share rank, then skip',()=>{
  const s=receiver();
  assert.equal(s.post({op:'join'}).entries.length,0);
  assert.equal(s.post().receipt,base.id);
  assert.equal(s.post().mine.runs,1);
  assert.equal(s.post({correct:5}).error,'conflict');
  assert.equal(s.post({id:'b'.repeat(32),correct:0}).mine.runs,2);
  assert.equal(s.post({name:'あん',token:'b'.repeat(64),id:'c'.repeat(32)}).mine.rank,1);
  const c=s.post({name:'くり',token:'c'.repeat(64),id:'d'.repeat(32),correct:7});
  assert.deepEqual(c.entries.map(e=>e.rank),[1,1,3]);
  assert.equal(c.mine.rank,3);
  assert.equal(s.post({id:'e'.repeat(32),correct:4}).mine.correct,12);
  assert.deepEqual(s.get().entries.map(x=>x.rank),[1,2,3]);
});
test('separate identities, no raw secrets in sheet, no private fields in leaderboard, withdrawal cancels stale sends',()=>{
  const s=receiver();
  s.post();
  assert.equal(s.post({token:'f'.repeat(64)}).error,'name');
  assert.equal(s.post({op:'status',token:'f'.repeat(64)}).mine,null);
  assert(!JSON.stringify(s.rows).includes(base.token));
  assert.deepEqual(Object.keys(s.get().entries[0]).sort(),['correct','name','rank','runs']);
  assert.equal(s.get().mine,null);
  assert.equal(s.post({op:'leave'}).entries.length,0);
  assert(!JSON.stringify(s.rows).includes(base.name));
  assert.equal(s.post().error,'left');
  assert.equal(s.post({op:'leave'}).ok,true);
});
test('Japan Monday rollover ignores old posts and removes last week',()=>{
  const s=receiver(); s.post(); s.monday();
  assert.equal(s.post().error,'week');
  assert.deepEqual(s.get(),{ok:true,week:'2026-12-28',entries:[],mine:null});
  assert.equal(s.rows.length,0);
  assert.equal(s.post({week:'2026-12-28'}).mine.runs,1);
});
test('reject invalid requests and do not write without lock',()=>{
  const s=receiver();
  for(const p of [{correct:-1},{correct:11},{correct:0.5},{correct:'9'},{total:9},{op:'edit'},{id:''},{token:'abc'},{name:'=A1'},{name:'<tag>'},{name:'1234567890123'},{name:'a\nb'}])assert.equal(s.post(p).error,'invalid');
  s.busy(); assert.equal(s.post().error,'busy'); assert.equal(s.rows.length,0);
});
