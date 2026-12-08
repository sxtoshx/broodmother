import { createHash } from 'node:crypto';

export const PROPOSALS_OPEN = Date.parse('2027-01-02T15:00:00+05:00');
export const VOTING_OPEN = Date.parse('2027-01-02T18:00:00+05:00');
export const ROUND_MS = 40 * 60 * 1000;
export const MAX_NAMES = 128;

export function parseName(value) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if ([...name].length < 1 || [...name].length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)) return null;
  return { name, normalized: name.toLowerCase() };
}

export function runningRound(now, rounds) {
  return now < VOTING_OPEN ? 0 : Math.min(rounds + 1, Math.floor((now - VOTING_OPEN) / ROUND_MS) + 1);
}

export function makeField(proposals) {
  const hash = (id) => createHash('sha256').update('rep-2027-01:' + id).digest('hex');
  const names = proposals.map(({ id, name }) => ({ name, seed: hash(id) }))
    .sort((a, b) => a.seed.localeCompare(b.seed)).map(({ name }) => [name, 0]);
  const rounds = names.length > 1 ? Math.ceil(Math.log2(names.length)) : 0;
  if (!rounds) return { names, rounds, field: [] };
  const fightCount = 1 << (rounds - 1);
  const pairs = names.length - fightCount;
  const field = Array.from({ length: fightCount }, (_, m) => m < pairs
    ? [2 * m, 2 * m + 1] : [m + pairs, -1]);
  return { names, rounds, field };
}

// Only previous rounds may determine this round's entrants. A tied match goes to the first seed in its pair.
export function matchIn(field, tally, round, match) {
  const counts = new Map();
  for (const [r, m, side, n] of tally) {
    const key = r + ':' + m;
    if (!counts.has(key)) counts.set(key, [0, 0]);
    counts.get(key)[side] = n;
  }
  let pairs = field.map((pair) => [...pair]);
  for (let r = 1; r < round; r++) {
    const winners = pairs.map(([a, b], m) => {
      const [x, y] = counts.get(r + ':' + m) || [0, 0];
      return b >= 0 && y > x ? b : a;
    });
    pairs = Array.from({ length: winners.length / 2 }, (_, m) => [winners[2 * m], winners[2 * m + 1]]);
  }
  return pairs[match];
}
