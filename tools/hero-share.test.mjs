import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeShareMessage } from '../guess/share.mjs';

const url = 'https://broodmother.ru/guess/?card=azalina';

test('daily share has eight spoiler-free variants and the URL is on its own line', () => {
  const variants = new Set();
  for (let i=0; i<8; i++) {
    const {index,text}=makeShareMessage(url,-1,()=> (i+.5)/8);
    assert.equal(index,i);
    const [line,link,...extra]=text.split('\n');
    assert.ok(line.length>20);
    assert.match(line,/Азалин/);
    assert.equal(link,url);
    assert.deepEqual(extra,[]);
    variants.add(line);
  }
  assert.equal(variants.size,8);
});

test('opening the chooser again cannot immediately reuse the same variant', () => {
  for (let previous=0; previous<8; previous++) {
    const eligible=new Set();
    for(let i=0;i<7;i++) eligible.add(makeShareMessage(url,previous,()=> (i+.5)/7).index);
    assert.equal(eligible.size,7);
    assert.equal(eligible.has(previous),false);
  }
});
