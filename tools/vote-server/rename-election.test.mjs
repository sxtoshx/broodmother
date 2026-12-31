import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { PROPOSALS_OPEN, VOTING_OPEN, ROUND_MS, MAX_NAMES, parseName, runningRound, makeField, matchIn } from './rename-election.mjs';

test('the homepage switches from the schedule to the election when proposals open', () => {
  const index = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const dateTime = index.match(/<time id="renameDate" datetime="([^"]+)"/)[1];
  assert.equal(Date.parse(dateTime), PROPOSALS_OPEN);
  const script = Array.from(index.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1])
    .find(source => source.includes('renameCountdown'));
  const preview = { hidden: false };
  const button = { hidden: true, focus: () => { document.activeElement = button; } };
  const elements = { renameDate: { dateTime }, renamePreview: preview, renameVoteButton: button, renameCountdown: {} };
  const document = { getElementById: id => elements[id], activeElement: preview };
  let now = PROPOSALS_OPEN - 1, tick;
  const events = [];
  runInNewContext(script, {
    document, Date: { parse: Date.parse, now: () => now },
    Event, dispatchEvent: event => events.push(event.type),
    setInterval: fn => { tick = fn; }, clearInterval: () => { tick = null; }
  });
  assert.deepEqual([preview.hidden, button.hidden, events.length], [false, true, 0]);
  now++;
  tick();
  assert.deepEqual([preview.hidden, button.hidden, tick], [true, false, null]);
  assert.equal(document.activeElement, button);
  assert.deepEqual(events, ['bm:section-available']);
});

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
