import { souvenirs } from './catalog.mjs?v=2';
import { abilityPrizes, excludedFromStart, suggestedStarts } from './starters.mjs?v=1';

export function decodeRuns({ rows, items, affixes, relics, skills }) {
  return rows.map(([difficulty, gear, trophies, slots, purchases, order, pick, offers]) => {
    const sockets = slots.map(slot => slot.map(code => ({
      id: affixes[Math.floor(code / 10)], level: code % 10
    })));
    return {
      difficulty, sockets,
      offered: offers.map(i => relics[i]),
      starter: pick == null ? null : relics[offers[pick]],
      affixes: new Set(sockets.flat().map(socket => socket.id)),
      gear: gear.map(i => items[i]),
      start: purchases.map(i => items[i]),
      relics: trophies.map(i => relics[i]),
      order: order.map(i => skills[i])
    };
  });
}

export function startingOptions(hero) {
  return hero.relics.filter(id => !excludedFromStart.includes(id)).map(id => ({
    id, ...souvenirs[id],
    ability: hero.skills.find(skill => skill.id === abilityPrizes[id]?.skill),
    effect: abilityPrizes[id]?.effect,
    orbs: abilityPrizes[id]?.orbs
  }));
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

export function recommendStart(hero, runs, starter) {
  const prize = startingOptions(hero).find(option => option.id === starter);
  if (!prize) throw new RangeError('Недоступный стартовый сувенир');
  const matches = runs.filter(row => row.starter === starter);
  const full = matches.filter(row => row.gear.length === 6);
  if (full.length) {
    const normalize = name => name.toLowerCase().replaceAll('’', "'");
    const learned = new Map();
    for (const row of full) {
      for (const name of row.order) {
        const key = normalize(name);
        learned.set(key, (learned.get(key) || 0) + 1);
      }
    }
    const focus = prize.ability || best(hero.skills, skill => learned.get(normalize(skill.name)) || 0);
    const withSkill = full.filter(row => row.order.some(name => normalize(name) === normalize(focus.name)));
    return { ...routes(withSkill.length ? withSkill : full), prize, focus, matches, exact: true };
  }

  const plan = suggestedStarts[hero.id].find(row => row.prizes.includes(starter));
  const focus = hero.skills.find(s => s.id === plan.skill);
  const gear = plan.gear.split(' ');
  const orders = [
    gear.slice(0, 5),
    ['boots', plan.component, gear[0], gear[1], gear.at(-1)],
    gear
  ];
  return { orders, prize, focus, matches, exact: false };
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
