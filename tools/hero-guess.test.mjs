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
  assert.equal(roster.length,128);
  assert.equal(new Set(roster.map(hero=>hero.id)).size,128);
  const epoch=dayAt(Date.parse('2026-12-09T00:00:00+05:00'));
  const all=Array.from({length:roster.length*20},(_,i)=>dailyHero(roster,epoch+i).id);
  for(let i=0;i<all.length;i+=roster.length) assert.equal(new Set(all.slice(i,i+roster.length)).size,roster.length);
  assert(all.every((id,i)=>i===0||id!==all[i-1]));
});
test('classic clues: exact, partial, off, higher and lower',()=>{
  const one={attr:0,attack:1,roles:[1,3],complexity:2,year:2013};
  const two={attr:0,attack:2,roles:[1,4],complexity:1,year:2024};
  assert.deepEqual(compare(one,two),['hit','miss','near','down','up']);
  assert.deepEqual(compare(one,one),Array(5).fill('hit'));
  assert.equal(compare(one,{...one,roles:[3,1]})[2],'hit');
});
test('all 128 heroes have a valid Dota 2 release date, and same-year clues match',()=>{
  for(const hero of roster) {
    assert.match(hero.release,/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/);
    assert.equal(new Date(hero.release).toISOString().slice(0,10),hero.release);
    assert.equal(hero.year,Number(hero.release.slice(0,4)));
    assert.equal(Object.hasOwn(hero,'range'),false);
  }
  assert.equal(compare(roster.find(h=>h.name==='Pudge'),roster.find(h=>h.name==='Axe')).at(-1),'hit');
  assert.equal(compare(roster.find(h=>h.name==='Pudge'),roster.find(h=>h.name==='Largo')).at(-1),'up');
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


test('four modes route predictably and keep the original daily Classic schedule',async()=>{
  const { MODES, readMode, dailyPuzzles } = await import('../guess/core.mjs');
  const catalog=Object.fromEntries(MODES.slice(1).map(mode=>[mode,roster.map(({id})=>({id}))]));
  assert.equal(readMode('#irrelevant'),'classic');
  for(const key of MODES)assert.equal(readMode('#'+key),key);
  for(let day=20800; day<21000; day++) {
    const picks=dailyPuzzles(roster,catalog,day);
    assert.deepEqual(picks,dailyPuzzles(roster,catalog,day));
    assert.equal(picks.classic.id,dailyHero(roster.filter(h=>h.answerFrom==null || h.answerFrom<=day),day).id);
    assert.equal(new Set(Object.values(picks).map(x=>x.id)).size,4);
  }
});
test('original Classic columns use partial sets and arrows only for release year',async()=>{
  const { classicCompare, CLASSIC_HINTS, EXTRA_HINT_AT } = await import('../guess/core.mjs');
  const a={gender:'Мужской', species:['Человек'], positions:[2,4], attr:1, attack:1, attackTypes:[1,2], complexity:2, year:2011};
  const b={gender:'Женский', species:['Человек','Бог'], positions:[4], attr:1, attack:2, complexity:1, year:2015};
  assert.deepEqual(classicCompare(a,b),['miss','near','near','hit','near','miss','up']);
  assert.deepEqual(classicCompare(a,a),Array(7).fill('hit'));
  assert.deepEqual(Object.values(CLASSIC_HINTS),[6,12,18]);
  assert.equal(EXTRA_HINT_AT,6);
});
test('loading screen reveals more on misses and shows the full image only on solve',async()=>{
  const { screenScale }=await import('../guess/core.mjs');
  assert(screenScale(0,false)>screenScale(1,false));
  assert(screenScale(1,false)>screenScale(6,false));
  assert(screenScale(999,false)>1);
  assert.equal(screenScale(2,true),1);
});
test('daily streak remains live before the next win and breaks after a skipped day',async()=>{
  const { winStats }=await import('../guess/core.mjs');
  const wins={111:2,112:4,113:6,115:4,118:0,119:1};
  assert.deepEqual(winStats(wins,116),{played:4,current:1,best:3,oneShots:0,average:4});
  assert.equal(winStats(wins,117).current,0);
});
test('published catalog has real typed clues, unique assets and a complete Classic roster',async()=>{
  const rosterIds=new Set(roster.map(h=>h.id));
  const traits=JSON.parse(await readFile(new URL('../guess/traits.json',import.meta.url)));
  const catalog=JSON.parse(await readFile(new URL('../guess/puzzles.json',import.meta.url)));
  for(const hero of roster) {
    const row=traits[hero.id];
    assert(['Мужской','Женский','Другой'].includes(row.gender));
    assert(row.species.length && row.positions.every(pos=>pos>=1&&pos<=5));
    assert((row.debutYear??hero.year)<=hero.year);
  }
  assert.equal(traits[1].debutYear,2004);
  assert(new Set(catalog.ability.map(x=>x.id)).size>=125);
  assert(new Set(catalog.screen.map(x=>x.id)).size>=110);
  assert(new Set(catalog.quote.map(x=>x.id)).size>=15);
  for(const mode of ['quote','ability','screen']) assert(catalog[mode].every(x=>rosterIds.has(x.id)));
  for(const x of catalog.ability) assert(/^[a-z0-9_]+$/.test(x.key)&&x.name.length);
  assert.equal(new Set(catalog.quote.map(x=>x.text.toLowerCase().replace(/[^a-z0-9]/g,''))).size,catalog.quote.length);
  for(const x of catalog.quote) assert(x.text.length&&/^https:\/\/huggingface\.co\/datasets\/Sqls1\/dota2-sounds\//.test(x.audio));
  for(const x of catalog.screen) assert(/^https:\/\/huggingface\.co\/datasets\/Sqls1\/dota2-data\//.test(x.image));
  assert.equal(new Set(catalog.screen.map(x=>x.image)).size,catalog.screen.length);
});
test('ability starts with both modifiers on and unlocks gray at 3 and rotation at 6',async()=>{
  const {abilitySettings}=await import('../guess/core.mjs');
  const disabled={gray:false,rotate:false};
  assert.deepEqual(abilitySettings(0),{gray:{remaining:3,on:true},rotate:{remaining:6,on:true}});
  assert.deepEqual(abilitySettings(2,disabled),{gray:{remaining:1,on:true},rotate:{remaining:4,on:true}});
  assert.deepEqual(abilitySettings(3,disabled),{gray:{remaining:0,on:false},rotate:{remaining:3,on:true}});
  assert.deepEqual(abilitySettings(5,disabled),{gray:{remaining:0,on:false},rotate:{remaining:1,on:true}});
  assert.deepEqual(abilitySettings(6,disabled),{gray:{remaining:0,on:false},rotate:{remaining:0,on:false}});
  assert.deepEqual(abilitySettings(6),{gray:{remaining:0,on:true},rotate:{remaining:0,on:true}});
});

test('new heroes can be guessed before they enter the daily answer pools',async()=>{
  const { dailyPuzzles } = await import('../guess/core.mjs');
  const bex=roster.find(h=>h.id===150);
  const catalog=JSON.parse(await readFile(new URL('../guess/puzzles.json',import.meta.url)));
  const old=roster.filter(h=>h.id!==bex.id);
  const previous=Object.fromEntries(Object.entries(catalog).map(([m,entries])=>[m,entries.filter(e=>e.id!==bex.id)]));
  for(let day=bex.answerFrom-10;day<bex.answerFrom;day++){
    assert.deepEqual(dailyPuzzles(roster,catalog,day),dailyPuzzles(old,previous,day));
  }
  assert.notEqual(dailyPuzzles(roster,catalog,bex.answerFrom-1).classic.id,dailyPuzzles(roster,catalog,bex.answerFrom).classic.id);
  let classic=false,ability=false;
  for(let day=bex.answerFrom;day<bex.answerFrom+500;day++){
    const result=dailyPuzzles(roster,catalog,day);
    classic ||= result.classic.id===bex.id;
    ability ||= result.ability.id===bex.id;
  }
  assert(classic && ability);
  assert.deepEqual(restore([bex.id],roster,14),[bex.id]);
});
