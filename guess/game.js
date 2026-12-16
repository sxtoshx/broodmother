import { makeShareMessage, telegramShareHref } from './share.mjs?v=2';
import { createModeClock, elapsedValue, formatElapsed } from './results.mjs?v=1';
import { DAY, MODES, CLASSIC_HINTS, EXTRA_HINT_AT, dayAt, nextDayAt, dailyPuzzles, classicHint,
  matchRank, normalize, classicCompare, screenScale, restore, readMode, winStats, abilitySettings } from './core.mjs?v=5';

const $ = id => document.getElementById(id);
let oracle;
if(window.BroodMotion?.enabled())import('./oracle.mjs?v=2026121601').then(module=>{
  oracle=module.createOracle();
}).catch(()=>{});
const form = $('guess-form');
const input = $('hero-query');
const options = $('hero-options');
const submit = $('guess-button');
const status = $('game-status');
const rows = $('guess-rows');
const board = $('board');
const winner = $('winner');
const boardNavigation=$('board-navigation'), boardPrev=$('board-prev'), boardNext=$('board-next');
function updateBoardNavigation() {
  const max=board.scrollWidth-board.clientWidth;
  boardNavigation.hidden=!board.getClientRects().length || board.classList.contains('compact') || max<=2;
  boardPrev.disabled=board.scrollLeft<=2;
  boardNext.disabled=board.scrollLeft>=max-2;
}
function scrollHints(direction,event) {
  const heroWidth=rows.firstElementChild?.firstElementChild?.getBoundingClientRect().width || 114;
  board.scrollBy({left:direction*Math.max(80,board.clientWidth-heroWidth-24),
    behavior:event.detail && window.BroodMotion?.enabled()?'smooth':'instant'});
}
boardPrev.addEventListener('click',event=>scrollHints(-1,event));
boardNext.addEventListener('click',event=>scrollHints(1,event));
board.addEventListener('scroll',updateBoardNavigation,{passive:true});
window.addEventListener('resize',updateBoardNavigation);
if(window.ResizeObserver) {
  const observer=new ResizeObserver(updateBoardNavigation);
  observer.observe(board); observer.observe(board.querySelector('table'));
}
const playView = $('play-view');
const resultsView = $('daily-result');
const resultsLink = $('results-link');
const shareDialog = $('share-dialog');
const shareCopy = $('share-copy');
const shareNote = $('share-note');
const shareHint = $('share-hint');
const shareNative = $('share-native');
const shareTelegram = $('share-telegram');
let shareVariant=-1, shareRun=0, nativeShareAvailable=false, nativeSharePending=false;

