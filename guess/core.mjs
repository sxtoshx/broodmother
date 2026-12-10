export const DAY = 86_400_000;
const SHIFT = 5 * 3_600_000;
const EPOCH = Math.floor(Date.UTC(2026, 11, 9) / DAY);
export const dayAt = (now = Date.now()) => Math.floor((now + SHIFT) / DAY);
export const nextDayAt = (now = Date.now()) => (dayAt(now) + 1) * DAY - SHIFT;

function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}
function shuffled(roster, cycle) {
  const picks = [...roster];
  for (let i = picks.length - 1; i > 0; i--) {
    const j = hash(cycle * 131071 + i + 0x719927) % (i + 1);
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }
  return picks;
}
export function dailyHero(roster, day) {
  const offset = day - EPOCH;
  const n = roster.length;
  const cycle = Math.floor(offset / n);
  const position = offset - cycle * n;
  const picks = shuffled(roster, cycle);
  if (n > 2 && position < 2 && picks[0] === shuffled(roster, cycle - 1)[n - 1]) {
    [picks[0], picks[1]] = [picks[1], picks[0]];
  }
  return picks[position];
}
export const normalize = value => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
export function matchRank(text, names) {
  const query = normalize(text);
  if (!query) return 3;
  const keys = names.map(normalize);
  if (keys.includes(query)) return 0;
  if (keys.some(key => key.startsWith(query))) return 1;
  if (keys.some(key => key.includes(query))) return 2;
  return Infinity;
}
export function compare(guess, target) {
  function equal(a,b) { return a === b ? 'hit' : 'miss'; }
  function roles(a,b) {
    return a.length === b.length && a.every(x => b.includes(x)) ? 'hit'
      : a.some(x => b.includes(x)) ? 'near' : 'miss';
  }
  function number(a,b) { return a === b ? 'hit' : b > a ? 'up' : 'down'; }
  return [equal(guess.attr,target.attr),equal(guess.attack,target.attack),roles(guess.roles,target.roles),
    number(guess.complexity,target.complexity),number(guess.year,target.year)];
}
export function restore(ids, roster, targetId) {
  const valid = new Set(roster.map(hero => hero.id));
  const result = [];
  if (!Array.isArray(ids)) return result;
  for (const id of ids.slice(0,roster.length)) {
    if (!valid.has(id) || result.includes(id)) continue;
    result.push(id);
    if (id === targetId) break;
  }
  return result;
}


export const MODES = ['classic','quote','ability','screen'];
export const CLASSIC_HINTS = { quote: 6, ability: 12, screen: 18 };
export const EXTRA_HINT_AT = 6;
export const readMode = hash => MODES.includes(hash.slice(1)) ? hash.slice(1) : 'classic';

export function listResult(guess, target) {
  return guess.length === target.length && guess.every(x => target.includes(x)) ? 'hit'
    : guess.some(x => target.includes(x)) ? 'near' : 'miss';
}
export function classicCompare(guess, target) {
  const match = (a,b) => a === b ? 'hit' : 'miss';
  const year=guess.debutYear??guess.year, targetYear=target.debutYear??target.year;
  return [match(guess.gender,target.gender), listResult(guess.species,target.species),
    listResult(guess.positions,target.positions), match(guess.attr,target.attr),
    listResult(guess.attackTypes ?? [guess.attack],target.attackTypes ?? [target.attack]),
    match(guess.complexity,target.complexity),
    year === targetYear ? 'hit' : year < targetYear ? 'up' : 'down'];
}
export function dailyPuzzles(roster, catalog, day) {
  const active = roster.filter(hero=>hero.answerFrom==null || hero.answerFrom<=day);
  const activeIds = new Set(active.map(hero=>hero.id));
  const classic = dailyHero(active,day);
  const used = new Set([classic.id]);
  const result = { classic: { id: classic.id } };
  MODES.slice(1).forEach((mode,i)=>{
    const entries = catalog[mode].filter(entry=>activeIds.has(entry.id));
    const pool = [...new Set(entries.map(entry=>entry.id))];
    const offset = day + (i+1)*101;
    const available = pool.filter(id=>!used.has(id));
    const id = dailyHero(available.length ? available : pool, offset);
    const variants = entries.filter(entry=>entry.id===id);
    result[mode] = variants[hash(offset+id) % variants.length];
    used.add(id);
  });
  return result;
}
export function classicHint(catalog,mode,id,day) {
  const matches = catalog[mode].filter(entry=>entry.id===id);
  return matches[hash(day+id) % matches.length] ?? null;
}
export function screenScale(misses, solved) {
  return solved ? 1 : Math.max(1.05, 5 * Math.pow(.84,misses));
}
export function winStats(history, today) {
  const wins=Object.entries(history ?? {}).map(([day,attempts])=>[Number(day),attempts])
    .filter(([day,attempts])=>Number.isSafeInteger(day)&&day<=today&&Number.isInteger(attempts)&&attempts>0)
    .sort(([a],[b])=>a-b);
  let current=0, best=0, total=0, oneShots=0, prev=-Infinity;
  for(const [day,attempts] of wins) {
    total+=attempts; if(attempts===1)oneShots++; current=day===prev+1?current+1:1;
    best=Math.max(best,current); prev=day;
  }
  if(prev<today-1)current=0;
  return {played:wins.length,current,best,oneShots,average:wins.length?total/wins.length:0};
}

export function abilitySettings(attempts, saved) {
  function gate(name, minimum) {
    const remaining = Math.max(0, minimum - attempts);
    return { remaining, on: Boolean(remaining) || saved?.[name] !== false };
  }
  return { gray: gate('gray', 3), rotate: gate('rotate', 6) };
}
