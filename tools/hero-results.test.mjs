import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModeClock, formatElapsed, elapsedValue } from '../guess/results.mjs';

test('legacy wins without a duration are not given an invented time',()=>{
  assert.equal(formatElapsed(undefined),'Не замерялось');
  assert.equal(formatElapsed(null),'Не замерялось');
  assert.equal(formatElapsed(-1),'Не замерялось');
  assert.equal(formatElapsed(0),'< 1 сек');
  assert.equal(formatElapsed(64_998),'1 мин 04 сек');
  assert.equal(formatElapsed(3_665_000),'1 ч 01 мин 05 сек');
  assert.equal(elapsedValue(999_999_999),86_400_000);
});

test('clock saves active spans and resumes independently per mode and day',()=>{
  let t=0;
  const stored=new Map();
  const clock=createModeClock({now:()=>t,read:(m,d)=>stored.get(d+':'+m),write:(m,d,ms)=>stored.set(d+':'+m,ms)});
  clock.start('classic',42);
  t=5_001; clock.checkpoint();
  assert.equal(stored.get('42:classic'),5_001);
  t=7_000; assert.equal(clock.stop(),7_000);
  t=87_000; clock.start('quote',42);
  t=90_000; assert.equal(clock.stop(),3_000);
  clock.start('classic',42);
  t=94_000; assert.equal(clock.stop(),11_000);
  clock.start('classic',43);
  t=95_000; assert.equal(clock.stop(),1_000);
});

test('parallel checkpoints keep the greater stored time instead of summing two tabs',()=>{
  let t=0, value=20_000;
  const clock=createModeClock({now:()=>t,read:()=>value,write:(m,d,ms)=>{value=ms}});
  clock.start('screen',42);
  value=35_000;
  t=4_000;
  assert.equal(clock.stop(),35_000);
  clock.start('screen',42);
  t=9_000;
  assert.equal(clock.stop(),40_000);
});
