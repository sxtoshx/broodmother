import { strategies, items, branches } from './data.mjs?v=2';
import { heroes, souvenirs, augments, general } from './catalog.mjs?v=2';
import { decodeRuns, recommend, recommendStart, startingOptions } from './builds.mjs?v=3';

const roster = document.querySelector('#roster');
const selection = document.querySelector('#selection');
const build = document.querySelector('#build');

const icons = {
  coins: 'M3 6a6 3 0 1 0 12 0 6 3 0 1 0-12 0v9c0 1.6 2 3 5 3M3 10.5q2 3 7 2.5M15 6v3m1 1a5.5 5.5 0 1 0 .01 0M16 13v5',
  shield: 'M12 2 3.5 5v6Q4 18 12 22q8-4 8.5-11V5ZM12 6v11M8 10h8',
  sword: 'M8 13 17 3l4-1-1 5-10 9Zm-3-2 8 8m-5-3-5 5m-1-2 3 3',
  spark: 'm12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4ZM4 2v4M2 4h4m13 14v4m-2-2h4',
  summon: 'M12 2c0 5-8 7-8 12a8 8 0 0 0 16 0c0-3-2-5-2-5s-.5 3-3 3q2-6-3-10ZM9 15l1 1m5-1-1 1',
  crown: 'm3 6 5 5 4-8 4 8 5-5-2 11H5Zm2.5 14h13M12 12v1'
};

function tier(rank) {
  return `<strong class="tier" data-tier="${rank}">${rank}</strong>`;
}

function art(id) {
  return `<img alt="" src="icons/${id}.webp">`;
}

function tabs(list, panel, labels, render, afterRender) {
  list.innerHTML = labels.map((label, i) => `
    <button role="tab" id="${list.id}-${i}" aria-controls="${panel.id}">${label}</button>
  `).join('');
  const buttons = [...list.children];
  function select(i) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-selected', index === i);
      button.tabIndex = index === i ? 0 : -1;
    });
    list.style.setProperty('--tab', i);
    panel.setAttribute('aria-labelledby', buttons[i].id);
    panel.innerHTML = render(i);
    afterRender?.(i);
  }
  buttons.forEach((button, i) => {
    button.onclick = () => select(i);
    button.onkeydown = event => {
      const last = buttons.length - 1;
      const next = {
        ArrowLeft: i ? i - 1 : last,
        ArrowRight: i === last ? 0 : i + 1,
        Home: 0, End: last
      }[event.key];
      if (next == null) return;
      event.preventDefault();
      select(next);
      buttons[next].focus();
    };
  });
  select(0);
}

tabs(document.querySelector('#topics'), document.querySelector('#tips'),
  strategies.map(({ title, icon }) => `
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[icon]}"/></svg>${title}`),
  i => strategies[i].tips.map(([title, text]) => `
    <div class="enter"><h3>${title}</h3><p>${text}</p></div>
  `).join('')
);

const modifiers = document.querySelector('#modifiers');
const archive = document.querySelector('#archive');
const heroSearch = document.querySelector('#hero-search');
const sort = document.querySelector('#sort');
const ranks = ['SSS','SS','S','A','B','C','D','F'];
const owners = new Map();
for (const group of [...heroes.flatMap(h => h.skills), ...Object.values(souvenirs)]) {
  for (const id of group.affixes) {
    const names = owners.get(id) || [];
    names.push(group.name);
    owners.set(id, names);
  }
}

function reveal(element) {
  const rect = element.getBoundingClientRect();
  if (rect.top < 74 || rect.bottom > innerHeight) {
    element.scrollIntoView({ block: 'start', behavior: BroodMotion.enabled() ? 'smooth' : 'instant' });
  }
}

