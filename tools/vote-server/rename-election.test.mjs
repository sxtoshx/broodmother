import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROPOSALS_OPEN, VOTING_OPEN, ROUND_MS, MAX_NAMES, parseName, runningRound, makeField, matchIn } from './rename-election.mjs';

test('3-hour proposal window and 40-minute rounds', () => {
  assert.equal(new Date(PROPOSALS_OPEN).toISOString(), '2027-01-02T10:00:00.000Z');
  assert.equal(VOTING_OPEN - PROPOSALS_OPEN, 3 * 60 * 60 * 1000);
  assert.equal(runningRound(VOTING_OPEN - 1, 2), 0);
  assert.equal(runningRound(VOTING_OPEN, 2), 1);
  assert.equal(runningRound(VOTING_OPEN + ROUND_MS - 1, 2), 1);
  assert.equal(runningRound(VOTING_OPEN + ROUND_MS, 2), 2);
  assert.equal(runningRound(VOTING_OPEN + 2 * ROUND_MS, 2), 3);
});

test('normalizes names and rejects invalid input', () => {
  assert.deepEqual(parseName('  РеП   на  КАМЕ  '), { name: 'РеП на КАМЕ', normalized: 'реп на каме' });
  assert.equal(parseName(''), null);
  assert.equal(parseName('a'.repeat(65)), null);
  assert.equal(parseName('A\u202eB'), null);
});

test('all allowed sizes produce complete brackets without dead pairs', () => {
  for (let n = 0; n <= MAX_NAMES; n++) {
    const proposals = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'Name ' + i }));
    const { names, rounds, field } = makeField(proposals);
    assert.deepEqual(makeField(proposals.toReversed()).names, names);
    if (n < 2) {
      assert.equal(rounds, 0);
      assert.equal(field.length, 0);
      continue;
    }
    assert.equal(new Set(field.flat().filter(x => x >= 0)).size, n);
    assert.equal(field.length, 1 << (rounds - 1));
    for (let r = 2; r <= rounds; r++) {
      for (let m = 0; m < 1 << (rounds - r); m++) {
        const [a, b] = matchIn(field, [], r, m);
        assert.ok(a >= 0 && b >= 0 && a !== b);
      }
    }
  }
});

test('completed votes advance the correct entrants and ties follow the draw', () => {
  const field = [[0, 1], [2, -1], [3, 4], [5, -1]];
  const tally = [[1, 0, 1, 2], [1, 2, 0, 7], [1, 2, 1, 7], [2, 0, 1, 3]];
  assert.deepEqual(matchIn(field, tally, 2, 0), [1, 2]);
  assert.deepEqual(matchIn(field, tally, 2, 1), [3, 5]);
  assert.deepEqual(matchIn(field, tally, 3, 0), [2, 3]);
});