const attributes = ['Сила','Ловкость','Интеллект','Универсал'];
const positionNames = ['','Керри','Мид','Оффлейн','Частичная поддержка','Полная поддержка'];
const attackNames = { 1:'Ближний', 2:'Дальний' };
const complexityNames = ['','Низкая','Средняя','Высокая'];
const headers = ['Герой','Пол','Раса','Позиции','Атрибут','Тип атаки','Сложность','Год дебюта'];
const modeText = {
  classic:'Один герой на всех. Назови любого героя, а подсказки покажут, где ты близко.',
  quote:'Кто произносит эту фразу в игре? После шести промахов можно послушать оригинальную реплику.',
  ability:'Кому принадлежит эта способность? После шести промахов откроется её название.',
  screen:'Кто изображён на загрузочном экране? С каждой попыткой видно больше.'
};
const abilityCdn = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/abilities/';
const aliases = {
  1:['ам','антимаг'],2:['акс'],5:['цм','кристалка'],6:['дровка','траха'],7:['шейкер','шакер'],8:['джагер','джаггернаут'],
  9:['мирана','потма'],10:['морф','морфлинг'],11:['сф','невермор'],12:['пл','фантом лансер'],13:['пак'],
  14:['пудж','пуджик'],15:['бритва','разор'],16:['сэнд кинг','ск'],17:['шторм'],18:['свен'],19:['тини'],
  20:['венга'],21:['виндраннер','вр','ветрянка'],22:['зевс'],23:['кунка'],25:['лина'],26:['лион'],
  27:['раста','шаман'],28:['слардар'],29:['тайд'],30:['вд','вич доктор'],31:['лич'],32:['рики'],33:['энигма'],
  34:['тинкер'],35:['снайпер','дед'],36:['некр','некрофос'],37:['варлок'],38:['бист','бистмастер'],39:['квопа'],
  40:['вено','веномансер'],41:['воид','войд'],42:['вк','скелет'],43:['дп','профетка'],44:['мортра','па'],
  46:['та','темпларка'],48:['луна'],49:['дк','драгон найт'],50:['дазл'],51:['клок'],52:['лешрак'],
  53:['фура'],54:['гуля','лайфстилер'],55:['дарксир','дс'],56:['бон флетчер','клинкз'],57:['омник'],
  58:['энч','энчантресс'],59:['хускар'],60:['найт сталкер','баланар'],61:['брудка','бруда','брудмазер','паучиха'],
  62:['баунти','бх'],63:['вивер'],64:['джакиро'],65:['бэт','бэтрайдер'],66:['чен'],67:['спектра'],
  68:['аппарат','аа'],69:['дум'],70:['урса'],71:['бара','спирит брейкер'],72:['гиро','гирокоптер'],
  73:['алхимик','алхим'],74:['инвокер','инвок'],75:['сайленсер','сало'],76:['од','дестр'],77:['ликан','волк'],
  78:['брю','панда'],79:['шд'],80:['медведь','лондруид'],81:['цк'],82:['мипо'],83:['треант'],
  84:['огр'],85:['андаинг','зомби'],86:['рубик','рубикк'],87:['дизраптор'],88:['нюкс','никс'],
  89:['нага'],90:['котл'],91:['висп','ио'],92:['визаж'],93:['сларк'],94:['медуза','дуза'],
  95:['тролль'],96:['кентавр'],97:['магнус'],98:['тимбер','пила'],99:['бристл'],100:['туск'],
  101:['скай','скаймаг'],102:['абаддон'],103:['элдер титан','ет'],104:['лк','лега'],105:['течис','минер'],
  106:['эмбер'],107:['земеля','эрт спирит'],108:['андерлорд','питлорд'],109:['террор','тб'],110:['феникс'],
  111:['оракл','оракул'],112:['виверна','виверн'],113:['арк','арк варден'],114:['мк','мартышка'],
  119:['бэдлам','виллоу','фея'],120:['панго','пангольер'],121:['грим','гримстроук'],123:['худвинк','белка'],
  126:['войд спирит','воид спирит'],128:['снэпка','бабка'],129:['марс'],131:['рингмастер'],135:['донбрейкер','донна'],
  136:['марси'],137:['праймал бист','пб'],138:['муэрта'],145:['кез'],150:['Bex','Bogg','Bex and Bogg','Бекс','Богг','Бекс и Богг','Бекс Богг'],155:['ларго']
};
const releaseLabel = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'UTC'});
const labels = { hit:['✓','Совпало'], near:['≈','Частично совпало'], miss:['×','Не совпало'],
  up:['↑','У загаданного героя больше'], down:['↓','У загаданного героя меньше'] };
const stamp = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
const classicKey = 'bm-hero-guess-v1';
const keyFor = name => name==='classic' ? classicKey : classicKey+':'+name;
const statsKey = name=>classicKey+':wins:'+name;
const modeLinks = Array.from(document.querySelectorAll('.modes a'));
const challenge = $('challenge');
const challengeContent = $('challenge-content');
const hints = $('classic-hints');
let mode=readMode(location.hash), roster, catalog, byId, activeDay, puzzles, answer, guesses=[], choices=[], highlighted=-1;
let renderedPuzzle=null, challengeView=null, hintCache='';
let resultsOpen=false, finishedElapsed=null;
const clockKey = name=>classicKey+':clock:'+name;
const modeClock=createModeClock({
  now:()=>performance.now(),
  read(name,day) {
    try {
      const value=JSON.parse(localStorage.getItem(clockKey(name)));
      return value?.day===day ? value.elapsedMs : null;
    } catch { return null; }
  },
  write(name,day,elapsedMs) {
    try {
      const value=JSON.parse(localStorage.getItem(clockKey(name)));
      if(value?.day>day || (value?.day===day && elapsedValue(value.elapsedMs)>elapsedMs))return;
      localStorage.setItem(clockKey(name),JSON.stringify({day,elapsedMs}));
    } catch {}
  }
});
let savedChallenge = {};
const challengeSettings = () => abilitySettings(guesses.length, savedChallenge);
function inChallenge() {
  const { gray, rotate } = challengeSettings();
  return gray.on || rotate.on;
}

