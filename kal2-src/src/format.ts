import type { Meal, Pin, Rubric } from './types';

export const DAY_MS = 864e5;
export const ZONE = 'Asia/Yekaterinburg';
export const ZONE_MS = 5 * 36e5;
export const BLANK = '\u00a0';

export function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
}
export const plates = (n: number) => plural(n, 'тарелка', 'тарелки', 'тарелок');
export const number = (n: number) => Number(n).toLocaleString('ru-RU');
const dateIn = (t: number, options: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('ru-RU', { timeZone: ZONE, ...options });
export const dayKey = (t: number) => dateIn(t, { year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });

export function dayName(t: number): string {
  const key = dayKey(t);
  if (key === dayKey(Date.now())) return 'Сегодня';
  if (key === dayKey(Date.now() - DAY_MS)) return 'Вчера';
  return dateIn(t, { day: 'numeric', month: 'long' });
}
export function when(t: number): string {
  const name = dayName(t);
  return (name === 'Сегодня' ? 'сегодня' : name === 'Вчера' ? 'вчера' : name) + ' в ' + clock(t);
}
export function ago(t: number): string {
  const minutes = Math.floor((Date.now() - t) / 6e4);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return minutes + ' мин';
  if (minutes < 24 * 60) return Math.floor(minutes / 60) + ' ч';
  return when(t);
}
export function periodLabel(kind: Rubric, start: number): string {
  if (kind === 'day') return dateIn(start, { day: 'numeric', month: 'short' });
  if (kind === 'week') return dateIn(start, { day: 'numeric', month: 'numeric' }) + '–' + dateIn(start + 6 * DAY_MS, { day: 'numeric', month: 'numeric' });
  return dateIn(start, { month: 'long' });
}
function nextMonthStart(t: number): number {
  const d = new Date(t + ZONE_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - ZONE_MS;
}
export function revealText(kind: Rubric, pin: Pin): string {
  if (kind === 'day') return 'выберут завтра';
  if (kind === 'week') return 'выберут в понедельник';
  return 'выберут ' + dateIn(nextMonthStart(pin.end), { day: 'numeric', month: 'long' });
}

export const middle = (meal: Meal) => Math.round(((meal.kcal_min ?? 0) + (meal.kcal_max ?? 0)) / 2);
export const kcalHidden = (meal: Meal) => meal.kcal_min === null || !!meal.kcal_hidden;
export const kcalText = (meal: Meal) => (kcalHidden(meal) ? 'калории скрыты' : '~' + number(middle(meal)) + ' ккал');

const permDate = (t: number) => new Date(t + ZONE_MS);
export const festive = (t: number) => {
  const d = permDate(t), month = d.getUTCMonth(), day = d.getUTCDate();
  return (month === 11 && day >= 14) || (month === 0 && day <= 12);
};
export const newYearsEve = (t: number) => permDate(t).getUTCMonth() === 11 && permDate(t).getUTCDate() === 31;

export const RUBRICS: { kind: Rubric; title: string }[] = [
  { kind: 'day', title: 'Блюдо дня' },
  { kind: 'week', title: 'Блюдо недели' },
  { kind: 'month', title: 'Блюдо месяца' },
];
export const rubric = (kind: Rubric) => RUBRICS.find((r) => r.kind === kind);
