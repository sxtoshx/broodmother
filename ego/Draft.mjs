import {abilities,ultimates} from './HeroAbilitySystem.js?v=2026121604';
export const positions=[
  ['striker','Striker','Нападающий','+10% к силе удара',50,14],
  ['midfielder','Midfielder','Полузащитник','+8% к скорости паса',30,42],
  ['defender','Defender','Защитник','+10% к радиусу отбора',68,65],
  ['goalkeeper','Goalkeeper','Вратарь','+12% к ширине сейва',50,88]
];
export const heroes=[
  {id:'invoker',name:'Invoker',color:'#ffc456',symbol:'M31 2H15L4 24H17L11 39L36 15H23Z'},
  {id:'antimage',name:'Anti-Mage',color:'#b898ff',symbol:'M2 18L18 2H38L18 22H10L24 8H20L8 20ZM38 22L22 38H2L22 18H30L16 32H20L32 20Z'},
  {id:'pudge',name:'Pudge',color:'#a7e65b',symbol:'M3 4H11V12H16V4H24V12H29V4H37V22L20 38L3 22ZM11 20L20 29L29 20Z'},
  {id:'earthshaker',name:'Earthshaker',color:'#ff804b',symbol:'M20 2L39 35H29L20 18L11 35H1ZM20 26L26 37H14Z'}
];
export function mountDraft(preview,launch){
  const dialog=document.createElement('dialog');
  dialog.id='draft';
  dialog.setAttribute('aria-labelledby','draft-title');
  dialog.innerHTML=`
    <header><span>EA &nbsp; / &nbsp; 03 × 03</span><h2 id="draft-title">MATCH SETUP</h2><button data-back>← НАЗАД</button></header>
    <div class="draft-grid">
      <section><h3>01 &nbsp; / &nbsp; ГЕРОЙ</h3><div class="draft-cards">${heroes.map((h,i)=>`
        <button data-hero="${h.id}" style="--accent:${h.color}">
          <svg viewBox="0 0 40 40" aria-hidden="true"><path fill-rule="evenodd" d="${h.symbol}"/></svg>
          <span><b>${h.name}</b>${positions[i][2]}</span><small>0${i+1}</small>
        </button>`).join('')}</div></section>
      <section><h3>02 &nbsp; / &nbsp; ПОЗИЦИЯ</h3>
        <div class="draft-field"><i></i>${positions.map(([id,en,ru,bonus,x,y],i)=>`
          <button data-position="${id}" style="left:${x}%;top:${y}%" aria-label="${en} — ${ru}"><b>0${i+1}</b>${en}</button>`).join('')}</div>
        <div class="draft-bonus" aria-live="polite"></div>
      </section>
      <section class="draft-file"><h3>03 &nbsp; / &nbsp; ДОСЬЕ</h3>
        <div class="draft-stage"><strong></strong><canvas width="640" height="480" aria-label="3D-превью героя"></canvas></div>
        <div class="draft-skills"></div>
        <button data-lock>LOCK IN <span>// START MATCH</span> ↗</button>
      </section>
    </div>`;
  document.body.append(dialog);
  const get=s=>dialog.querySelector(s);
  let hero=heroes[0],position=positions[0];
  function selectPosition(next){
    position=next;
    for(const b of dialog.querySelectorAll('[data-position]'))b.setAttribute('aria-pressed',String(b.dataset.position===next[0]));
    get('.draft-bonus').innerHTML='<b>'+next[2]+'</b>'+next[3];
  }
  function selectHero(next){
    hero=next;
    for(const b of dialog.querySelectorAll('[data-hero]'))b.setAttribute('aria-pressed',String(b.dataset.hero===next.id));
    get('.draft-file').style.setProperty('--accent',hero.color);
    get('strong').textContent=hero.name;
    get('.draft-skills').innerHTML=[...abilities[hero.id],[ultimates[hero.id][0]+' / R',0,ultimates[hero.id][1]]].map(([name,cd,description],i)=>`<div><kbd>${'QER'[i]}</kbd><span><b>${name}${cd?' · '+cd+' с':''}</b>${description}</span></div>`).join('');
    preview(get('canvas'),hero);
    get('.draft-file').animate([{opacity:.3,transform:'translateX(26px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
  }
  dialog.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.hero)selectHero(heroes.find(h=>h.id===b.dataset.hero));
    if(b.dataset.position)selectPosition(positions.find(p=>p[0]===b.dataset.position));
    if(b.hasAttribute('data-back'))dialog.close();
    if(b.hasAttribute('data-lock')){
      dialog.close();
      preview(null);
      launch({heroId:hero.id,positionId:position[0]});
    }
  };
  dialog.onclose=()=>preview(null);
  return {
    open(){
      if(dialog.open)return;
      dialog.showModal();
      selectHero(hero);
      selectPosition(position);
      get('[aria-pressed=true]').focus({preventScroll:true});
    },
    pad(edge){
      if(!dialog.open)return false;
      if(edge(1))dialog.close();
      else if(edge(0))get('[data-lock]').click();
      else if(edge(12)||edge(13))selectHero(heroes[(heroes.indexOf(hero)+(edge(12)?3:1))%4]);
      else if(edge(14)||edge(15))selectPosition(positions[(positions.indexOf(position)+(edge(14)?3:1))%4]);
      return true;
    }
  };
}
