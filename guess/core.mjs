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
    number(guess.complexity,target.complexity),number(guess.range,target.range)];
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
