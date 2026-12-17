import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { heroes, souvenirs, augments, general } from '../madness/catalog.mjs';
import { items, branches } from '../madness/data.mjs';
import { decodeRuns, recommend, startingOptions, recommendStart } from '../madness/builds.mjs';
import { abilityPrizes, suggestedStarts } from '../madness/starters.mjs';

const ranks = new Set(['F', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']);

function checkIcon(id) {
  assert.ok(existsSync(new URL(`../madness/icons/${id}.webp`, import.meta.url)), id);
}

function load(hero) {
  const path = new URL(`../madness/runs/${hero.id}.json`, import.meta.url);
  return decodeRuns(JSON.parse(readFileSync(path)));
}

test('Балаган · только выбор в нулевом раунде определяет старт', () => {
  const mars = heroes.find(h => h.id === 'mars');
  const rows = load(mars);
  const run = rows.find(r => r.starter === 'colosseum' && r.gear.length === 6);
  const later = { ...run, starter: 'boomstick' };
  const missing = { ...run, starter: null };
  const exchanged = { ...run, relics: [] };
  const result = recommendStart(mars, [later, missing, exchanged], 'colosseum');
  assert.deepEqual(result.matches, [exchanged]);
  assert.equal(result.focus.id, 'mars_arena_of_blood');
  for (const id of ['shopkeepers_favor', 'goblins_greed', 'froglings', 'unknown']) {
    assert.throws(() => recommendStart(mars, rows, id), RangeError);
  }
});

test('Балаган · все бесплатные варианты и три ветки для каждого старта', () => {
  let total = 0, unique = 0, exact = 0, confirmed = 0, unknown = 0;
  const prizes = new Set();
  const editorial = new Set();
  for (const hero of heroes) {
    const rows = load(hero);
    const options = startingOptions(hero);
    const offered = new Set();
    for (const row of rows) {
      if (!row.starter) {
        unknown++;
        assert.equal(row.offered.length, 0);
        continue;
      }
      assert.equal(row.offered.length, 3);
      assert.ok(row.offered.includes(row.starter));
      for (const id of row.offered) {
        assert.ok(souvenirs[id]);
        if (hero.relics.includes(id)) offered.add(id);
      }
    }
    assert.deepEqual(new Set(options.map(p => p.id)), offered);
    assert.ok([4, 5].includes(options.filter(p => p.ability).length));
    for (const prize of options) {
      total++;
      prizes.add(prize.id);
      const result = recommendStart(hero, rows, prize.id);
      const { matches, focus, orders } = result;
      assert.ok(hero.skills.includes(focus));
      assert.deepEqual(matches, rows.filter(row => row.starter === prize.id));
      confirmed += matches.length;
      if (prize.ability) {
        unique++;
        assert.equal(focus.souvenir, prize.id);
        assert.ok(prize.effect && focus.plan && result.exact);
      } else assert.ok(prize.tip);
      assert.equal(orders.length, 3);
      assert.equal(new Set(orders.map(order => order.join())).size, 3);
      assert.equal(orders[2].length, 6);
      for (const order of orders) {
        assert.ok(order.length >= 2 && order.length <= 6);
        for (const id of order) assert.ok(items[id], id);
      }
      if (result.exact) {
        exact++;
        for (const run of [result.meta, result.early, result.boss]) {
          assert.ok(matches.includes(run));
          assert.ok(run.start.length && run.order.length === 6);
        }
      } else {
        assert.ok(!matches.some(row => row.gear.length === 6));
        editorial.add(hero.id + '/' + prize.id);
      }
    }
  }
  assert.deepEqual(editorial, new Set(Object.entries(suggestedStarts).flatMap(([hero, plans]) =>
    plans.flatMap(plan => plan.prizes.map(id => hero + '/' + id)))));
  assert.equal(unique, Object.keys(abilityPrizes).length);
  assert.deepEqual([total, prizes.size, unique, exact, confirmed, unknown], [966, 182, 125, 888, 21301, 60]);
});

test('Балаган · все примочки доступны из ростера', () => {
  assert.equal(new Set(heroes.map(h => h.id)).size, 31);
  const skills = heroes.flatMap(h => h.skills);
  assert.equal(new Set(skills.map(s => s.id)).size, 183);
  assert.equal(Object.keys(souvenirs).length, 184);
  assert.deepEqual(new Set(heroes.flatMap(h => h.relics)), new Set(Object.keys(souvenirs)));
  const groups = [...skills, ...Object.values(souvenirs)];
  const ids = new Set([...groups.flatMap(g => g.affixes), ...general]);
  assert.equal(ids.size, 830);
  assert.deepEqual(ids, new Set(Object.keys(augments)));
  assert.equal(general.length, 36);
  for (const id of ids) {
    const { name, stats } = augments[id];
    assert.ok(name || stats?.length, id);
    for (const [key, levels] of stats || []) {
      assert.ok(key);
      assert.equal(levels.split(' ').length, 4);
      assert.ok(levels.split(' ').every(n => Number.isFinite(Number(n))));
    }
  }
  for (const [id, relic] of Object.entries(souvenirs)) checkIcon(relic.icon || id);
  for (const [id, item] of Object.entries(items)) {
    assert.ok(item.every(Boolean));
    checkIcon(id);
  }
});

test('Балаган · архив и заполненные гнёзда', () => {
  const rows = heroes.flatMap(load);
  assert.equal(rows.length, 21372);
  assert.equal(rows.filter(row => !row.gear.length).length, 7);
  const found = new Set();
  for (const row of rows) {
    assert.equal(row.gear.length, row.sockets.length);
    assert.ok(row.gear.length <= 6 && row.difficulty > 0);
    assert.ok([...row.start, ...row.gear].every(id => items[id]));
    assert.ok(row.order.every(Boolean));
    assert.ok(row.relics.every(id => souvenirs[id]));
    for (const slot of row.sockets) {
      for (const socket of slot) {
        assert.ok(augments[socket.id]);
        assert.ok(socket.level >= 1 && socket.level <= 5);
        found.add(socket.id);
      }
    }
  }
  assert.deepEqual(Object.keys(augments).filter(id => !found.has(id)).sort(),
    ['support_ability_hoodwink_acorn_shot', 'support_adjacent']);
});

for (const hero of heroes) {
  test(`Балаган · ${hero.name} · все варианты закупа`, () => {
    checkIcon(hero.id);
    assert.ok(ranks.has(hero.tier));
    const runs = load(hero);
    function check(choice) {
      const { orders, matches, exact, focus, meta, boss, early } = recommend(hero, runs, choice);
      assert.ok(hero.skills.includes(focus));
      assert.equal(orders.length, branches.length);
      assert.equal(new Set(orders.map(order => order.join())).size, branches.length);
      assert.equal(orders[2].length, 6);
      for (const order of orders) {
        assert.ok(order.length >= 2 && order.length <= 6);
        for (const id of order) assert.ok(items[id], id);
      }
      assert.equal(exact, matches.some(row => row.gear.length === 6));
      if (choice.affix) {
        assert.deepEqual(matches.map(row => runs.indexOf(row)),
          runs.flatMap((row, i) => row.affixes.has(choice.affix) ? [i] : []));
        if (exact) {
          for (const row of [meta, early, boss]) assert.ok(row.affixes.has(choice.affix));
          assert.ok(meta.gear.some((id, i) => orders[0].includes(id)
            && meta.sockets[i].some(socket => socket.id === choice.affix)));
        }
      } else {
        assert.ok(matches.every(row => choice.skill
          ? choice.skill.affixes.some(id => row.affixes.has(id))
          : row.relics.includes(choice.relic) || souvenirs[choice.relic].affixes.some(id => row.affixes.has(id))));
      }
    }
    for (const skill of hero.skills) {
      checkIcon(skill.id);
      assert.ok(ranks.has(skill.tier) && skill.plan && skill.name);
      assert.ok(hero.relics.includes(skill.souvenir));
      assert.ok(skill.affixes.length);
      check({ skill });
      for (const affix of skill.affixes) check({ skill, affix });
    }
    for (const relic of hero.relics) {
      assert.ok(souvenirs[relic].affixes.length);
      check({ relic });
      for (const affix of souvenirs[relic].affixes) check({ relic, affix });
    }
    for (const affix of general) check({ affix });
  });
}
