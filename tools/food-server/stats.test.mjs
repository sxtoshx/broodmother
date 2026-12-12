import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgesOf, favoriteOf, streakOf, weekChart } from './stats.mjs';

const D = 24 * 3600_000, T = Date.parse('2026-12-09T00:00:00+05:00');

test('a streak survives an empty today and breaks on a gap', () => {
  assert.deepEqual(streakOf([T - D, T - 2 * D], T), { now: 2, best: 2 });
  assert.deepEqual(streakOf([T, T - 3 * D, T - D], T), { now: 2, best: 2 });
  assert.deepEqual(streakOf([T - D, T - 5 * D, T - 3 * D, T - 4 * D], T), { now: 1, best: 3 });
  assert.deepEqual(streakOf([T - 3 * D], T), { now: 0, best: 1 });
  assert.deepEqual(streakOf([], T), { now: 0, best: 0 });
});

test('the week chart puts kcal on its weekday and leaves future days empty', () => {
  const week = T - 2 * D;
  assert.deepEqual(weekChart([{ day: week, kcal: 500 }, { day: week, kcal: 300 }, { day: T, kcal: 100 }], week, T), [800, 0, 100, null, null, null, null]);
});

test('the favourite counts each plate once and breaks ties by the latest plate', () => {
  const meals = [
    { at: 1, names: ['Шаурма куриная', 'Шаурма с сыром'] },
    { at: 2, names: ['Пицца'] },
    { at: 3, names: ['пицца пепперони'] },
    { at: 4, names: ['Шаурма, большая'] },
  ];
  assert.deepEqual(favoriteOf(meals), { name: 'Шаурма', count: 2 });
  assert.deepEqual(favoriteOf(meals.slice(0, 3)), { name: 'Пицца', count: 2 });
  assert.equal(favoriteOf([]), null);
});

test('badges follow their thresholds', () => {
  const plate = (hour, kcal = 500, names = ['Борщ']) => ({ hour, kcal, names });
  const codes = (input) => badgesOf({ meals: [], wins: [], mayorWeeks: 0, best: 0, ...input }).map((b) => (b.count ? `${b.code}×${b.count}` : b.code));
  assert.deepEqual(codes({ meals: [plate(1), plate(2), plate(4)] }), ['night']);
  assert.deepEqual(codes({ meals: [plate(1), plate(5), plate(7), plate(6)] }), ['early']);
  assert.deepEqual(codes({ meals: [plate(12, 1500)] }), ['heavy']);
  assert.deepEqual(codes({ meals: [plate(12, 1499)] }), []);
  assert.deepEqual(codes({ meals: Array.from({ length: 5 }, () => plate(13, 600, ['Шаурма'])) }), ['shawarma']);
  assert.deepEqual(codes({ meals: Array.from({ length: 4 }, () => plate(13, 600, ['шаурма'])) }), []);
  assert.deepEqual(codes({ wins: [{ kind: 'day' }, { kind: 'day' }, { kind: 'month' }], mayorWeeks: 2, best: 30 }), ['mayor×2', 'day×2', 'month', 'streak7', 'streak30']);
  assert.deepEqual(codes({ meals: Array.from({ length: 100 }, () => plate(13)) }), ['hundred']);
  assert.ok(badgesOf({ meals: [plate(1), plate(2), plate(3)], wins: [], mayorWeeks: 0, best: 0 })[0].why.length > 10);
});
