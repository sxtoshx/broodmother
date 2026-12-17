import { souvenirs } from './catalog.mjs?v=2';

export function decodeRuns({ rows, items, affixes, relics, skills }) {
  return rows.map(([difficulty, gear, trophies, slots, purchases, order]) => {
    const sockets = slots.map(slot => slot.map(code => ({
      id: affixes[Math.floor(code / 10)], level: code % 10
    })));
    return {
      difficulty, sockets,
      affixes: new Set(sockets.flat().map(socket => socket.id)),
      gear: gear.map(i => items[i]),
      start: purchases.map(i => items[i]),
      relics: trophies.map(i => relics[i]),
      order: order.map(i => skills[i])
    };
  });
}

function best(rows, score) {
  let result, max = -Infinity;
  for (const row of rows) {
    const value = score(row);
    if (value > max) {
      result = row;
      max = value;
    }
  }
  return result;
}

function chooseSkill(hero, rows, relic) {
  const linked = hero.skills.filter(skill => skill.souvenir === relic);
  const candidates = linked.length ? linked : hero.skills;
  return best(candidates, skill => rows.reduce((sum, row) =>
    sum + skill.affixes.filter(id => row.affixes.has(id)).length, 0));
}

function routes(rows, affix) {
  const counts = new Map();
  for (const row of rows) {
    for (const id of new Set(row.gear)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const popularity = row => row.gear.reduce((sum, id) => sum + counts.get(id), 0);
  const meta = best(rows, popularity);
  const boss = best(rows, row => row.difficulty * 10 + row.gear.filter(id => !meta.gear.includes(id)).length);
  const early = best(rows, row => Math.min(row.start.length, 4) * 10 + popularity(row) / rows.length);
  const budget = [...new Set([...early.start.slice(0, 3), ...early.gear.slice(0, 2), early.gear.at(-1)])];
  const core = [...meta.gear];
  if (core.join() === boss.gear.join() || core.join() === budget.join()) {
    const skip = meta.sockets.findLastIndex(list => !list.some(socket => socket.id === affix));
    core.splice(skip, 1);
    if (core.join() === budget.join()) core.splice(0, 1);
  }
  return { orders: [core, budget, boss.gear], meta, boss, early };
}

export function recommend(hero, runs, { skill, relic, affix }) {
  const relevant = row => relic
    ? row.relics.includes(relic) || souvenirs[relic].affixes.some(id => row.affixes.has(id))
    : !skill || skill.affixes.some(id => row.affixes.has(id));
  const matches = runs.filter(row => affix ? row.affixes.has(affix) : relevant(row));
  let full = matches.filter(row => row.gear.length === 6);
  const exact = full.length > 0;
  if (!exact) full = runs.filter(row => row.gear.length === 6 && relevant(row));
  if (!full.length) full = runs.filter(row => row.gear.length === 6);
  const focus = skill || chooseSkill(hero, full, relic);
  const result = routes(full, affix);
  const curated = !affix && skill?.routes;
  if (curated) result.orders = curated.map(route => route.split(' '));
  return { ...result, matches, exact, focus, curated: !!curated };
}
