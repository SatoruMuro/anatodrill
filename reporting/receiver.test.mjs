// Exercise the actual Apps Script source with in-memory stand-ins. No live writes.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const source = readFileSync(new URL('Code.gs', import.meta.url), 'utf8');
const example = {
  id: randomUUID(), reason: 'position', comment: '印が少し上です。',
  version: '0.4.1-local', questionId: 'q_example', language: 'japanese',
  prompt: '丸で示した構造はどれか。', imageId: 'plate_1', target: {label:'7',x:0,y:1},
  answerId: 'b', selectedId: 'c',
  choices: ['a','b','c','d'].map(id=>({id, text: '構造' + id})),
};

function receiver() {
  const cache = new Map();
  const rows = [];
  const sheet = {
    getLastRow: () => rows.length,
    getMaxRows: () => 1000,
    getRange: (row, col) => ({
      getValues: () => [rows[row-1]],
      setValues: ([values]) => { rows[row-1] = Array.from(values); },
      setNumberFormat() {},
      createTextFinder: id => ({
        matchEntireCell() { return this; },
        matchCase() { return this; },
        findNext: () => rows.slice(1).some(r=>r[col-1]===id),
      }),
    }),
  };
  const env = {
    ContentService: {
      MimeType: {JSON: 'application/json'},
      createTextOutput: text => ({ setMimeType: () => JSON.parse(text) }),
    },
    SpreadsheetApp: { openById: () => ({getSheetByName: () => sheet}), flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({get:k=>cache.get(k), put:(k,v)=>cache.set(k,v)}) },
  };
  const {doPost, HEADINGS, valid_} = vm.runInNewContext(source + '\n({doPost, HEADINGS, valid_})', env);
  rows.push(Array.from(HEADINGS));
  function post(data) {
    const contents = JSON.stringify(data);
    return doPost({postData: {contents,length:Buffer.byteLength(contents)}});
  }
  return {post, rows, env, valid_};
}

test('one durable row per ID even if the browser lost its receipt', () => {
  const {post, rows, env}=receiver();
  env.SpreadsheetApp.flush=()=>{throw Error('lost response')};
  assert.equal(post(example).ok,false);
  env.SpreadsheetApp.flush=()=>{};
  assert.deepEqual(post(example),{ok:true,id:example.id});
  assert.equal(rows.length,2);
  assert.equal(rows[1].length,rows[0].length);
  assert.deepEqual(rows[1].slice(2,10), ['構造b','構造c',example.comment,'','plate_1','7',0,1]);
  assert.equal(rows[1].at(-1),example.id);
});

test('reject invalid fields, missing answer choices, and extra personal data', () => {
  const {post,rows}=receiver();
  for(const bad of [{reason:'constructor'},{target:null},{target:{label:'1',x:-1,y:2}},
    {id:'x'},{studentId:'000'},{name:'test'},{answerId:'unknown'},{selectedId:'bad'},
    {choices:[]},{comment:'a'.repeat(501)},{language:'unknown'}]) {
    assert.equal(post({...example,...bad}).error,'invalid');
  }
  assert.equal(rows.length,1);
});

test('comments are literal text and bursts are limited', () => {
  const {post, rows}=receiver();
  for(let i=0;i<30;i++) {
    assert.equal(post({...example,id:randomUUID(),comment:'  =1+1'}).ok,true);
    assert.equal(rows.at(-1)[4],"'=1+1");
  }
  assert.equal(post(example).error,'busy');
});

test('schema mismatch prevents writes', () => {
  const {post,rows}=receiver();
  rows[0][0]='changed';
  assert.equal(post(example).error,'unavailable');
  assert.equal(rows.length,1);
});

test('all generated multiple-choice questions fit the reporting contract', () => {
  const read = name => JSON.parse(readFileSync(new URL('../src/data/'+name+'.json', import.meta.url)));
  const images = new Map(read('images').map(i=>[i.id,i]));
  const terms = new Map(read('terms').map(t=>[t.id,t]));
  const { valid_ } = receiver();
  for(const q of read('questions')){
    if(q.type==='image_hotspot') continue;
    const p=images.get(q.imageId)?.labels.find(l=>l.label===q.targetLabel);
    const choices=q.choices.map(id=>{
      const t=terms.get(id);
      return {id,text:[t.japanese,t.english,t.latin].join(' / ')};
    });
    assert.ok(valid_({...example,reason:'answer',prompt:q.prompt,questionId:q.id,imageId:q.imageId??null,
      target:p?{label:p.label,x:p.x,y:p.y}:null,choices,answerId:q.answerTermId,selectedId:choices[0].id}),q.id);
  }
});
