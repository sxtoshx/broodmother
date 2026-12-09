import { DAY, dayAt, nextDayAt, dailyHero, matchRank, normalize, compare, restore } from './core.mjs?v=2';

const $ = id => document.getElementById(id);
const form = $('guess-form');
const input = $('hero-query');
const options = $('hero-options');
const submit = $('guess-button');
const status = $('game-status');
const rows = $('guess-rows');
const board = $('board');
const winner = $('winner');

const attributes = ['Сила','Ловкость','Интеллект','Универсал'];
const roles = ['Керри','Поддержка','Быстрый урон','Контроль','Лес','Стойкость','Побег','Пуш','Инициация'];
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
  136:['марси'],137:['праймал бист','пб'],138:['муэрта'],145:['кез'],155:['ларго']
};
const releaseLabel = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'UTC'});
const labels = { hit:['✓','Совпало'], near:['≈','Частично совпало'], miss:['×','Не совпало'],
  up:['↑','У загаданного героя больше'], down:['↓','У загаданного героя меньше'] };
const stamp = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
const key = 'bm-hero-guess-v1';
let roster, byId, activeDay, answer, guesses=[], choices=[], highlighted=-1;
const won = () => guesses.at(-1) === answer.id;

function setStatus(text) { status.textContent = text; }
function save() {
  try { localStorage.setItem(key,JSON.stringify({day:activeDay,ids:guesses})); } catch {}
}
function load() {
  try {
    const data=JSON.parse(localStorage.getItem(key));
    if (data?.day === activeDay) return restore(data.ids,roster,answer.id);
  } catch {}
  return [];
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
    const time=document.createElement('time');
    time.dateTime=release; time.textContent=value;
    time.title=releaseLabel.format(new Date(release)); td.append(time);
  } else td.append(value);
  const mark=document.createElement('small');
  mark.setAttribute('aria-label',release&&result==='up'?'Загаданный герой вышел позже':release&&result==='down'?'Загаданный герой вышел раньше':labels[result][1]);
  mark.textContent=labels[result][0];
  td.append(mark);
}
function render() {
  rows.replaceChildren();
  for (const id of [...guesses].reverse()) {
    const hero=byId.get(id);
    const row=rows.insertRow();
    const label=document.createElement('th');
    label.scope='row'; label.append(portrait(hero),document.createElement('br'),hero.name);
    row.append(label);
    const values=[attributes[hero.attr],hero.attack===1?'Ближний':'Дальний',
      hero.roles.map(role=>roles[role]).join(', ') || 'Нет',String(hero.complexity),String(hero.year)];
    compare(hero,answer).forEach((result,i)=>cell(row,values[i],result,i===4?hero.release:null));
  }
  board.hidden=!guesses.length;
  winner.hidden=!won(); form.hidden=won();
  if(won()) winner.textContent='Угадал: '+answer.name+'! Попыток: '+guesses.length+'.';
  setStatus(won()?'Возвращайся завтра за новым героем.':guesses.length?'Попыток: '+guesses.length+'. Смотри подсказки в таблице.':'Попыток сколько угодно. Два раза одного героя назвать нельзя.');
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
function refreshDay(now=Date.now()) {
  const day=dayAt(now);
  if(roster && activeDay!==day) {
    activeDay=day; answer=dailyHero(roster,day); guesses=load();
    $('puzzle-date').textContent=stamp.format(day*DAY);
    input.value=''; closeOptions(); render();
    return true;
  }
  return false;
}
function guess(hero) {
  if(!roster || refreshDay()) return;
  if(won()) return;
  if(!hero) {setStatus('Выбери героя из списка или введи его полное имя.');return;}
  if(guesses.includes(hero.id)){setStatus('Этот герой уже был. Попробуй другого.');return;}
  guesses.push(hero.id); save(); closeOptions(); input.value=''; render();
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
  const now=Date.now(); refreshDay(now);
  let min=Math.ceil((nextDayAt(now)-now)/60_000);
  const hours=Math.floor(min/60); min%=60;
  $('next-puzzle').textContent='До нового: '+(hours?hours+' ч ':'')+min+' мин · UTC+5';
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
window.addEventListener('storage',event=>{
  if(event.key!==key||!roster)return;
  if(!refreshDay()){guesses=load(); closeOptions(); render();}
});
async function init() {
  try {
    const response=await fetch('./heroes.json?v=2');
    if(!response.ok)throw Error('Roster unavailable');
    const data=await response.json();
    if(!Array.isArray(data)||data.length<100)throw Error('Invalid roster');
    roster=data; byId=new Map(roster.map(hero=>[hero.id,hero]));
    input.disabled=false; submit.disabled=false; tick(); setInterval(tick,1000);
  } catch {
    setStatus('Не удалось загрузить список героев. Обнови страницу и попробуй снова.');
  }
}
init();

