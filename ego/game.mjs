import {abilityHud} from './AbilityVisuals.js?v=2026121604';
import {mountDraft,heroes} from './Draft.mjs?v=2026121604';
import {setupMouseLook} from './MouseLook.js?v=2';
import {mountArenaConsole} from './ArenaConsole.js?v=1';
import {ArenaRadio} from './ArenaRadio.js?v=2026121307';
import {castAbility,createMatch,disposeMatch,step,beginShot,endShot,cancelShot,pass,tackle,activate,drain,dist,clamp,FIELD,canKick,isVolley,feint} from './core.mjs?v=2026121604';
import {createView} from './SceneSetup.js?v=2026121604';
import {initializeBallPhysics,PHYSICS_STEP} from './BallPhysics.js?v=2026121604';
import * as RAPIER from './vendor/rapier.mjs';
const $=id=>document.getElementById(id);
const ui=Object.fromEntries(['arena','pitch','pause','quality','mute','mapframe','radar','cross','flash','chant','matchhud','stamText','ultText','stamina','ult','shotMeter','power','bend','hint','skillState','radioPanel','radioStatus','radioTitle','radioPrev','radioToggle','radioNext','radioVolume','touch','stick','overlay','serial','title','intro','start','practice','manual','foot','home','away','clock'].map(id=>[id,$(id)]));
const keys=new Set(), touchInput={x:0,z:0,sprint:false};
const drawAbilities=abilityHud($('abilities'),useSkill);
const radar=ui.radar.getContext('2d');
const label=(el,value)=>{const s=String(value);if(el.textContent!==s)el.textContent=s;};
const touchMode=matchMedia('(pointer:coarse)').matches;
document.body.classList.toggle('touch',touchMode);
let game,view,mode='menu',yaw=0,pitch=0,ballCam=false,last=performance.now(),acc=0,headlineUntil=0,lastTouch=null, nextRadar=0;
let muted=false,audio=null,chantAudio=null,chantUntil=0,chantAt=0,nextChant=0;
let chargeAim=null,chargeSpin={x:0,y:0},lastMove={x:0,z:-1},pad=null,padFormer=[],padShot=false;
const draft=mountDraft((canvas,hero)=>view?.preview(canvas,hero),selection=>start(false,selection));
const ops=mountArenaConsole({
  ready:()=>Boolean(view&&game),
  launch:practice=>start(practice),
  setKit:color=>{if(view)ui.pitch.dataset.kitMeshes=String(view.setKit(color));}
});
const CHANT_URL=new URL('./crowd.mp3?v=2026121306',import.meta.url).href; // embedded in the offline edition
try{muted=localStorage.getItem('ego-arena-muted')==='1';}catch{}
const radio=new ArenaRadio({changed(state){
  ui.radioPanel.dataset.playing=String(state.playing);
  ui.radioPanel.dataset.enabled=String(state.on);
  label(ui.radioStatus,state.status);
  label(ui.radioTitle,state.title||'Плейлист Broodmother');
  ui.radioTitle.title=state.title;
  ui.radioToggle.setAttribute('aria-pressed',String(state.on));
  ui.radioToggle.setAttribute('aria-label',state.on?'Выключить радио':'Включить радио');
  ui.radioVolume.value=String(Math.round(state.volume*100));
}});
ui.radioToggle.onclick=()=>radio.toggle();
ui.radioPrev.onclick=()=>radio.next(-1);
ui.radioNext.onclick=()=>radio.next(1);
ui.radioVolume.oninput=()=>radio.setVolume(ui.radioVolume.valueAsNumber/100);
window.addEventListener('online',()=>{if(mode==='playing')radio.setLive(true);});
function audioReady(){
  if(muted)return;
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(AudioContextClass){audio??=new AudioContextClass();audio.resume().catch(()=>{});}
  if(!chantAudio){
    chantAudio=new Audio(CHANT_URL);chantAudio.preload='auto';chantAudio.volume=.76;
    for(const ev of ['pause','ended','error'])chantAudio.addEventListener(ev,()=>radio.setDucked(false));
  }
}
function chant(){
  if(mode!=='playing')return;
  const now=performance.now();
  if(now-chantAt<2200&&chantUntil>now)return;
  chantAt=now;chantUntil=now+3500;nextChant=now+23000;
  ui.chant.hidden=false;
  ui.chant.textContent='ДОБРЯНКА!!! ВПЕРЁД!!!';
  if(!muted&&chantAudio){
    try{chantAudio.currentTime=0;chantAudio.play().then(()=>{if(mode==='playing'&&!muted)radio.setDucked(true);}).catch(()=>{});}catch{}
  }
}
function stopChant(){if(chantAudio)chantAudio.pause();radio.setDucked(false);chantUntil=0;ui.chant.hidden=true;}
function soundLabel(){
  ui.mute.textContent=muted?'ЗВУК: ВЫКЛ':'ЗВУК: ВКЛ';
  ui.mute.setAttribute('aria-label',muted?'Включить звук':'Выключить звук');
  ui.mute.setAttribute('aria-pressed',String(!muted));
}
function freshMatch(practice=false,selection){if(game)disposeMatch(game);game=createMatch(practice,selection);}
ui.start.disabled=ui.practice.disabled=true;
ui.intro.textContent='Загружаем модели арены и физику мяча…';
try{
  const [,v]=await Promise.all([initializeBallPhysics(RAPIER,FIELD),createView(ui.pitch)]);
  view=v;freshMatch();ops?.applyKit();
  ui.start.disabled=ui.practice.disabled=false;
}catch(error){
  console.error(error);
  ui.intro.textContent='Не удалось загрузить 3D или физику. Открой автономную HTML-сборку в браузере с WebGL2 и WebAssembly.';
}
function qualityLabel(){
  const enabled=!!view?.cinematic;
  ui.quality.textContent=enabled?'FX: MAX':'FX: ECO';
  ui.quality.setAttribute('aria-pressed',String(enabled));
  ui.quality.setAttribute('aria-label',enabled?'Снизить качество графики':'Повысить качество графики');
  ui.quality.disabled=!view?.supportsCinematic;
  if(ui.quality.disabled)ui.quality.title='Расширенные эффекты недоступны на этом устройстве';
}
if(view){
  try{const saved=localStorage.getItem('ego-arena-quality');if(saved!==null)view.setCinematic(saved==='max');}catch{}
  ui.quality.onclick=()=>{
    view.setCinematic(!view.cinematic);qualityLabel();
    try{localStorage.setItem('ego-arena-quality',view.cinematic?'max':'eco');}catch{}
  };
}
qualityLabel();
ops?.onReady(!view);
document.addEventListener('ego:lobby-visible',()=>ops?.unblock(),{once:true});
if(!ui.arena.inert)ops?.unblock();
function beep(type){
  if(muted||!audio||audio.state!=='running')return;
  const patterns={volley:[[120,.095],[330,.16]],effortShot:[[100,.11],[220,.17]],deflect:[[185,.065]],roulette:[[225,.09],[455,.11]],fake:[[260,.07],[143,.075]],rainbow:[[280,.07],[440,.08],[680,.19]],knockdown:[[106,.17]],slide:[[87,.12]],botPass:[[285,.055]],shot:[[150,.11]],curl:[[170,.12],[275,.1]],save:[[127,.08]],spiderSave:[[120,.13],[85,.1]],woodwork:[[805,.12],[320,.09]],ground:[[82,.034]],pass:[[335,.075]],control:[[430,.045]],board:[[100,.045]],steal:[[188,.06],[310,.085]],ultimateReady:[[660,.08],[880,.09],[1320,.24]],ultimate:[[240,.12],[390,.14],[640,.2]],goal:[[300,.11],[450,.12],[640,.18]],special:[[115,.14],[460,.2]],end:[[480,.1],[320,.18]]};
  const notes=patterns[type];if(!notes)return;let t=audio.currentTime;
  for(const [hz,d] of notes){
    const o=audio.createOscillator(),gain=audio.createGain();o.type=type==='special'?'sawtooth':'triangle';o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(Math.max(45,hz*.57),t+d);
    gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(.13,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gain);gain.connect(audio.destination);o.start(t);o.stop(t+d);t+=d*.68;
  }
}
function say(s,tm=1.1){ui.flash.textContent=s;headlineUntil=performance.now()+tm*1000;}
function aim(){return {x:Math.sin(yaw),z:-Math.cos(yaw)};}
function currentCurve(){return chargeSpin.x;}
function shotAim(){return {...(chargeAim??{...aim(),lift:clamp(pitch/.34,-1,1)}),curve:chargeSpin.x,vertical:chargeSpin.y};}
function chargeShot(){
  mouse.flush();
  if(!game.charging&&!game.players[0].aerial){
    chargeAim={...aim(),lift:clamp(pitch/.34,-1,1)};chargeSpin={x:0,y:0};
    beginShot(game,playerInput().stance,shotAim());
  }
}
function releaseShot(){mouse.flush();endShot(game,shotAim());chargeAim=null;}
function playerInput(){
  const has=k=>keys.has(k)?1:0,a=aim();
  const axis=i=>{const x=pad?.axes?.[i]??0;return Math.abs(x)>.16?Math.sign(x)*(Math.abs(x)-.16)/.84:0;};
  const l=has('KeyD')-has('KeyA')+touchInput.x+axis(0),f=has('KeyW')-has('KeyS')-touchInput.z-axis(1);
  return {spinOffset:chargeSpin,facing:a,x:a.x*f-a.z*l,z:a.z*f+a.x*l,sprint:!!(has('ShiftLeft')||has('ShiftRight')||touchInput.sprint||pad?.buttons?.[5]?.pressed),stance:!!(has('KeyG')||touchInput.stance||pad?.buttons?.[4]?.pressed)};
}
function movementPass(lob=false){
  mouse.flush();
  const v=playerInput(),n=Math.hypot(v.x,v.z);
  const camera={...aim(),lift:clamp(pitch/.34,-1,1)};
  const high=lob||v.stance;
  pass(game,n>.14?{x:v.x/n,z:v.z/n}:high||game.ball.y>=.4?camera:lastMove,camera,high);
}
let checkPads=true;
window.addEventListener('gamepadconnected',()=>{checkPads=true;});
function padFrame(dt){
  if(!checkPads)return;
  try{pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected&&p.mapping==='standard')??null;}catch{pad=null;}
  if(!pad){checkPads=false;if(padShot){cancelShot(game);padShot=false;}padFormer=[];return;}
  const pressed=i=>!!pad.buttons[i]?.pressed,edge=i=>pressed(i)&&!padFormer[i];
  if(draft.pad(edge)){padFormer=Array.from(pad.buttons,b=>b.pressed);return;}
  const trigger=(pad.buttons[7]?.value??0)>.16;
  if(mode==='playing'){
    if(edge(9)){pause();}else{
      if(trigger&&!padShot)chargeShot();
      if(!trigger&&padShot)releaseShot();
      const axis=i=>{const v=pad.axes[i]??0;return Math.abs(v)>.16?Math.sign(v)*(Math.abs(v)-.16)/.84:0;};
      moveCam(axis(2)*590*dt,axis(3)*490*dt);
      if(edge(0))movementPass();if(edge(2))tackle(game,aim(),playerInput().sprint);
      if(edge(1))attemptSkill('roulette');if(edge(3))attemptSkill('rainbow');if(edge(13))attemptSkill('fake');if(edge(11))ballCam=!ballCam;
      if(edge(12))activate(game,aim());
    }
  }else if(mode==='paused'&&(edge(9)||edge(0)))resume();
  else if(mode==='menu'){if(edge(0))start(false);else if(edge(3))start(true);}
  else if(mode==='ended'&&edge(0))start(false);
  padShot=mode==='playing'&&trigger;padFormer=Array.from(pad.buttons,b=>b.pressed);
}
function attemptSkill(type){
  if(feint(game,type,aim(),playerInput()))return;
  const p=game.players[0];
  if(p.down>0)return;
  say(game.ball.owner!==p?'СНАЧАЛА ВОЗЬМИ МЯЧ':p.skillCD>0?'ФИНТ ВОССТАНАВЛИВАЕТСЯ':'НУЖНА ВЫНОСЛИВОСТЬ',.8);
}
const mouse=setupMouseLook(document,ui.pitch,{
  playing:()=>mode==='playing',move:moveCam,pause,notify:say,
  charging:()=>game.charging,cancel:()=>cancelShot(game)
});
function setMode(m){
  mode=m;ui.arena.dataset.mode=m;ui.overlay.hidden=m==='playing';ui.pause.hidden=m!=='playing';
  ui.radioPanel.hidden=m!=='playing'&&m!=='paused';radio.setLive(m==='playing');
  ui.matchhud.hidden=m!=='playing';ui.cross.hidden=m!=='playing';ui.mapframe.hidden=m!=='playing';ui.touch.hidden=m!=='playing'||!touchMode;
  if(m!=='playing'){clearInputs();cancelShot(game);mouse.reset();stopChant();ui.flash.textContent='';}
}
function menu(){
  ops?.applyKit();
  setMode('menu');ui.serial.innerHTML='<span></span> ДОБРЯНКА ROLEPLAY <i>// 01</i>';
  ui.title.className='';ui.title.innerHTML='EGO<span>ARENA</span>';
  ui.intro.textContent='Аркадный футбол 3×3. Обойди защиту финтом, подкрути мяч и проверь, возьмёт ли его Брудмама.';
  ui.start.innerHTML='ИГРАТЬ 3×3 <span>01</span>';ui.practice.innerHTML='ТРЕНИРОВКА <span>02</span>';ui.manual.hidden=false;ui.foot.hidden=false;
}
function start(practice,selection){
  if(!view)return;
  if(!practice&&!selection){draft.open();return;}
  freshMatch(practice,selection);
  const hero=heroes.find(h=>h.id===game.heroId);
  ui.arena.dataset.heroId=game.heroId??'';
  ui.arena.dataset.positionId=game.positionId??'';
  if(hero)view.setKit(parseInt(hero.color.slice(1),16));
  else ops?.applyKit();
  $('draft-keys').textContent=hero?hero.name.toUpperCase()+' · Q/E приёмы · R ULT · T камера':'R ULT · Y радуга · V обманный замах';
  yaw=0;pitch=0;ballCam=false;acc=0;lastMove={x:0,z:-1};setMode('playing');view.snap();ui.start.blur();ui.practice.blur();hud();
  say(practice?'ТРЕНИРОВКА':'МЯЧ В ИГРЕ',.9);
  audioReady();chant();
  if(!touchMode)mouse.request();
}
function pause(){
  if(mode!=='playing')return;
  setMode('paused');ui.serial.innerHTML='<span></span> EGO ARENA <i>// ПАУЗА</i>';
  ui.title.className='compact';ui.title.textContent='ПАУЗА';
  ui.intro.textContent=game.practice?'Свободная тренировка не ограничена по времени.':'Матч остановлен, счёт и время сохранены.';
  ui.start.textContent='ПРОДОЛЖИТЬ';ui.practice.textContent='В МЕНЮ';ui.manual.hidden=false;ui.foot.hidden=true;
}
function end(){
  setMode('ended');const [h,a]=game.score;
  ui.serial.innerHTML='<span></span> EGO ARENA <i>// ФИНАЛЬНЫЙ СВИСТОК</i>';
  ui.title.className='compact';ui.title.textContent=h>a?'ПОБЕДА':h<a?'ПОРАЖЕНИЕ':'НИЧЬЯ';
  ui.intro.textContent=`Счёт ${h}:${a}. Твои голы: ${game.goals} · Удары: ${game.shots} · Пасы: ${game.passes} · Финты: ${game.skills}.`;
  ui.start.textContent='РЕВАНШ 3×3';ui.practice.textContent='В МЕНЮ';ui.manual.hidden=true;ui.foot.hidden=true;
  ui.start.focus({preventScroll:true});
}
function resume(){
  setMode('playing');ui.start.blur();acc=0;nextChant=performance.now()+9000;audioReady();if(!touchMode)mouse.request();
}
function clearInputs(){keys.clear();touchInput.x=touchInput.z=0;touchInput.sprint=touchInput.stance=false;lastTouch=null;ui.stick.firstElementChild.style.transform='';}
ui.start.onclick=()=>mode==='paused'?resume():start(false);
ui.practice.onclick=()=>{if(mode==='menu'){start(true);}else if(view){freshMatch();menu();hud();soundLabel();}};
ui.pause.onclick=pause;
ui.mute.onclick=()=>{
  muted=!muted;
  try{localStorage.setItem('ego-arena-muted',muted?'1':'0');}catch{}
  if(muted){chantAudio?.pause();}
  else {audioReady();beep('control');if(mode==='playing'){chantUntil=0;chant();}}
  soundLabel();
};
function moveCam(dx,dy){
  dx=clamp(Number.isFinite(dx)?dx:0,-320,320);dy=clamp(Number.isFinite(dy)?dy:0,-320,320);
  if(game.charging){
    chargeSpin={x:clamp(chargeSpin.x+dx*.0092,-1,1),y:clamp(chargeSpin.y-dy*.0092,-1,1)};
    return;
  }
  yaw+=dx*.0036;pitch=clamp(pitch-dy*.0037,-.31,.41);
}
document.addEventListener('keydown',e=>{
  if((mode==='playing'||mode==='paused')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){
    if(e.code==='KeyM'||e.code==='Digit2'){e.preventDefault();radio.toggle();return;}
    if(e.code==='Digit1'||e.code==='Digit3'){e.preventDefault();radio.next(e.code==='Digit1'?-1:1);return;}
  }
  if(e.target instanceof HTMLElement&&e.target.closest('#radioPanel')&&e.code!=='Escape'&&e.code!=='KeyP')return;
  if(mode!=='playing'){
    if(mode==='paused'&&e.code==='Escape'){e.preventDefault();resume();}
    return;
  }
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(!['KeyY','KeyT','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyB','KeyZ','KeyX','KeyF','KeyG','KeyC','KeyR','KeyV','Space','KeyQ','KeyE','KeyP','Escape'].includes(e.code))return;
  if(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return;
  e.preventDefault();keys.add(e.code);if(e.repeat)return;
  if(game.heroId&&['KeyQ','KeyE','KeyR','KeyT'].includes(e.code)){
    if(e.code==='KeyT'){ballCam=!ballCam;return;}
    if(e.code==='KeyR'){if(!activate(game,aim()))say('НУЖНО 100% ULT',.8);return;}
    useSkill(e.code==='KeyQ'?0:1);
    return;
  }
  switch(e.code){
    case 'Escape':case 'KeyP':pause();break;
    case 'KeyZ':chargeShot();break;
    case 'KeyB':movementPass(true);break;
    case 'KeyX':movementPass();break;
    case 'Space':case 'KeyF':tackle(game,aim(),playerInput().sprint);break;
    case 'KeyC':attemptSkill('roulette');break;
    case 'KeyY':attemptSkill('rainbow');break;
    case 'KeyV':attemptSkill('fake');break;
    case 'KeyR':activate(game,aim());break;
    case 'KeyQ':ballCam=!ballCam;break;
  }
});
document.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyZ'&&mode==='playing'){e.preventDefault();releaseShot();}});
ui.pitch.addEventListener('contextmenu',e=>e.preventDefault());
ui.pitch.addEventListener('pointerdown',e=>{
  if(mode!=='playing')return;
  if(e.pointerType==='touch'){lastTouch={id:e.pointerId,x:e.clientX,y:e.clientY};ui.pitch.setPointerCapture(e.pointerId);return;}
  if(e.button===0){e.preventDefault();mouse.begin();chargeShot();}
  if(e.button===2){e.preventDefault();mouse.flush();movementPass();}
});
document.addEventListener('pointerup',e=>{if(lastTouch?.id===e.pointerId)lastTouch=null;if(mode==='playing'&&e.pointerType!=='touch'&&e.button===0){mouse.release();releaseShot();}});
document.addEventListener('pointercancel',e=>{if(lastTouch?.id===e.pointerId)lastTouch=null;if(e.pointerType!=='touch'){mouse.release();cancelShot(game);}});
ui.pitch.addEventListener('pointermove',e=>{
  if(lastTouch?.id===e.pointerId){moveCam((e.clientX-lastTouch.x)*1.5,(e.clientY-lastTouch.y)*1.5);lastTouch.x=e.clientX;lastTouch.y=e.clientY;}
});
let stickId=null;
function dragStick(e){
  const r=ui.stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2,d=Math.hypot(x,z),max=r.width*.32;
  touchInput.x=x/Math.max(max,d);touchInput.z=z/Math.max(max,d);ui.stick.firstElementChild.style.transform=`translate(${touchInput.x*max}px,${touchInput.z*max}px)`;
}
ui.stick.addEventListener('pointerdown',e=>{if(stickId!==null)return;stickId=e.pointerId;ui.stick.setPointerCapture(stickId);dragStick(e);});
ui.stick.addEventListener('pointermove',e=>{if(stickId===e.pointerId)dragStick(e);});
for(const event of ['pointerup','pointercancel','lostpointercapture'])ui.stick.addEventListener(event,e=>{if(stickId===e.pointerId){stickId=null;touchInput.x=touchInput.z=0;ui.stick.firstElementChild.style.transform='';}});
for(const button of ui.touch.querySelectorAll('button')){
  const act=button.dataset.act;
  button.addEventListener('pointerdown',e=>{
    if(mode!=='playing')return;
    e.preventDefault();button.setPointerCapture(e.pointerId);
    if(act==='shoot')chargeShot();if(act==='sprint')touchInput.sprint=true;if(act==='pass')movementPass();if(act==='stance')touchInput.stance=true;if(act==='tackle')tackle(game,aim());if(act==='slide')tackle(game,aim(),true);if(act==='ultimate')activate(game,aim());
    if(act==='roulette'||act==='rainbow'||act==='fake')attemptSkill(act);
  });
  button.addEventListener('pointerup',()=>{if(act==='shoot')releaseShot();if(act==='sprint')touchInput.sprint=false;if(act==='stance')touchInput.stance=false;});
  for(const ev of ['pointercancel','lostpointercapture'])button.addEventListener(ev,()=>{if(act==='shoot'&&ev==='pointercancel')cancelShot(game);if(act==='sprint')touchInput.sprint=false;if(act==='stance')touchInput.stance=false;});
}
window.addEventListener('blur',()=>{if(mode==='playing')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pause();});

function useSkill(index){
  if(mode!=='playing')return;
  castAbility(game,index,aim(),playerInput(),view.groundTarget());
}
function hud(){
  drawAbilities(game);
  ui.arena.classList.toggle('exhausted',game.isExhausted);
  ops?.sample(game.players[0].x,game.players[0].z);
  label(ui.home,game.score[0]);label(ui.away,game.score[1]);
  const secs=Math.ceil(game.time);label(ui.clock,game.practice?'ТРЕН':`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`);
  ui.stamina.style.transform=`scaleX(${game.stamina/100})`;label(ui.stamText,`${Math.round(game.stamina)}%`);
  const readyUlt=game.ultimate===100;
  ui.ult.style.transform='scaleX('+game.ultimate/100+')';
  ui.ult.closest('.meter').classList.toggle('charged',readyUlt);
  label(ui.ultText,readyUlt?'ULTIMATE READY [R]':game.ultimate+'%');
  ui.shotMeter.hidden=!game.charging;ui.power.style.transform=`scaleX(${game.charge})`;
  const bend=game.charging?currentCurve():0;
  label(ui.bend,Math.abs(bend)<.12?'ПРЯМО':bend>0?'ПОДКРУТКА ВПРАВО':'ПОДКРУТКА ВЛЕВО');
  ui.cross.classList.toggle('curving',game.charging&&Math.hypot(bend,chargeSpin.y)>=.12);
  ui.cross.classList.toggle('charging',game.charging);
  ui.cross.classList.toggle('effort',game.charging&&game.chargeEffort);
  ui.cross.classList.toggle('finesse',game.charging&&game.chargeStance);
  ui.cross.style.setProperty('--shot-rim',`${1+game.charge*3.4}px`);
  ui.cross.style.setProperty('--curve-x',`${game.charging?chargeSpin.x*11:0}px`);
  ui.cross.style.setProperty('--curve-y',`${game.charging?-chargeSpin.y*11:0}px`);
  if(game.charging&&Math.abs(chargeSpin.y)>=.19&&Math.abs(bend)<.12)label(ui.bend,chargeSpin.y>0?'НАВЕС':'НЫРЯЮЩИЙ');
  if(game.charging&&game.chargeEffort&&Math.hypot(bend,chargeSpin.y)<.13)label(ui.bend,'ДОП. УСИЛИЕ');
  const b=game.ball,p=game.players[0],ready=canKick(game);
  ui.cross.classList.toggle('ready',ready);
  ui.skillState.classList.toggle('ready',b.owner===p&&p.skillCD<=0);
  label(ui.skillState,p.skillCD>0?`ФИНТ · ${p.skillCD.toFixed(1)} C`:b.owner===p?'ФИНТ ГОТОВ':'ВОЗЬМИ МЯЧ ДЛЯ ФИНТА');
  label(ui.hint,game.airInput?'ЖДУ МЯЧ':game.canVolley?'С ЛЁТА · УДАР / ПАС':p.down>0?'ПОДНИМАЕШЬСЯ':game.charging?'ОТПУСТИ ДЛЯ УДАРА':b.owner===p?'МЯЧ У ТЕБЯ':isVolley(game)?'МОЖНО БИТЬ С ЛЁТА':ready?'МЯЧ РЯДОМ':b.owner?.team===1?(touchMode?'ОТБЕРИ МЯЧ':'F · ОТБЕРИ МЯЧ'):b.owner?.team===0?'ОТКРОЙСЯ ПОД ПАС':'ДОГОНИ МЯЧ');
}
function paintRadar(){
  const c=radar;c.clearRect(0,0,154,106);c.fillStyle='#192344';c.fillRect(1,1,152,104);
  c.strokeStyle='#7fa0d978';c.strokeRect(4,4,146,98);c.beginPath();c.moveTo(77,4);c.lineTo(77,102);c.stroke();
  c.beginPath();c.arc(77,53,13,0,Math.PI*2);c.stroke();c.strokeRect(4,31,17,44);c.strokeRect(133,31,17,44);
  function dot(o,sz,color){c.beginPath();c.fillStyle=color;c.arc(77+o.z/FIELD.z*72,53+o.x/FIELD.x*47,sz,0,Math.PI*2);c.fill();}
  for(const p of game.players)if(p.active)dot(p,p.human?4.6:3.1,p.human?'#dcff61':p.team===0?'#62cfff':'#ff8294');
  dot(game.ball,2.4,'#fff');
}
function action(e){
  if(e.type==='airHit'&&e.who===0){
    say({Header:'ГОЛОВОЙ',BicycleKick:'НОЖНИЦЫ',SideVolley:'БОКОВОЙ УДАР',VolleyKick:'С ЛЁТА'}[e.kind],.8);
    beep('shot');
  }
  if(e.type==='exhausted')say('ВЫДОХСЯ · ПЕРЕДОХНИ',.9);
  if(e.type==='recovered')say('ДЫХАНИЕ ВОССТАНОВЛЕНО',.7);
  beep(e.type);view?.action(e);
  if(e.type==='goal'){say(e.team===0?'ГОООЛ!':'КРАСНЫЕ ЗАБИЛИ',1.45);chant();}
  if(e.type==='spiderSave')say('СЕЙВ BROODMOTHER',.72);
  if(e.type==='ultimate'){
    say(e.name.toUpperCase(),.85);
    ui.arena.animate([{filter:'brightness(2.3) saturate(1.7)'},{filter:'brightness(1)'}],{duration:230,easing:'ease-out'});
  }
  if(e.type==='steal'&&ui.flash.textContent!=='СБИТ С НОГ!')say('ПЕРЕХВАТ',.72);
  if(e.type==='knockdown'&&e.who===0)say('СБИТ С НОГ!',1.0);
  if(e.type==='knockdown'&&e.target===0)say('ТЕБЯ СБИЛИ',1.0);
  if(e.type==='askPass')say('ЗОВУ ПАС',.65);
  if(e.who===0&&e.type==='roulette')say('РУЛЕТКА',.85);
  if(e.who===0&&e.type==='fake')say('ЛОЖНЫЙ ЗАМАХ',.85);
  if(e.who===0&&e.type==='rainbow')say('РАДУГА',.85);
  if(e.type==='special'&&e.who===0)say('ULT-УДАР',.85);
  if(e.type==='curl')say('КРУЧЁНЫЙ!',.72);
  if(e.type==='effortShot')say('УДАР С УСИЛИЕМ',.85);
  if(e.type==='volley')say('С ЛЁТА!',.85);
  if(e.type==='end')end();
}
const diagnostic=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('perf');
const stats=diagnostic?(await import('./FrameStats.js')).frameStats():null;
function tick(now){
  const begin=stats?performance.now():0;
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  const pauseTime=mode==='playing'?Math.min(dt,game.hitstop):0;
  if(pauseTime)game.hitstop-=pauseTime;
  const simulationDt=dt-pauseTime;
  mouse.flush();
  padFrame(dt);
  if(mode==='playing'){
    if(diagnostic==='turn')yaw+=dt*3;
    const has=(k)=>keys.has(k)?1:0;
    moveCam((has('ArrowRight')-has('ArrowLeft'))*590*dt,(has('ArrowDown')-has('ArrowUp'))*360*dt);
    if(ballCam&&!game.charging){
      const b=game.ball,p=game.players[0],d=dist(b,p);
      if(d>2.2){const target=Math.atan2(b.x-p.x,-(b.z-p.z)),da=target-yaw;yaw+=Math.atan2(Math.sin(da),Math.cos(da))*dt*4;}
    }
    const input=playerInput(),v=Math.hypot(input.x,input.z);
    if(v>.18&&!game.charging&&game.players[0].down<=0)lastMove={x:input.x/v,z:input.z/v};
    acc+=simulationDt;
    while(!game.hitstop&&acc>=PHYSICS_STEP&&mode==='playing'){step(game,PHYSICS_STEP,input);acc-=PHYSICS_STEP;for(const e of drain(game))action(e);}
    if(game.hitstop)acc=0;
    if(now>=nextChant)chant();
    if(now>=chantUntil)ui.chant.hidden=true;
    hud();if(now>=nextRadar){paintRadar();nextRadar=now+45;}
  }
  if(ui.flash.textContent&&now>headlineUntil)ui.flash.textContent='';
  const renderStart=stats?performance.now():0;
  view.render(game,simulationDt,{mode,yaw,pitch,chargingAim:game.charging?shotAim():null,cheer:now<chantUntil?Math.min(1,(chantUntil-now)/420):0});
  if(mode==='playing')stats?.(begin,renderStart,performance.now(),view.cinematic?'MAX':'ECO');
  requestAnimationFrame(tick);
}
soundLabel();
if(view){menu();hud();requestAnimationFrame(tick);}