function normalize(text) {
  return text.toLowerCase().replaceAll('ё', 'е').replace(/['’.\s_-]/g, '');
}

function label(id) {
  const a = augments[id];
  return a.name || a.stats.map(([name]) => name).join(' · ');
}

function describe(id) {
  const { kind, title, name, stats, requires, disabled, base } = augments[id];
  const detail = stats ? stats.map(([key, values]) =>
    `<span>${key}</span><span class="levels">${values.split(' ').map(v => `<b>${v === '0' ? '—' : v}</b>`).join('')}</span>`
  ).join('') : `<span>${name}${base ? ` · ${base} за ступень` : ''}</span>`;
  return `${kind ? `<small>${kind} · ${title}</small>` : ''}${detail}
    ${requires ? `<small>Нужен Aghanim’s ${requires}</small>` : ''}
    ${disabled ? '<small>Выпадение отключено</small>' : ''}`;
}

function shopping(route, hint, row, affix) {
  return `<p class="hint enter">${hint}</p>
    <ol>${route.map((id, i) => {
      const [name, note] = items[id];
      const socket = row?.sockets.some((list, index) => row.gear[index] === id && list.some(s => s.id === affix));
      return `<li class="card enter" style="--i:${i}">
        <div class="item-art">${art(id)}</div>
        <div><b>${name}</b>${socket ? '<small>С этой примочкой</small>' : ''}<p>${note}</p></div>
      </li>`;
    }).join('')}</ol>`;
}

let hero = heroes.find(h => h.id === 'mars');
let runs;
let current;
let pending;
let category;

async function loadRuns(openArchive = false) {
  const active = hero;
  pending?.abort();
  const controller = pending = new AbortController();
  const button = document.querySelector('#all-runs');
  button.disabled = true;
  button.textContent = 'Загружаем сборки…';
  let data;
  try {
    const response = await fetch(`runs/${hero.id}.json?v=3`, { signal: controller.signal });
    if (!response.ok) throw new Error(response.status);
    data = await response.json();
  } catch {
    if (controller.signal.aborted) return;
    pending = null;
    button.disabled = false;
    button.textContent = 'Загрузить билды героя';
    build.innerHTML = '<p class="notice">Архив не загрузился. <button class="link">Повторить</button></p>';
    build.querySelector('button').onclick = () => loadRuns(openArchive);
    return;
  }
  if (controller.signal.aborted || hero !== active) return;
  pending = null;
  runs = decodeRuns(data);
  button.disabled = false;
  button.textContent = `Все билды героя · ${runs.length}`;
  if (current) showBuild();
  else build.replaceChildren();
  if (openArchive) showArchive(runs);
}

function resetBuild() {
  current = null;
  archive.hidden = true;
  modifiers.replaceChildren();
  build.replaceChildren();
}

function buttons(group, list, render, choose) {
  group.innerHTML = list.map((entry, i) => `
    <button class="card enter" style="--i:${Math.min(i, 7)}" aria-pressed="false">${render(entry)}</button>
  `).join('');
  for (const [i, button] of [...group.children].entries()) {
    button.onclick = () => {
      for (const other of group.children) other.setAttribute('aria-pressed', other === button);
      choose(list[i]);
    };
  }
}

function selectGroup(group) {
  const { skill, relic, affix } = group;
  if (!affix) {
    const ids = skill?.affixes || souvenirs[relic].affixes;
    modifiers.innerHTML = `<div class="subhead"><h4>Примочки · ${skill?.name || souvenirs[relic].name}</h4>
        <span>Значения по уровням I – IV</span></div>
      <div id="effects" role="group" aria-label="Уточните примочку"></div>`;
    const effects = document.querySelector('#effects');
    buttons(effects, [null, ...ids], id => id ? describe(id) : 'Любая примочка',
      id => {
        current = { ...group, affix: id };
        showBuild();
        reveal(build);
      });
    effects.firstElementChild.setAttribute('aria-pressed', true);
  }
  current = group;
  showBuild();
  reveal(affix ? build : modifiers);
}

function showStarters(grid, query) {
  const list = startingOptions(hero).filter(o =>
    normalize([o.name, o.ability?.name, o.effect || o.tip].join(' ')).includes(query));
  if (!list.length) {
    grid.replaceChildren();
    return;
  }
  const personal = list.filter(o => o.ability);
  const common = list.filter(o => !o.ability);
  grid.innerHTML = `
    <div class="personal" role="group" aria-label="Усиления способностей героя"></div>
    ${common.length ? `<details ${query ? 'open' : ''}>
      <summary>Общие стартовые сувениры · ${common.length}</summary>
      <div class="common" role="group" aria-label="Общие стартовые сувениры"></div>
    </details>` : ''}`;
  function choose(prize) {
    for (const button of grid.querySelectorAll(prize.ability ? '.common button' : '.personal button')) {
      button.setAttribute('aria-pressed', false);
    }
    current = { starter: prize.id };
    showBuild();
    reveal(build);
  }
  buttons(grid.querySelector('.personal'), personal, o => `
    <span class="prize-name">${art(o.icon || o.id)}<span><b>${o.name}</b><small>${o.ability.name}</small></span>${tier(o.ability.tier)}</span>
    <span class="effect">${o.effect}</span>`, choose);
  if (common.length) {
    buttons(grid.querySelector('.common'), common, o => `${art(o.id)}<b>${o.name}</b>`, choose);
  }
}

function showOptions() {
  resetBuild();
  const grid = document.querySelector('#abilities');
  const query = normalize(document.querySelector('#filter').value);
  const matches = id => {
    const { title, kind, requires } = augments[id];
    return normalize([id, label(id), title, kind, requires].join(' ')).includes(query);
  };
  if (category === 0) {
    showStarters(grid, query);
  } else if (category === 3) {
    buttons(grid, general.filter(matches), describe, affix => selectGroup({ affix }));
  } else {
    const skills = category === 1;
    const list = skills ? hero.skills : hero.relics.map(id => ({ id, ...souvenirs[id] }))
      .sort((a, b) => Number(!hero.skills.some(s => s.souvenir === a.id)) - Number(!hero.skills.some(s => s.souvenir === b.id)));
    const filtered = list.filter(o => normalize(o.name).includes(query) || o.affixes.some(matches));
    buttons(grid, filtered, o => `${art(o.icon || o.id)}<span><b>${o.name}</b>
      <small>${o.tier ? `${o.tier} · ` : ''}Примочки · ${o.affixes.length}</small></span>`,
      o => selectGroup(skills ? { skill: o } : { relic: o.id }));
  }
  if (!grid.childElementCount) grid.innerHTML = '<p>Совпадений нет. Попробуйте другое название.</p>';
}

function showHero(selected) {
  hero = selected;
  runs = null;
  selection.innerHTML = `
    <div class="hero-info enter">
      <h3>${hero.name} ${tier(hero.tier)}</h3>
      <p>${hero.role}</p>
      <button class="link" id="all-runs">Все билды героя</button>
    </div>
    <div id="groups" class="tabs" role="tablist" aria-label="Источник примочки"></div>
    <div id="options" class="skills" role="tabpanel"></div>`;
  document.querySelector('#all-runs').onclick = () => {
    if (runs) showArchive(runs);
    else loadRuns(true);
  };
  const headings = ['Что вы взяли бесплатно до первого боя?', 'Примочки на способности', 'Все сувениры за забег', 'Предметы, проклятия и события'];
  tabs(document.querySelector('#groups'), document.querySelector('#options'),
    ['Старт', 'Способности', 'Все сувениры', 'Общие примочки'],
    i => `<div class="toolbar enter"><h4 id="prompt">${headings[i]}</h4>
      <input type="search" id="filter" placeholder="${i === 0 ? 'Сувенир или способность' : 'Поиск по примочкам'}" aria-label="Поиск по названиям и эффектам"></div>
      <p>${i === 0 ? 'Найдите свой вариант из трёх предложенных Помятышем. Усиления способностей героя идут первыми.' :
        'Здесь учитывается весь забег. Для бесплатного выбора до первой волны откройте «Старт».'}</p>
      <div id="abilities" class="${i === 0 ? 'starters' : i === 3 ? 'general' : ''}" role="group" aria-labelledby="prompt"></div>`,
    i => {
      category = i;
      document.querySelector('#filter').oninput = showOptions;
      showOptions();
    });
  loadRuns();
}

function showRoster() {
  const query = normalize(heroSearch.value);
  const list = heroes.filter(h => normalize(`${h.name} ${h.aliases}`).includes(query));
  if (sort.value === 'tier') list.sort((a, b) => ranks.indexOf(a.tier) - ranks.indexOf(b.tier));
  buttons(roster, list, h => `${art(h.id)}${tier(h.tier)}<b class="${/\S{9}/.test(h.name) ? 'long' : ''}">${h.name}</b>`, h => {
    if (hero !== h) showHero(h);
    reveal(selection);
  });
  roster.children[list.indexOf(hero)]?.setAttribute('aria-pressed', true);
  if (!list.length) roster.innerHTML = '<p>Такого героя в ростере нет.</p>';
  document.querySelector('#total').textContent = query ? `Найдено · ${list.length}` :
    `${heroes.length} герой · ${Object.keys(souvenirs).length} сувенира · ${Object.keys(augments).length} примочек`;
}

function rollTarget(ids, matches) {
  const sorted = ids.filter(id => !augments[id].disabled && !augments[id].requires)
    .map(id => ({ id, count: matches.filter(row => row.affixes.has(id)).length }))
    .sort((a,b) => b.count - a.count);
  if (!sorted.length) return '';
  return augments[sorted[0].id].stats.map(([name]) =>
    name.replace('Снижение · перезарядка', 'Сокращение перезарядки')
      .replace('Снижение · расход маны', 'Снижение расхода маны')
      .replace('Снижение · восстановление заряда', 'Ускорение восстановления заряда')
      .replace(/ %$/, '')
  ).join(', ');
}

function openingBuild({ prize, focus, matches, exact, meta, early, boss, orders }) {
  const title = prize.ability ? focus.title || focus.name : focus.name;
  const roll = rollTarget(focus.affixes, matches);
  const upgrade = rollTarget(prize.affixes, matches);
  const description = prize.ability ? focus.plan : prize.tip;
  const evidence = exact ? 'Только победы с этим бесплатным выбором' :
    'Авторский закуп. В архиве нет шести итоговых слотов с этим стартом.';
  build.innerHTML = `
    <article class="panel enter">
      <div class="summary opening">
        <div>
          <div class="eyebrow">До первого боя · ${hero.name}</div>
          <div class="build-head">
            <h3>${prize.name}</h3>
            <span>Эффективность билда: ${tier(focus.tier)}</span>
          </div>
          <p><b>${title}</b> · ${description}</p>
          ${prize.orbs ? `<p class="picked">Сферы для ${focus.name} · ${prize.orbs}</p>` : ''}
        </div>
        <aside>
          ${art(prize.icon || prize.id)}
          <div><span class="eyebrow">Что искать в лавке</span>
            <p><b>${focus.name}</b> · ${roll}</p>
            <p><b>${prize.name}</b> · ${upgrade}</p>
          </div>
        </aside>
      </div>
      ${exact ? '' : `<p class="editorial">${evidence}</p>`}
      <div class="tabs" id="branches" role="tablist" aria-label="Ветка закупа"></div>
      <div id="shopping" role="tabpanel" tabindex="0"></div>
      <div class="toolbar results">
        <span>${exact ? evidence : 'Победы с таким стартом · ' + matches.length}</span>
        ${matches.length ? `<button class="link" id="open-runs">Смотреть сборки · ${matches.length} ↓</button>` : ''}
      </div>
    </article>`;
  const hints = ['Основные предметы по частоте в победных сборках с этим стартом.',
    'Первые компоненты, основа и цель на лейт.', 'Все шесть слотов к финальному боссу.'];
  tabs(document.querySelector('#branches'), document.querySelector('#shopping'),
    branches.map(([title]) => title), i => {
      const run = [meta, early, boss][i];
      const sequence = run ? `
        <div class="sequence enter">
          <p><b>Первые уровни</b> ${run.order.join(' → ')}</p>
          <p><b>Стартовый закуп</b> ${run.start.map(id => items[id][0]).join(' → ')}</p>
        </div>` : `<p class="sequence enter">Приоритет прокачки · ${focus.name}</p>`;
      const hint = run ? `${hints[i]} Пример с уровня сложности ${run.difficulty}.` : branches[i][1];
      return sequence + shopping(orders[i], hint);
    });
  if (matches.length) document.querySelector('#open-runs').onclick = () => showArchive(matches, current);
}

function showBuild() {
  archive.hidden = true;
  if (!runs) {
    build.innerHTML = '<p class="notice">Загружаем сборки…</p>';
    if (!pending) loadRuns();
    return;
  }
  if (current.starter) return openingBuild(recommendStart(hero, runs, current.starter));
  const { skill, relic, affix } = current;
  const { matches, focus, exact, curated, orders, meta, early, boss } = recommend(hero, runs, current);
  const id = relic || focus.souvenir;
  const souvenir = souvenirs[id];
  const name = skill ? focus.title || focus.name : `${focus.name} · ${relic ? souvenir.name : label(affix)}`;
  const chosen = affix ? augments[affix] : null;
  const warnings = [];
  if (chosen?.requires) warnings.push(`Нужен Aghanim’s ${chosen.requires}.`);
  if (chosen?.disabled) warnings.push('Выпадение этой примочки отключено.');
  if (!exact) warnings.push('В архиве нет полного инвентаря с этим выбором. Ниже пример закупа для героя.');
  const storage = exact && affix ? meta.gear.filter((_, i) => meta.sockets[i].some(s => s.id === affix)) : [];
  const extra = storage.length ? `В примере примочка стоит на ${storage.map(key => items[key][0]).join(', ')}.` : '';
  const alternative = focus.affixes.find(key => key !== affix && meta.affixes.has(key) && !augments[key].disabled);
  const tip = souvenir.tip || (alternative ? `Ищите также «${label(alternative)}» для ${focus.name}.` : `Усиливайте ${focus.name}.`);
  build.innerHTML = `
    <article class="panel enter">
      <div class="summary">
        <div>
          <div class="build-head">
            <h3>${name}</h3>
            <span>Эффективность билда: ${tier(focus.tier)}</span>
          </div>
          <p>${focus.plan}</p>
          ${affix ? `<p class="picked"><b>${label(affix)}</b> ${chosen.tip || ''} ${extra}</p>` : ''}
          ${warnings.length ? `<p class="warning">${warnings.join(' ')}</p>` : ''}
        </div>
        <aside>
          ${art(souvenir.icon || id)}
          <div><span class="eyebrow">Сувенир</span><b>${souvenir.name}</b><p>${tip}</p></div>
        </aside>
      </div>
      <div class="tabs" id="branches" role="tablist" aria-label="Ветка закупа"></div>
      <div id="shopping" role="tabpanel" tabindex="0"></div>
      <div class="toolbar results">
        <span>${matches.length ? 'Победные сборки по выбору' : 'Точных совпадений нет'}</span>
        <button class="link" id="open-runs">${matches.length ? `Смотреть сборки · ${matches.length}` : `Все билды героя · ${runs.length}`} ↓</button>
      </div>
    </article>`;
  const hints = ['Основа сборки по частоте предметов в победных забегах. Покупайте слева направо.',
    'Ранние компоненты из первых комнат, основные покупки и цель на лейт.',
    `Финальные слоты из победы на сложности ${boss.difficulty} в порядке покупки.`];
  tabs(document.querySelector('#branches'), document.querySelector('#shopping'),
    branches.map(([title]) => title), i => shopping(orders[i], curated ? branches[i][1] : hints[i],
      exact && !curated ? [meta, early, boss][i] : null, affix));
  document.querySelector('#open-runs').onclick = () =>
    showArchive(matches.length ? matches : runs, matches.length ? current : null);
}

function loadout(row, choice) {
  const inventory = row.gear.map((key, i) => `
    <div class="slot">
      <div>${art(key)}<b>${items[key][0]}</b></div>
      ${row.sockets[i].map(({ id, level }) => {
        const active = choice?.affix ? choice.affix === id :
          (choice?.skill || souvenirs[choice?.relic || choice?.starter])?.affixes.includes(id);
        const prefix = owners.get(id)?.join(' / ') || augments[id].kind;
        return `<p class="${active ? 'picked' : ''}"><b>${prefix}</b> · ${label(id)}${level <= 4 ? ` · ур. ${level}` : ''}</p>`;
      }).join('')}
    </div>`).join('');
  return `<div class="enter">
    <h4>Сложность ${row.difficulty}</h4>
    <p><b>Бесплатный выбор</b> ${row.starter ? souvenirs[row.starter].name : 'Нет записи'}</p>
    ${row.starter ? `<p><b>Ещё предлагали</b> ${row.offered.filter(id => id !== row.starter).map(id => souvenirs[id].name).join(' · ')}</p>` : ''}
    <p><b>Стартовый закуп</b> ${row.start.map(id => items[id][0]).join(' → ') || 'Нет данных'}</p>
    <p><b>Прокачка</b> ${row.order.join(' → ') || 'Нет данных'}</p>
    <div class="relics">${row.relics.map(key => `<span>${art(souvenirs[key].icon || key)}${souvenirs[key].name}</span>`).join('')}</div>
    <div class="inventory">${inventory || '<p>Финальные предметы в записи отсутствуют.</p>'}</div>
    </div>`;
}

function showArchive(rows, choice) {
  const gear = [...new Set(rows.flatMap(row => row.gear))].sort((a,b) => items[a][0].localeCompare(items[b][0]));
  const levels = [...new Set(rows.map(row => row.difficulty))].sort((a,b) => a - b);
  const relics = [...new Set(rows.flatMap(row => row.relics))].sort((a,b) => souvenirs[a].name.localeCompare(souvenirs[b].name));
  const affixes = [...new Set(rows.flatMap(row => [...row.affixes]))].filter(id => id !== choice?.affix)
    .map(id => [id, `${owners.get(id)?.join(' / ') || augments[id].kind} · ${label(id)}`])
    .sort((a,b) => a[1].localeCompare(b[1], 'ru'));
  const scope = choice?.starter ? `Бесплатный выбор · ${souvenirs[choice.starter].name}` :
    choice?.skill?.name || souvenirs[choice?.relic]?.name;
  archive.hidden = false;
  archive.innerHTML = `<div class="toolbar">
    <h3>${hero.name} · ${rows.length}</h3>
    <p>${[scope, choice?.affix && label(choice.affix)].filter(Boolean).join(' · ') || 'Все победные сборки героя'}</p>
    </div>
    <div class="run-filters">
    <select id="difficulty" aria-label="Сложность"><option value="">Все сложности</option>
      ${levels.map(n => `<option value="${n}">Сложность ${n}</option>`).join('')}</select>
    <select id="item" aria-label="Предмет в финале"><option value="">Все предметы</option>
      ${gear.map(id => `<option value="${id}">${items[id][0]}</option>`).join('')}</select>
    <select id="relic" aria-label="Сувенир в забеге"><option value="">Все сувениры</option>
      ${relics.map(id => `<option value="${id}">${souvenirs[id].name}</option>`).join('')}</select>
    <select id="socket" aria-label="Примочка в финале"><option value="">${choice?.affix ? 'Вторая примочка' : 'Все примочки'}</option>
      ${affixes.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select>
    </div>
    <div class="pager">
      <button aria-label="Предыдущая сборка">←</button>
      <input type="number" min="1" value="1" aria-label="Номер сборки" inputmode="numeric">
      <span></span>
      <button aria-label="Следующая сборка">→</button>
    </div>
    <div id="loadout" aria-live="polite"></div>`;
  const difficulty = document.querySelector('#difficulty');
  const item = document.querySelector('#item');
  const relic = document.querySelector('#relic');
  const socket = document.querySelector('#socket');
  const pager = archive.querySelector('.pager');
  const [prev, number, total, next] = pager.children;
  let active;
  function page(position) {
    const n = Math.max(1, Math.min(active.length, Math.floor(position) || 1));
    number.value = n;
    total.textContent = `из ${active.length}`;
    prev.disabled = n <= 1;
    next.disabled = n >= active.length;
    pager.hidden = !active.length;
    document.querySelector('#loadout').innerHTML = active.length ? loadout(active[n - 1], choice) :
      '<p>Таких сборок нет. Измените один из фильтров.</p>';
  }
  function filter() {
    active = rows.filter(row => (!difficulty.value || row.difficulty === Number(difficulty.value))
      && (!item.value || row.gear.includes(item.value))
      && (!relic.value || row.relics.includes(relic.value))
      && (!socket.value || row.affixes.has(socket.value)));
    number.max = active.length;
    page(1);
  }
  prev.onclick = () => page(number.valueAsNumber - 1);
  next.onclick = () => page(number.valueAsNumber + 1);
  number.onchange = () => page(number.valueAsNumber);
  number.onkeydown = event => { if (event.key === 'Enter') number.blur(); };
  archive.querySelector('.run-filters').onchange = filter;
  filter();
  reveal(archive);
}

heroSearch.oninput = sort.onchange = showRoster;
showRoster();
showHero(hero);
