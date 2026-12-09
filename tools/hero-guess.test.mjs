import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dayAt, nextDayAt, dailyHero, matchRank, compare, restore } from '../guess/core.mjs';

const roster = JSON.parse(await readFile(new URL('../guess/heroes.json',import.meta.url)));
test('daily cutover is midnight UTC+5 for everyone',()=>{
  const before=Date.parse('2026-12-09T18:59:59.999Z'), after=before+1;
  assert.equal(dayAt(after),dayAt(before)+1);
  assert.equal(nextDayAt(before),after);
  assert.equal(dayAt(Date.parse('2026-12-10T00:00:00+05:00')),dayAt(after));
});
test('all Valve hero IDs are unique and rotations repeat no consecutive heroes',()=>{
  assert.equal(roster.length,127);
  assert.equal(new Set(roster.map(hero=>hero.id)).size,127);
  const epoch=dayAt(Date.parse('2026-12-09T00:00:00+05:00'));
  const all=Array.from({length:roster.length*20},(_,i)=>dailyHero(roster,epoch+i).id);
  for(let i=0;i<all.length;i+=roster.length) assert.equal(new Set(all.slice(i,i+roster.length)).size,roster.length);
  assert(all.every((id,i)=>i===0||id!==all[i-1]));
});
test('classic clues: exact, partial, off, higher and lower',()=>{
  const one={attr:0,attack:1,roles:[1,3],complexity:2,range:300};
  const two={attr:0,attack:2,roles:[1,4],complexity:1,range:600};
  assert.deepEqual(compare(one,two),['hit','miss','near','down','up']);
  assert.deepEqual(compare(one,one),Array(5).fill('hit'));
  assert.equal(compare(one,{...one,roles:[3,1]})[2],'hit');
});
test('search tolerates punctuation and Russian nicknames',()=>{
  assert.equal(matchRank('anti mage',['Anti-Mage']),0);
  assert.equal(matchRank('пудж',['Pudge','Пудж']),0);
  assert.equal(matchRank('ant',['Anti-Mage']),1);
  assert.equal(matchRank('mag',['Anti-Mage']),2);
  assert.equal(matchRank('Не герой',['Anti-Mage']),Infinity);
});
test('save restoration ignores corrupt, repeated or post-victory guesses',()=>{
  assert.deepEqual(restore([14,14,99999,2,1],roster,2),[14,2]);
  assert.deepEqual(restore('bad',roster,2),[]);
});