const won = () => Boolean(answer) && guesses.at(-1) === answer.id;
function startClock() {
  if(answer && !resultsOpen && !won() && !document.hidden)modeClock.start(mode,activeDay);
}

function setStatus(text) { status.textContent = text; }
function make(tag, text, cls) {
  const elem=document.createElement(tag);
  if(text)elem.textContent=text;
  if(cls)elem.className=cls;
  return elem;
}
function save() {
  const progress = {day:activeDay,ids:guesses};
  if(won() && finishedElapsed!==null)progress.elapsedMs=finishedElapsed;
  if(mode==='ability') {
    const {gray,rotate}=challengeSettings();
    progress.challenge={gray:gray.on,rotate:rotate.on};
  }
  try { localStorage.setItem(keyFor(mode),JSON.stringify(progress)); } catch {}
}
function todayProgress(name) {
  try {
    const data=JSON.parse(localStorage.getItem(keyFor(name)));
    if (data?.day === activeDay) return data;
  } catch {}
  return null;
}
function modeResults() {
  if(!puzzles)return [];
  return MODES.map(name=>{
    const goal=puzzles[name].id;
    const data=name===mode ? {ids:guesses,elapsedMs:finishedElapsed} : todayProgress(name);
    const ids=name===mode ? guesses : restore(data?.ids,roster,goal);
    return {name,won:ids.at(-1)===goal,attempts:ids.length,elapsedMs:elapsedValue(data?.elapsedMs)};
  });
}
function allModesWon(results=modeResults()) {
  return results.length===MODES.length && results.every(result=>result.won);
}
function renderDailyResult() {
  const results=modeResults(), available=allModesWon(results);
  resultsLink.hidden=!available;
  for(const result of results) {
    const link=modeLinks.find(a=>a.hash==='#'+result.name);
    link.toggleAttribute('data-solved',result.won);
  }
  if(resultsOpen && !available) {
    resultsOpen=false;
    if(location.hash==='#results') history.replaceState(history.state,'','#'+mode);
    showMode();
    startClock();
  }
  resultsView.hidden=!resultsOpen;
  playView.hidden=resultsOpen;
  if(!resultsOpen) {
    if(shareDialog.open)resetShare();
    return;
  }
  $('results-date').textContent=stamp.format(activeDay*DAY);
  $('results-note').hidden=results.every(result=>result.elapsedMs!==null);
  $('results-rows').replaceChildren(...results.map(result=>{
    const tr=make('tr');
    const label=make('th',modeLinks.find(a=>a.hash==='#'+result.name).textContent);
    label.scope='row';
    tr.append(label,make('td',String(result.attempts)),make('td',formatElapsed(result.elapsedMs)));
    return tr;
  }));
}
function restoreMode() {
  const data=todayProgress(mode);
  guesses=restore(data?.ids,roster,puzzles[mode].id);
  savedChallenge=data?.challenge ?? {};
  finishedElapsed=elapsedValue(data?.elapsedMs);
}
function renderStats(solved) {
  let history={};
  try {
    const saved=JSON.parse(localStorage.getItem(statsKey(mode)));
    if(saved && typeof saved==='object' && !Array.isArray(saved))history=saved;
    if(solved && history[activeDay]!==guesses.length) {
      history[activeDay]=guesses.length;
      localStorage.setItem(statsKey(mode),JSON.stringify(history));
    }
  } catch {}
  const stats=winStats(history,activeDay);
  $('puzzle-stats').textContent=stats.played
    ? 'Побед: '+stats.played+' · Серия: '+stats.current+' · Рекорд: '+stats.best+' · Среднее число попыток: '+stats.average.toFixed(1).replace('.',',')+' · С первого раза: '+stats.oneShots+' ('+Math.round(stats.oneShots/stats.played*100)+'%)'
    : 'В этом режиме пока нет побед.';
}
function resetShare() {
  shareRun++;
  if(shareDialog.open) shareDialog.close();
  shareCopy.value='';
  shareNote.textContent='';
}
$('share-result').addEventListener('click',()=>{
  if(shareDialog.open || refreshDay() || !resultsOpen || !allModesWon())return;
  const url=document.querySelector('meta[property="og:url"]').content;
  const {index,phrase,text}=makeShareMessage(url,shareVariant);
  shareVariant=index;
  shareRun++;
  shareCopy.value=text;
  shareTelegram.href=telegramShareHref(url,phrase);
  nativeSharePending=false;
  setNativeShare(canShareText(text));
  shareNote.textContent='';
  shareDialog.showModal();
  window.BroodMotion?.enter(shareDialog,{y:8,scale:.985,duration:190});
});
shareDialog.addEventListener('click',event=>{
  if(event.target===shareDialog)shareDialog.close();
});
function canShareText(text) {
  try {
    return typeof navigator.share==='function' &&
      (typeof navigator.canShare!=='function' || navigator.canShare({text}));
  } catch { return false; }
}
function setNativeShare(available) {
  nativeShareAvailable=available;
  shareNative.disabled=nativeSharePending;
  shareNative.textContent=available ? 'Меню отправки' : 'Скопировать текст';
  shareHint.textContent=available
    ? 'Telegram откроет выбор чата. Меню отправки покажет другие приложения на устройстве.'
    : 'Telegram откроет выбор чата. Готовое сообщение также можно скопировать.';
}
async function openNativeShare() {
  if(!shareDialog.open || !shareCopy.value || nativeSharePending)return;
  if(!nativeShareAvailable)return copyShare();
  const turn=shareRun;
  nativeSharePending=true;
  shareNative.disabled=true;
  shareNote.textContent='';
  try {
    // Передаём одним текстом: отдельное поле URL некоторые приложения переставляют.
    await navigator.share({text:shareCopy.value});
  } catch (error) {
    if(turn!==shareRun || !shareDialog.open || error?.name==='AbortError')return;
    setNativeShare(false);
    shareNote.textContent='Не удалось открыть меню. Нажми «Скопировать текст», чтобы вставить результат вручную.';
  } finally {
    if(turn===shareRun) {
      nativeSharePending=false;
      shareNative.disabled=false;
    }
  }
}
shareNative.addEventListener('click',openNativeShare);
async function copyShare() {
  const turn=shareRun, text=shareCopy.value;
  if(!shareDialog.open || !text)return;
  try {
    await navigator.clipboard.writeText(text);
    if(turn!==shareRun || !shareDialog.open)return;
    shareNote.textContent='Текст и ссылка скопированы.';
  } catch {
    if(turn!==shareRun || !shareDialog.open)return;
    shareCopy.focus(); shareCopy.select();
    shareNote.textContent='Не удалось скопировать автоматически. Скопируй выделенный текст.';
  }
}
function portrait(hero) {
  const img = document.createElement('img');
  img.className='portrait'; img.alt=''; img.width=44; img.height=28;
  img.loading='lazy'; img.decoding='async';
  img.src='https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/'+hero.slug+'.png';
  img.addEventListener('error',()=>{img.hidden=true},{once:true});
  return img;
}
function cell(row, value, result, release) {
  const td=row.insertCell();
  td.className=result==='up'||result==='down'?'miss':result;
  if (release) {
    const time=document.createElement(value===release.slice(0,4)?'time':'span');
    if(time.tagName==='TIME')time.dateTime=release;
    time.textContent=value;
    time.title='В Dota 2: '+releaseLabel.format(new Date(release)); td.append(time);
  } else td.append(value);
  const mark=document.createElement('small');
  mark.setAttribute('aria-label',release&&result==='up'?'Загаданный герой дебютировал позже':release&&result==='down'?'Загаданный герой дебютировал раньше':labels[result][1]);
  mark.textContent=labels[result][0];
  td.append(mark);
}
function showMode() {
  const current='#'+(resultsOpen?'results':mode);
  $('riddle').dataset.mode=current.slice(1);
  for(const link of modeLinks) {
    if(link.hash===current)link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
  $('mode-intro').textContent=resultsOpen?'Время и попытки за сегодняшний день.':modeText[mode];
}

function mediaImage(url,label,cls='') {
  const picture=make('img','',cls);
  picture.src=url; picture.alt=label; picture.decoding='async'; picture.referrerPolicy='no-referrer';
  picture.addEventListener('error',()=>{
    const fallback=make('a','Открыть картинку отдельно','clue-fallback');
    fallback.href=url; fallback.target='_blank'; fallback.rel='noopener noreferrer';
    picture.replaceWith(fallback);
  },{once:true});
  return picture;
}
function audioControl(item) {
  const wrap=make('div','','clue-actions');
  const button=make('button','Послушать реплику');
  button.type='button';
  const audio=make('audio'); audio.preload='none'; audio.controls=true; audio.hidden=true;
  const note=make('p','','clue-fallback'); note.setAttribute('role','status');
  button.addEventListener('click',()=>{
    if(!audio.src) audio.src=item.audio;
    audio.hidden=false;
    audio.play().catch(()=>{ note.textContent='Не удалось включить звук. Можно открыть запись отдельно.'; });
  });
  const external=make('a','Открыть аудио');
  external.href=item.audio; external.target='_blank'; external.rel='noopener noreferrer';
  audio.addEventListener('error',()=>{note.textContent='Аудио временно недоступно.';});
  wrap.append(button,external,audio,note);
  return wrap;
}
function quoteView(item, alwaysHear=false, trackAudio=true) {
  const box=make('div');
  const quote=make('blockquote',item.ru || item.text,'clue-text');
  box.append(quote);
  if(item.ru && item.ru !== item.text) {
    const actions=make('div','','clue-actions'), lang=make('button','Оригинал');
    let original=false;
    lang.type='button';
    lang.addEventListener('click',()=>{
      original=!original; quote.textContent=original?item.text:item.ru; lang.textContent=original?'Перевод':'Оригинал';
    });
    actions.append(lang); box.append(actions);
  }
  const audio=audioControl(item);
  audio.hidden=!alwaysHear; box.append(audio);
  const pending=make('p','','clue-pending'); pending.hidden=alwaysHear||!trackAudio; box.append(pending);
  return {box,update(guesses,solved) {
    audio.hidden=!(alwaysHear||solved||guesses>=EXTRA_HINT_AT);
    pending.hidden=!audio.hidden||!trackAudio;
    pending.textContent='До аудиоподсказки: '+Math.max(0,EXTRA_HINT_AT-guesses);
  }};
}
function abilityView(item, options=false, showName=false) {
  const box=make('div'), icon=mediaImage(abilityCdn+item.key+'.png','Иконка загаданной способности','clue-icon');
  const seal=make('div','','ability-seal');
  seal.append(icon);
  box.append(seal);
  const controlsByKey=new Map();
  function paint() {
    const settings=challengeSettings();
    icon.style.filter=settings.gray.on?'grayscale(1)':'';
    const angle=[90,-90,180][activeDay % 3];
    icon.style.transform=settings.rotate.on?'rotate('+angle+'deg)':'';
    for (const [key,{control,count}] of controlsByKey) {
      const field=settings[key];
      control.checked=field.on;
      control.disabled=field.remaining>0;
      count.hidden=!field.remaining;
      count.textContent=field.remaining?'(ещё '+field.remaining+')':'';
      if(field.remaining)control.setAttribute('aria-describedby',count.id);
      else control.removeAttribute('aria-describedby');
    }
  }
  if(options) {
    const controls=make('div','','clue-actions');
    [['gray','Серый фильтр'],['rotate','Поворот']].forEach(([key,text])=>{
      const control=make('input'); control.type='checkbox';
      const count=make('span','','clue-pending'); count.id='ability-unlock-'+key;
      control.setAttribute('aria-label',text);
      control.addEventListener('change',()=>{
        if(!challengeSettings()[key].remaining) {
          savedChallenge={...savedChallenge,[key]:control.checked};
          save();
        }
        paint();
      });
      const label=make('label'); label.append(control,text,count); controls.append(label);
      controlsByKey.set(key,{control,count});
    });
    box.append(controls); paint();
  }
  const note=make('p','','clue-pending'); box.append(note);
  return {box,update(guesses,solved) {
    if(options)paint();
    const reveal=showName||solved||guesses>=EXTRA_HINT_AT;
    note.textContent=reveal?'Способность: '+item.name
      :options?'До подсказки с названием: '+(EXTRA_HINT_AT-guesses):'';
    note.hidden=!note.textContent;
  }};
}
function screenView(item) {
  const frame=make('figure','','clue-frame clue-screen');
  const img=mediaImage(item.image,'Фрагмент загрузочного экрана');
  frame.append(img);
  return {box:frame,update(guesses,solved) {
    frame.classList.toggle('solved',solved);
    img.alt=solved?'Полный загрузочный экран':'Фрагмент загрузочного экрана';
    img.style.transformOrigin=(item.x??50)+'% '+(item.y??50)+'%';
    img.style.transform='scale('+screenScale(guesses,solved)+')';
  }};
}

function renderChallenge(solved) {
  const puzzle=puzzles[mode];
  challenge.hidden=mode==='classic';
  if(challenge.hidden) {
    challengeContent.replaceChildren(); renderedPuzzle=null; challengeView=null;
    return;
  }
  if(renderedPuzzle!==puzzle) {
    $('challenge-title').textContent={quote:'Чья это реплика?',ability:'Чья это способность?',screen:'Кто на загрузочном экране?'}[mode];
    challengeView={quote:()=>quoteView(puzzle),ability:()=>abilityView(puzzle,true),screen:()=>screenView(puzzle)}[mode]();
    challengeContent.replaceChildren(challengeView.box);
    renderedPuzzle=puzzle;
  }
  challengeView.update(guesses.length,solved);
}

function renderClassicHints(solved) {
  if(mode!=='classic') { hints.replaceChildren(); hintCache=''; return; }
  const revealed=Object.entries(CLASSIC_HINTS).map(([name,n])=>[name,n,solved||guesses.length>=n]);
  const cache=activeDay+':'+revealed.map(x=>+x[2]).join('')+':'+solved;
  if(cache!==hintCache) {
    const opened=new Set([...hints.querySelectorAll('details[open]')].map(el=>el.dataset.hint));
    hintCache=cache; hints.replaceChildren(make('h2','Подсказки'));
    const pending=make('ul');
    const names={quote:'Реплика',ability:'Иконка способности',screen:'Загрузочный экран'};
    for(const [name,n,ready] of revealed) {
      const item=classicHint(catalog,name,answer.id,activeDay);
      if(!item) continue;
      if(!ready) {pending.append(make('li',names[name]+' · после '+n+' ошибок','clue-pending'));continue;}
      const detail=make('details'); detail.dataset.hint=name; detail.open=opened.has(name);
      const content={quote:()=>quoteView(item,solved,false),ability:()=>abilityView(item,false,solved),screen:()=>screenView(item)}[name]();
      content.update(0,solved); detail.append(make('summary',names[name]),content.box); hints.append(detail);
    }
    if(pending.childElementCount)hints.append(pending);
    if(hints.childElementCount===1)hints.replaceChildren();
  }
}
let revealRun=0, revealAnimations=[];
function resetReveal() {
  revealRun++;
  revealAnimations.forEach(animation=>animation.cancel());
  revealAnimations=[];
  document.querySelectorAll('.guess-victory').forEach(el=>el.classList.remove('guess-victory'));
}
function celebrate(target) {
  if(window.BroodMotion?.enabled()) {
    target.classList.add('guess-victory');
    oracle?.celebrate(target);
  }
}
function finishMutedReveal() {
  if(!window.BroodMotion?.enabled())revealAnimations.forEach(animation=>{
    if(animation.playState==='running')animation.finish();
  });
}
window.addEventListener('bm:fx-change',finishMutedReveal);
window.addEventListener('storage',finishMutedReveal);
function revealAnswer(solved) {
  const run=revealRun, cells=[...(rows.firstElementChild?.querySelectorAll('td')||[])];
  if(window.BroodMotion?.enabled())oracle?.answer(solved,mode);
  if(window.BroodMotion?.enabled() && cells[0]?.animate) {
    revealAnimations=cells.map((cell,index)=>cell.animate([
      {opacity:.05,transform:'perspective(640px) rotateX(-91deg) translateZ(-12px)'},
      {opacity:1,transform:'perspective(640px) rotateX(6deg)',offset:.74},
      {opacity:1,transform:'perspective(640px) rotateX(0deg)'}
    ],{duration:380,delay:index*78,easing:'cubic-bezier(.2,.72,.26,1)',fill:'backwards'}));
  }
  Promise.all(revealAnimations.map(animation=>animation.finished.catch(()=>{}))).then(()=>{
    if(run!==revealRun || !solved)return;
    if(allModesWon()) {
      resultsOpen=true;
      history.pushState(history.state,'','#results');
      showMode(); render();
      $('results-title').focus();
      celebrate(resultsView);
    } else {
      celebrate(winner);
      winner.tabIndex=-1;
      winner.focus({preventScroll:true});
      winner.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  });
}
function render() {
  resetReveal();
  const solved=won();
  renderChallenge(solved); renderClassicHints(solved);
  const classic=mode==='classic';
  $('legend').hidden=!classic;
  $('guess-header').replaceChildren(...(classic?headers:['Герой','Результат']).map(text=>{
    const col=make('th',text); col.scope='col'; return col;
  }));
  board.classList.toggle('compact',!classic);
  rows.replaceChildren();
  for (const id of [...guesses].reverse()) {
    const hero=byId.get(id);
    const row=rows.insertRow();
    const label=document.createElement('th');
    label.scope='row'; label.append(portrait(hero),document.createElement('br'),hero.name);
    row.append(label);
    if(!classic) {cell(row,hero.id===answer.id?'Угадал':'Не тот герой',hero.id===answer.id?'hit':'miss');continue;}
    const values=[hero.gender,hero.species.join(', '),hero.positions.map(pos=>positionNames[pos]).join(', '),
      attributes[hero.attr],(hero.attackTypes??[hero.attack]).map(t=>attackNames[t]).join(', '),
      complexityNames[hero.complexity],String(hero.debutYear??hero.year)];
    classicCompare(hero,answer).forEach((result,i)=>cell(row,values[i],result,i===6?hero.release:null));
  }
  board.hidden=!guesses.length;
  requestAnimationFrame(updateBoardNavigation);
  winner.hidden=!solved; form.hidden=solved;
  renderStats(solved); renderDailyResult();
  if(solved) $('win-text').replaceChildren(portrait(answer),'Угадал: '+answer.name+'! Попыток: '+guesses.length+'.'+(mode==='ability'&&inChallenge()?' Челлендж.':''));
  setStatus(solved?'Возвращайся завтра за новым героем или выбери другой режим.':
    guesses.length?'Попыток: '+guesses.length+(classic?'. Смотри подсказки в таблице.':'.'):
      'Попыток сколько угодно. Два раза одного героя назвать нельзя.');
}

function closeOptions() {
  options.hidden=true; input.setAttribute('aria-expanded','false');
  input.removeAttribute('aria-activedescendant'); highlighted=-1; choices=[];
}
function highlight(index) {
  highlighted=(index+choices.length)%choices.length;
  [...options.children].forEach((entry,i)=>entry.setAttribute('aria-selected',String(i===highlighted)));
  const active=options.children[highlighted];
  input.setAttribute('aria-activedescendant',active.id);
  active.scrollIntoView({block:'nearest'});
}
function showOptions() {
  if(!roster||!normalize(input.value)) {closeOptions();return;}
  choices=roster.filter(hero=>!guesses.includes(hero.id)).map(hero=>[hero,matchRank(input.value,[hero.name,...(aliases[hero.id]||[])])])
    .filter(([,rank])=>Number.isFinite(rank)).sort((a,b)=>a[1]-b[1]||a[0].name.localeCompare(b[0].name)).slice(0,8).map(([hero])=>hero);
  if(!choices.length){closeOptions();return;}
  options.replaceChildren();
  highlighted=-1; input.removeAttribute('aria-activedescendant');
  choices.forEach(hero=>{
    const option=document.createElement('li');
    option.id='hero-option-'+hero.id; option.setAttribute('role','option'); option.setAttribute('aria-selected','false');
    option.append(portrait(hero),hero.name);
    option.addEventListener('mousedown',event=>event.preventDefault());
    option.addEventListener('click',()=>guess(hero));
    options.append(option);
  });
  options.hidden=false; input.setAttribute('aria-expanded','true');
}
function refreshDay(now=Date.now(), force=false) {
  const day=dayAt(now), newDay=activeDay!==day;
  if(!roster || (!force && !newDay))return false;
  modeClock.stop();
  if(newDay) {
    activeDay=day; puzzles=dailyPuzzles(roster,catalog,day);
    resultsView.classList.remove('bm-seal-in');
  }
  const hash=location.hash, wantsResults=hash==='#results';
  const wasResults=resultsOpen;
  if(!wantsResults || newDay)mode=readMode(hash);
  answer=byId.get(puzzles[mode].id); restoreMode();
  resultsOpen=allModesWon() && (wantsResults || !hash);
  if(wantsResults && !resultsOpen)history.replaceState(history.state,'','#'+mode);
  else if(resultsOpen && !hash)history.replaceState(history.state,'','#results');
  $('puzzle-date').textContent=stamp.format(day*DAY);
  input.value=''; closeOptions(); showMode(); render(); startClock();
  if(resultsOpen && !wasResults && !document.hidden) {
    const title=$('results-title');
    title.focus({preventScroll:true});
    title.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  return true;
}
window.addEventListener('hashchange',()=>{
  const tabs=[...MODES,'results'];
  const previous=tabs.indexOf(resultsOpen?'results':mode);
  if(!refreshDay(Date.now(),true))return;
  const current=tabs.indexOf(resultsOpen?'results':mode);
  if(previous!==current && window.BroodMotion?.enabled()){
    const from=modeLinks[previous]?.getBoundingClientRect();
    const tab=modeLinks[current], to=tab.getBoundingClientRect();
    const dx=from?.width ? from.left-to.left : 0;
    const dy=from?.width ? from.bottom-to.bottom : 0;
    tab.style.setProperty('--tab-x',dx+'px');
    tab.style.setProperty('--tab-y',dy+'px');
    tab.style.setProperty('--tab-width',from?.width && to.width ? from.width/to.width : 1);
    const direction=Math.sign(current-previous);
    oracle?.turn(direction);
    window.BroodMotion.enter($('mode-intro'),{x:direction*9,y:0,opacity:.4,duration:210});
    window.BroodMotion.enter(resultsOpen?resultsView:playView,{
      x:dy ? 0 : direction*18,y:dy ? direction*12 : 0,opacity:.56,duration:260
    });
  }
});
function guess(hero) {
  if(!roster || refreshDay()) return;
  if(won()) return;
  if(!hero) {setStatus('Выбери героя из списка или введи его полное имя.');return;}
  if(guesses.includes(hero.id)){setStatus('Этот герой уже был. Попробуй другого.');return;}
  guesses.push(hero.id);
  if(won())finishedElapsed=modeClock.stop();
  save(); closeOptions(); input.value='';
  render();
  board.scrollLeft=0;
  revealAnswer(won());
  if(!won()) input.focus();
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!roster) return;
  const exact=roster.filter(hero=>matchRank(input.value,[hero.name,...(aliases[hero.id]||[])])===0);
  guess(highlighted>=0?choices[highlighted]:exact.length===1?exact[0]:choices.length===1?choices[0]:null);
});
input.addEventListener('input',showOptions);
input.addEventListener('focus',showOptions);
input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input)closeOptions()},120));
input.addEventListener('keydown',event=>{
  if(event.key==='Escape'){closeOptions();return;}
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp') return;
  if(!choices.length)showOptions();
  if(!choices.length)return;
  event.preventDefault();
  highlight(event.key==='ArrowDown'?highlighted+1:highlighted<0?choices.length-1:highlighted-1);
});
function tick() {
  const now=Date.now(); refreshDay(now); modeClock.checkpoint();
  let min=Math.ceil((nextDayAt(now)-now)/60_000);
  const hours=Math.floor(min/60); min%=60;
  $('next-puzzle').textContent='До нового: '+(hours?hours+' ч ':'')+min+' мин · UTC+5';
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)modeClock.stop();
  else { tick(); startClock(); }
});
window.addEventListener('pagehide',()=>modeClock.stop());
window.addEventListener('pageshow',event=>{if(event.persisted){refreshDay(Date.now(),true);tick();}});
window.addEventListener('storage',event=>{
  if(!roster)return;
  if(event.key===statsKey(mode)){renderStats(won());return;}
  if(event.key!==null && !MODES.some(name=>event.key===keyFor(name)))return;
  if(event.key===null)modeClock.forget();
  if(refreshDay())return;
  if(event.key===null || event.key===keyFor(mode)){
    restoreMode(); closeOptions();
    if(won())modeClock.stop();
    else startClock();
    render();
  } else renderDailyResult();
});
async function init() {
  try {
    const json=async path=>{
      const response=await fetch(path);
      if(!response.ok)throw Error('Puzzle data unavailable');
      return response.json();
    };
    const [data,traits,raw]=await Promise.all([json('./heroes.json?v=3'),json('./traits.json?v=2'),json('./puzzles.json?v=3')]);
    if(!Array.isArray(data)||data.length<100)throw Error('Invalid roster');
    roster=data.map(hero=>({...hero,...traits[hero.id]}));
    byId=new Map(roster.map(hero=>[hero.id,hero]));
    catalog=Object.fromEntries(MODES.slice(1).map(name=>[name,raw[name].filter(item=>byId.has(item.id))]));
    if(MODES.slice(1).some(name=>catalog[name].length<4)||roster.some(h=>!h.gender||!h.species?.length||!h.positions?.length))throw Error('Incomplete puzzles');
    input.disabled=false; submit.disabled=false; tick(); setInterval(tick,1000);
  } catch {
    setStatus('Не удалось загрузить загадки. Обнови страницу и попробуй снова.');
  }
}
showMode();
init();

