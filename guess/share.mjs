const lines = Object.freeze([
  'Сразился с Азалиной за янтарём. Героев вроде отгадал. Не помню.',
  'Азалина загадала четверых. Я отгадал всех, а янтаря так и не увидел.',
  'Паутина запуталась, я нет. Все четыре загадки Азалины разгаданы.',
  'У Азалины четыре загадки, у меня четыре отгадки. Янтарь всё ещё ищем.',
  'Думал зайти на одну загадку. Азалина выдала четыре. Пришлось отгадать всех.',
  'Пауков не считал. Героев Азалины отгадал всех.',
  'Четыре героя названы. Азалина сказала: «Завтра ещё».',
  'Азалина спрятала героев в паутине. Я вытащил всех четверых.'
]);

export function makeShareMessage(url, previous = -1, random = Math.random) {
  const hasPrevious = Number.isInteger(previous) && previous >= 0 && previous < lines.length;
  let index = Math.floor(random() * (lines.length - Number(hasPrevious)));
  if (hasPrevious && index >= previous) index++;
  const phrase = lines[index];
  return { index, phrase, text: url + '\n' + phrase };
}

// Telegram's native share URL opens the chat picker and puts the URL first.
export function telegramShareHref(url, phrase) {
  return 'tg://msg_url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(phrase);
}
