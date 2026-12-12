const DAY = 24 * 3600_000;

export const streakOf = (days, today) => {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  let best = 0, run = 0, previous = null;
  for (const day of sorted) {
    run = previous !== null && day - previous === DAY ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const lastDay = sorted.at(-1);
  const alive = lastDay === today || lastDay === today - DAY;
  return { now: alive ? run : 0, best };
};

export const weekChart = (meals, week, today) => Array.from({ length: 7 }, (_, i) => {
  const day = week + i * DAY;
  return day > today ? null : meals.filter((m) => m.day === day).reduce((sum, m) => sum + m.kcal, 0);
});

const firstWord = (name) => String(name).toLowerCase().split(/[^\p{L}\p{N}-]+/u).find(Boolean);

export const favoriteOf = (meals) => {
  const tally = new Map();
  for (const meal of meals) {
    for (const word of new Set(meal.names.map(firstWord).filter(Boolean))) {
      const seen = tally.get(word) || { count: 0, last: -Infinity };
      tally.set(word, { count: seen.count + 1, last: Math.max(seen.last, meal.at) });
    }
  }
  const [word, top] = [...tally].sort(([, a], [, b]) => b.count - a.count || b.last - a.last)[0] || [];
  return word ? { name: word[0].toUpperCase() + word.slice(1), count: top.count } : null;
};

const BADGES = [
  { code: 'mayor', title: 'Мэр', why: 'Был мэром Добрянки: съел больше всех за неделю.', count: (s) => s.mayorWeeks },
  { code: 'day', title: 'Блюдо дня', why: 'Тарелка собрала больше всех реакций за день.', count: (s) => s.wins.filter((w) => w.kind === 'day').length },
  { code: 'week', title: 'Блюдо недели', why: 'Тарелка собрала больше всех реакций за неделю.', count: (s) => s.wins.filter((w) => w.kind === 'week').length },
  { code: 'month', title: 'Блюдо месяца', why: 'Тарелка собрала больше всех реакций за месяц.', count: (s) => s.wins.filter((w) => w.kind === 'month').length },
  { code: 'night', title: 'Ночной жор', why: 'Три тарелки с полуночи до пяти утра.', earned: (s) => s.meals.filter((m) => m.hour < 5).length >= 3 },
  { code: 'early', title: 'Ранняя пташка', why: 'Три тарелки с пяти до восьми утра.', earned: (s) => s.meals.filter((m) => m.hour >= 5 && m.hour < 8).length >= 3 },
  { code: 'streak7', title: 'Неделя подряд', why: 'Семь дней подряд хотя бы с одной тарелкой.', earned: (s) => s.best >= 7 },
  { code: 'streak30', title: 'Месяц подряд', why: 'Тридцать дней подряд хотя бы с одной тарелкой.', earned: (s) => s.best >= 30 },
  { code: 'shawarma', title: 'Шаурмист', why: 'Пять тарелок с шаурмой.', earned: (s) => s.meals.filter((m) => m.names.some((n) => /шаурм/i.test(n))).length >= 5 },
  { code: 'heavy', title: 'Тяжеловес', why: 'Одна тарелка на 1500 ккал и больше.', earned: (s) => s.meals.some((m) => m.kcal >= 1500) },
  { code: 'hundred', title: 'Сотка', why: 'Сто тарелок в ленте.', earned: (s) => s.meals.length >= 100 },
];

export const badgesOf = (state) => BADGES.flatMap(({ code, title, why, count, earned }) => {
  if (count) {
    const n = count(state);
    return n ? [{ code, title, why, ...(n > 1 ? { count: n } : {}) }] : [];
  }
  return earned(state) ? [{ code, title, why }] : [];
});
