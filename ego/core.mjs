import {award,ultimate,cast,updateAbilities,charged,consume,reachBonus} from './HeroAbilitySystem.js?v=2026121604';
import {VolleyDetector} from './VolleyDetector.js?v=2026121604';
import {bufferAir,clearBuffer,resetAir,prepareAir,advanceAir,resolveAir} from './AerialActionController.js?v=2026121604';
import {lobPass,rainbowFlick} from './LobAndFlickSystem.js?v=1';
import {intercept,advanceIntercept} from './BallInterceptSystem.js?v=2026121604';
import {STAMINA,spend,updateStamina} from './StaminaSystem.js?v=2';
import {createBallPhysics,PHYSICS_STEP} from './BallPhysics.js?v=2026121604';
import {movePlayer} from './PlayerController.js?v=2026121502';
import {shotVelocity} from './ShotSystem.js?v=2026121604';
export {shotVelocity};
import {planBots,resetTactics} from './tactics.mjs?v=2026121306';
export const FIELD = Object.freeze({ x:17, z:27, goal:4.7, bar:3.05, ball:.32 });
export const MATCH_TIME=150;
const POST_RADIUS=.075;
const liveWorlds=new WeakMap();let previewWorld=null;
export function disposeMatch(g){g.detector?.dispose();liveWorlds.get(g)?.dispose();liveWorlds.delete(g);}
export const shotCurve=(yawOffset)=>Math.sign(yawOffset)*clamp((Math.abs(yawOffset)-.035)*2.8,0,1);
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const xy=(x,z)=>({x,z});
const spots=[[-3,7],[6,0],[0,24],[3,-7],[-6,0],[0,-24]];
const unit=(x,z)=>{const d=Math.hypot(x,z)||1;return xy(x/d,z/d);};
function formation(positionId,i){
  if(positionId==='goalkeeper'&&i===2)return spots[0];
  if(i!==0)return spots[i];
  return ({striker:[-3,3],midfielder:[-3,8],defender:[-3,16],goalkeeper:spots[2]})[positionId]??spots[0];
}
export function createMatch(practice=false,{heroId=null,positionId=null}={}){
  const players=spots.map(([x,z],i)=>({x,z,i,team:i<3?0:1,keeper:i%3===2,human:i===0,fx:0,fz:i<3?-1:1,vx:0,vz:0,cd:0,saveFx:0,down:0,guard:0,skillCD:0,feintLeft:0,effect:null,receivedAt:-9,active:!practice||i===0||i===5}));
  players.forEach((p,i)=>{
    [p.x,p.z]=formation(positionId,i);
    if(positionId==='goalkeeper'&&p.team===0)p.keeper=p.human;
  });
  const g={cooldowns:[0,0],effects:{},heroId,positionId,players,ball:{x:-3,z:4.5,y:FIELD.ball,vx:0,vy:0,vz:0,owner:null,last:null,free:0,spin:0,spinY:0,power:0,boardAt:-9},score:[0,0],time:MATCH_TIME,clock:0,practice,over:false,freeze:0,kickoff:0,stamina:100,isExhausted:false,ultimate:0,charge:0,charging:false,chargeEffort:false,chargeStance:false,pendingShot:null,passFx:null,goals:0,shots:0,passes:0,skills:0,knockdowns:0,requestUntil:0,events:[]};
  if(practice){g.ball.z=2;players[0].z=4;}
  g.spinOffset={x:0,y:0};resetAir(g);g.detector=new VolleyDetector(FIELD);
  liveWorlds.set(g,createBallPhysics(FIELD));
  return g;
}
export function castAbility(g,key,aim,move=aim,target={x:g.players[0].x+aim.x*8,z:g.players[0].z+aim.z*8}){
  return cast(g,key,aim,move,target,FIELD);
}
function event(g,type,extra={}){g.events.push({type,...extra});}
export function drain(g){return g.events.splice(0);}
export function canPlay(g){return !g.over&&g.freeze<=0;}
function face(p,d){if(Math.abs(d.x)+Math.abs(d.z)>.001){p.fx=d.x;p.fz=d.z;}}
function savedShot(g){
  const b=g.ball;
  if(!b.onTarget||!b.last?.human||b.vz>=0)return false;
  const future={...b};
  previewWorld??=createBallPhysics(FIELD);
  previewWorld.barrier(g.effects.Fissure);
  for(let i=0;i<120&&future.vz<0;i++){
    const contact=previewWorld.advance(future,PHYSICS_STEP);
    if(contact==='blueGoal')return true;
    if(contact==='woodwork'||contact==='board')break;
  }
  return false;
}
function control(g,p,steal=false){
  const b=g.ball;
  if(b.owner===p)return;
  if(p.human)award(g,steal||b.last?.team===1||b.owner?.team===1?25:10);
  if(p.keeper&&p.team===1&&savedShot(g))award(g,20);
  b.onTarget=false;
   b.owner=p;b.last=p;b.ballSpin=null;p.receivedAt=g.clock;p.guard=Math.max(p.guard,p.human?.55:.80);b.vx=b.vy=b.vz=b.spin=b.spinY=b.power=0;b.y=FIELD.ball;if(p.human)event(g,'control');}
export function isVolley(g){
  const b=g.ball,p=g.players[0];
  return !b.owner&&(b.y>FIELD.ball+.13||g.clock-b.boardAt<.4)&&b.y<=2.16&&dist(b,p)<1.50*reachBonus(g);
}
export function canKick(g){
  const b=g.ball,p=g.players[0];
  return p.down<=0&&(b.owner===p||(!b.owner&&dist(b,p)<1.36*reachBonus(g)&&b.y<1.38)||isVolley(g));
}
function strike(g,p,d,speed,lift,type,spin=0,spinY=0,power=0,reach=1.36){
  const b=g.ball,freeContact=b.owner===null&&dist(b,p)<reach*(p.human?reachBonus(g):1)&&b.y<=(type==='airContact'?3.8:reach>1.36?2.16:1.38);
  if(p.down>0||b.owner!==p&&!freeContact)return false;
  const dir=unit(d.x,d.z);
  b.owner=null;b.x=clamp(b.x,-FIELD.x+FIELD.ball,FIELD.x-FIELD.ball);b.z=clamp(b.z,-FIELD.z+.12,FIELD.z-.12);b.y=Math.max(FIELD.ball,b.y);
  const shot=!!d.cameraDir;
  const rage=g.effects.Dismember;
  const boosted=p.human&&shot&&rage&&!rage.spent;
  if(boosted){d={...d,multiplier:d.multiplier*1.5};rage.spent=true;power=1;}
  b.onTarget=p.human&&shot;
  if(p.human&&(type==='pass'||type==='airContact'&&!shot))award(g,15);
  if(p.human&&(charged(g)||p.aerial?.enchanted)){
    if(d.cameraDir)d={...d,multiplier:d.multiplier*1.5};
    else{speed*=1.5;lift*=1.5;}
    consume(g);
    if(p.aerial)p.aerial.enchanted=false;
  }
  if(d.cameraDir)liveWorlds.get(g).kick(b,d);
  else{b.ballSpin=null;b.vx=dir.x*speed;b.vz=dir.z*speed;b.vy=lift;}
  b.free=.24;b.last=p;
  b.spin=spin;b.spinY=spinY;b.power=power;b.boardAt=-9;
  p.cd=.28;face(p,dir);event(g,type,{who:p.i,power});
  return true;
}
function reachBall(g,receive){
  if(g.ball.owner||g.ball.last===g.players[0]&&g.ball.free>0)return;
  if(canKick(g)){
    if(receive){
      if(isVolley(g))event(g,'intercept',{who:0,kind:g.ball.y>1.55?'Dive':'VolleyKick',duration:.1});
      control(g,g.players[0]);
    }
    return;
  }
  previewWorld??=createBallPhysics(FIELD);
  intercept(g,receive,previewWorld);
}
export function beginShot(g,stance=false,aim=null){
  if(canPlay(g)&&g.players[0].down<=0&&!g.charging){
    const p=g.players[0];
    if(p.aerial)return;
    g.pendingShot=null;g.charging=true;g.charge=0;
    g.spinOffset={x:aim?.curve??0,y:aim?.vertical??0};
    g.chargeEffort=(g.effort??0)>0;g.chargeStance=stance;
    if(!bufferAir(g,'shot',aim??{x:p.fx,z:p.fz}))reachBall(g,false);
  }
}
export function cancelShot(g){clearBuffer(g);g.charging=false;g.charge=0;g.pendingShot=null;}
function kickShot(g,k){
  if(!canKick(g))return false;
  const volley=isVolley(g), type=volley?'volley':k.effort?'effortShot':Math.abs(k.spin)>.12?'curl':'shot';
  const lift=!volley&&g.ball.y<=FIELD.ball+.05?Math.max(0,k.lift):k.lift;
  if(!strike(g,g.players[0],k,k.speed,lift,type,k.spin,k.spinY,k.power,volley?1.50:1.36))return false;
  const player=g.players[0];
  if(player.intercept){player.vx*=.35;player.vz*=.35;player.intercept=null;}
  g.shots++;g.pendingShot=null;
  return true;
}
export function endShot(g,aim){
  if(!g.charging)return false;
  const command=g.players[0].aerial?.input??g.airInput;
  if(command?.button==='shot'){
    command.charge=g.charge;
    command.aim={...command.aim,curve:aim.curve??g.spinOffset.x,vertical:aim.vertical??g.spinOffset.y};
    g.charging=false;
    return true;
  }
  if(bufferAir(g,'shot',aim)){g.charging=false;return true;}
  const k=shotVelocity(g,aim,g.charge,g.positionId==='striker'?1.1:1),b=g.ball,p=g.players[0];
  cancelShot(g);if(!canPlay(g)||p.down>0)return false;
  if(kickShot(g,k))return true;
  if(!p.intercept)reachBall(g,false);
  if(p.intercept){g.pendingShot={k,expires:p.intercept.until};return false;}
  if(!b.owner&&dist(b,p)<3.15&&Math.hypot(b.vx,b.vz)>2.0){g.pendingShot={k,expires:g.clock+.13};}
  return false;
}
export function pass(g,aim,camera=aim,lob=false){
  if(!canPlay(g))return false;
  const p=g.players[0];
  if(p.down>0)return false;
  if(p.aerial)return false;
  if(bufferAir(g,'pass',{...aim,lift:camera.lift},camera))return true;
  if(g.ball.owner&&g.ball.owner!==p&&g.ball.owner.team===0&&!g.ball.owner.keeper){g.requestUntil=g.clock+2;event(g,'askPass');return true;}
  const launch=lob?lobPass(g,unit(aim.x,aim.z)):{dir:unit(aim.x,aim.z),speed:17,lift:.60};
  const {dir,speed,lift}=launch;
  if(Math.abs(dir.x)+Math.abs(dir.z)<.001||!strike(g,p,dir,speed*(g.positionId==='midfielder'?1.08:1),lift,'pass'))return false;
  g.passFx={x:g.ball.x,z:g.ball.z,dx:dir.x,dz:dir.z,until:g.clock+.5};
  g.passes++;return true;
}
const skillLabels={roulette:'roulette',fake:'fake',rainbow:'rainbow'};
function motion(p,kind,dir,duration,speed,side=1){
  p.effect={kind,x:dir.x,z:dir.z,duration,left:duration,speed,side,hit:false};
}
export function feint(g,kind,aim,intent={x:0,z:0},p=g.players[0]){
  if(!canPlay(g)||p.down>0||p.skillCD>0||p.effect?.kind==='slide'||g.ball.owner!==p||!Object.hasOwn(skillLabels,kind))return false;
  const cost=kind==='rainbow'?18:kind==='roulette'?14:11;
  if(p.human&&!spend(g,cost))return false;
  if(p.human){
    g.skills++;cancelShot(g);
  }
  const f=unit(aim.x,aim.z),right=xy(-f.z,f.x);
  const lateral=intent.x*right.x+intent.z*right.z;
  const nearest=g.players.filter(a=>a.active&&a.team!==p.team&&!a.keeper&&a.down<=0).sort((a,b)=>dist(p,a)-dist(p,b))[0];
  const away=nearest?(nearest.x-p.x)*right.x+(nearest.z-p.z)*right.z:0;
  const side=Math.abs(lateral)>.18?Math.sign(lateral):away>.3?-1:1;
  p.skillCD=kind==='rainbow'?1.34:kind==='roulette'?1.02:.85;
  p.guard=Math.max(p.guard,kind==='fake'?.50:.59);
  p.feintLeft=kind==='rainbow'?.59:.51;
  if(kind==='rainbow'){
    const flick=rainbowFlick(g.ball,intent,f);
    strike(g,p,flick.dir,flick.speed,flick.lift,'lift',0);
    g.ball.free=.25;p.flick=true;p.feintLeft=.18;
    motion(p,kind,flick.dir,.14,7.4,side);
  }else if(kind==='roulette'){
    motion(p,kind,unit(f.x*.95+right.x*side*.73,f.z*.95+right.z*side*.73),.52,10.9,side);
  }else{
    motion(p,kind,unit(f.x*.46+right.x*side,f.z*.46+right.z*side),.51,11.8,side);
    if(nearest&&dist(p,nearest)<2.9)nearest.cd=Math.max(nearest.cd,.66);
  }
  event(g,skillLabels[kind],{who:p.i,side});
  return true;
}
function tackleContact(g,p,dir,slide){
  const b=g.ball,target=b.owner;
  if(target?.human&&g.effects.Dismember)return false;
  if(target?.team===p.team||target?.down>0||target?.guard>0||b.y>1.3)return false;
  const duel=g.lastDuel;
  if(target&&duel&&duel.winner===target.i&&duel.loser===p.i&&g.clock-duel.at<2.22)return false;
  const point=target??b, d=dist(p,point);
  const reach=(slide?2.16:p.human?1.95:1.43)*(p.human&&g.positionId==='defender'?1.1:1);
  if(d>reach||(!target&&Math.hypot(b.vx,b.vz)>15))return false;
  const toward=unit(point.x-p.x,point.z-p.z);
  if(d>.72&&dir.x*toward.x+dir.z*toward.z<(slide?.49:.27))return false;
  if(target){
    g.lastDuel={winner:p.i,loser:target.i,at:g.clock};
    target.cd=Math.max(target.cd,slide?1.8:1.34);
    if(slide){
      target.down=target.human?1.07:1.30;
      target.guard=0;target.effect=null;target.feintLeft=0;
      const shove=p.human&&g.effects.Rot?4.5:2.7;target.vx+=toward.x*shove;target.vz+=toward.z*shove;
      if(p.human)g.knockdowns++;
      event(g,'knockdown',{who:p.i,target:target.i});
    }
    if(target.human){cancelShot(g);event(g,'lost');}
  }
  control(g,p,true);p.guard=Math.max(p.guard,slide?1.02:.85);
  if(p.human){event(g,'steal');}
  else event(g,'botTackle',{who:p.i,target:target?.i});
  return true;
}
export function tackle(g,aim,slide=false,p=g.players[0]){
  if(!canPlay(g)||p.aerial||p.cd>0||p.down>0||p.feintLeft>0||g.ball.owner===p)return false;
  const dir=unit(aim.x,aim.z);
  slide=!!slide&&(!p.human||spend(g,20));
  p.cd=slide?(p.human?1.28:2.55):p.human?.73:1.7;
  if(p.human){cancelShot(g);p.intercept=null;}
  if(slide)motion(p,'slide',dir,.56,p.human&&g.effects.Rot?14.2:10.9);
  else motion(p,'poke',dir,.22,7.15);
  p.effect.hit=tackleContact(g,p,dir,slide);
  if(!p.effect.hit&&p.human)event(g,slide?'slide':'lunge');
  return p.effect.hit||slide;
}
export function activate(g,aim={x:g.players[0].fx,z:g.players[0].fz}){return ultimate(g,aim);}
function run(p,target,speed,dt,stop=.5){
  const d=dist(p,target);
  const dir=d>stop?unit(target.x-p.x,target.z-p.z):xy(0,0);
  move(p,dir,speed,dt);
}
function move(p,dir,speed,dt){movePlayer(p,dir,speed,dt,FIELD);}
function ai(g,p,dt){
  const b=g.ball, side=p.team===0?-1:1, towardGoal=xy(0,side*(FIELD.z+.5));
  const owner=b.owner;
  if(p.keeper){
    const spider=p.i===5, lineZ=-side*(FIELD.z-1.10), toward=b.vz*(-side);
    const time=toward>1?clamp((lineZ-b.z)/b.vz,0,.92):0;
    const intercept=b.x+b.vx*time-b.vz*b.spin*.32*time*time;
    const threat=!owner&&toward>1.3&&Math.abs(b.z-lineZ)<(spider?13:13.6);
    const home=xy(clamp(threat?intercept:b.x*.35,-4.05,4.05),lineZ);
    if(owner===p){strike(g,p,{x:(p.team?1:-1)*.25,z:side},18,1.9,'clear');return;}
    if(!threat&&!owner&&Math.abs(b.z-home.z)<2.8&&Math.abs(b.x)<5.4)run(p,b,g.practice?4.8:5.7,dt,.18);
    else run(p,home,threat?(spider?7.2:7.45):5.25,dt,.12);
    const turn=unit(clamp(b.x-p.x,-Math.abs(b.z-p.z)*.62,Math.abs(b.z-p.z)*.62),side*Math.max(1,Math.abs(b.z-p.z)));
    face(p,turn);
    return;
  }
  // Outfield tactics are evaluated centrally before movement.
}
function executePlan(g,p,plan,dt){
  if(!plan){move(p,still,0,dt);return;}
  p.role=plan.role;
  const side=p.team===0?-1:1;
  const target=plan.target??p, owner=g.ball.owner;
  const dir=plan.aim??unit(g.ball.x-p.x,g.ball.z-p.z);
  const action=plan.action;delete plan.action;
  if(action==='shot'&&owner===p&&p.cd<=0){
    const body=plan.aim??unit(-p.x,side*(FIELD.z+.5)-p.z);
    const power=clamp(plan.power??.7,.45,1);
    const kick=shotVelocity(g,{...body,lift:.24,curve:(p.i%2?1:-1)*.08},(4+power*7)/22);
    strike(g,p,kick,kick.speed,kick.lift,'botShot',kick.spin,0,kick.power);
  }else if(action==='pass'&&owner===p&&p.cd<=0){
    const to=g.players[plan.receiver];
    if(to?.active&&to.down<=0&&to.team===p.team&&to!==p){
      const len=dist(p,to);
      if(len>2&&len<26&&strike(g,p,unit(to.x+to.vx*.26-p.x,to.z+to.vz*.26-p.z),clamp(len*1.44+3,10,23),.82,'botPass')){
        g.lastPass={from:p.i,to:to.i,at:g.clock};
        if(to.human)g.requestUntil=0;
      }
    }
  }else if(action==='feint'&&owner===p&&p.cd<=0){
    if(feint(g,'fake',unit(target.x-p.x,target.z-p.z),still,p))return;
  }else if(action==='tackle'&&owner?.team!==p.team&&p.cd<=0&&dist(p,owner??g.ball)<(plan.slide?2.26:1.46)){
    tackle(g,dir,plan.slide,p);return;
  }
  run(p,target,plan.speed??6.2,dt,plan.stop??.58);
}
const still=xy(0,0);
function overrideMovement(g,p,dt){
  if(p.down>0){move(p,still,0,dt);return true;}
  const e=p.effect;
  if(!e)return false;
  const phase=e.left/e.duration;
  const throttle=e.kind==='slide'?phase>.55?1.04:.56*phase:e.kind==='fake'?(phase>.78?.19:1.05):e.kind==='poke'?.72:.87+.24*phase;
  move(p,{x:e.x,z:e.z},e.speed*throttle,dt);
  if(e.kind==='slide'&&!e.hit&&phase>.31)e.hit=tackleContact(g,p,e,true);
  return true;
}

function reset(g){
  resetAir(g);
  g.players.forEach((p,i)=>{[p.x,p.z]=formation(g.positionId,i);p.vx=p.vz=p.fx=0;p.fz=p.team===0?-1:1;p.cd=p.saveFx=p.down=p.guard=p.skillCD=p.feintLeft=0;p.effect=null;p.receivedAt=-9;});
  g.players[0].intercept=null;resetTactics(g);g.requestUntil=0;g.lastPass=null;g.lastDuel=null;
  let x=-3,z=2;
  if(g.practice){g.players[0].z=4;}
  else {
    // Conceding team restarts in possession instead of both teams racing to
    // the same loose ball, which previously replayed identical goal loops.
    const receiver=g.players[g.kickoff===0?1:3];
    receiver.x=g.kickoff===0?3:-3;receiver.z=g.kickoff===0?4:-4;
    x=receiver.x;z=receiver.z+receiver.fz*.91;
  }
  Object.assign(g.ball,{x,z,ballSpin:null,y:FIELD.ball,vx:0,vy:0,vz:0,owner:null,last:null,free:0,spin:0,spinY:0,power:0,boardAt:-9});
  if(!g.practice){const receiver=g.players[g.kickoff===0?1:3];control(g,receiver);receiver.guard=1.12;}
  cancelShot(g);
}
function score(g,team){
  g.effects={};liveWorlds.get(g).barrier();
  resetAir(g);
  g.score[team]++;g.freeze=1.65;g.kickoff=1-team;
  if(team===0&&g.ball.last?.human){g.goals++;award(g,g.ball.onTarget?60:40);}
  g.ball.onTarget=false;
  event(g,'goal',{team});
}
export function shotPreview(g,aim){
  if(!g.charging||g.airInput||g.players[0].aerial||!canKick(g))return [];
  const k=shotVelocity(g,aim,g.charge,(g.positionId==='striker'?1.1:1)*(charged(g)?1.5:1)*(g.effects.Dismember&&!g.effects.Dismember.spent?1.5:1)),b={...g.ball,vx:k.x*k.speed,vz:k.z*k.speed,vy:g.ball.y<=FIELD.ball+.05?Math.max(0,k.lift):k.lift,spin:k.spin,spinY:k.spinY,ballSpin:k.ballSpin};
  const out=[];
  previewWorld??=createBallPhysics(FIELD);
  previewWorld.barrier(g.effects.Fissure);
  for(let i=0;i<40;i++){
    const c=previewWorld.advance(b,PHYSICS_STEP);
    if(i%4===3)out.push({x:b.x,z:b.z,y:b.y});
    if(c==='board'||c==='woodwork'||c==='blueGoal'||c==='redGoal')break;
  }
  return out;
}
function ballStep(g,dt){
  const b=g.ball,R=FIELD.ball;
  if(b.owner){
    const p=b.owner,k=1-Math.exp(-dt*29);
    const dx=clamp(p.x+p.fx*.91+p.vx*.028,-FIELD.x+R,FIELD.x-R);
    const dz=clamp(p.z+p.fz*.91+p.vz*.028,-FIELD.z-.25,FIELD.z+.25);
    b.x+=(dx-b.x)*k;b.z+=(dz-b.z)*k;
    if(Math.abs(b.z)>FIELD.z&&Math.abs(b.x)<FIELD.goal-R-POST_RADIUS){score(g,b.z<0?0:1);return;}
    b.z=clamp(b.z,-FIELD.z+R,FIELD.z-R);
    return;
  }
  b.free=Math.max(0,b.free-dt);
  if(g.effects['Meat Hook']?.caught)return;
  const contact=liveWorlds.get(g).advance(b,dt);
  if(contact==='blueGoal'||contact==='redGoal'){score(g,contact==='blueGoal'?0:1);return;}
  if(contact){event(g,contact);if(contact==='board'||contact==='woodwork')b.boardAt=g.clock;}
  if(resolveAir(g,strike))return;
  const human=g.players[0];
  if(human.intercept&&g.clock<=human.intercept.until&&canKick(g)){
    if(g.pendingShot&&g.clock<=g.pendingShot.expires&&kickShot(g,g.pendingShot.k))return;
    if(human.intercept.receive){human.intercept=null;human.vx*=.35;human.vz*=.35;control(g,human);return;}
  }
  // Fast shots can be parried; slow passes can be controlled on the first touch.
  let best=null, nearest=Infinity;
  const speed=Math.hypot(b.vx,b.vz);
  for(const p of g.players){
    if(!p.active||p.aerial||p.down>0||(b.free>0&&p===b.last))continue;
    if(p.keeper){
      const threatening=b.vz*(p.team===0?1:-1)>2;
      const spider=p.i===5, reach=spider?1.27:p.human?1.04*1.12*reachBonus(g):1.04, height=spider?1.8:1.62*(p.human?reachBonus(g):1);
      const xd=b.x-p.x,zd=b.z-p.z;
      if(p.cd>0||b.y>height||Math.abs(zd)>(threatening?.81:.72)*(p.human?reachBonus(g):1)||Math.abs(xd)>reach)continue;
      if(threatening&&speed>13){
        if(p.human)award(g,25);
        if(p.team===1&&savedShot(g))award(g,20);
        b.onTarget=false;
        // A clean hit on the keeper's body sends the ball back into play.
        const side=Math.abs(xd)>.14?Math.sign(xd):Math.sign(b.vx||1);
        b.vx=b.vx*.24+side*(4.4+speed*.16);b.vz=-b.vz*.52;
        b.vy=Math.max(1.7,-b.vy*.24);b.ballSpin=null;b.spin*=.45;b.spinY*=.22;b.power=0;b.last=p;b.free=.28;p.cd=.62;p.saveFx=.55;
        if(p.human&&charged(g)){b.vx*=1.5;b.vz*=1.5;b.vy*=1.5;consume(g);}
        if(spider)event(g,'spiderSave');else event(g,'save');
        return;
      }
    }else{
      if(p.team!==b.last?.team&&p!==b.last&&b.power>=.73&&speed>20&&b.y<1.72&&dist(b,p)<.64){
        // A hard shot glances off a nearby defender instead of auto-controlling.
        const n=unit(b.x-p.x,b.z-p.z),dot=b.vx*n.x+b.vz*n.z;
        if(dot<-.05){b.vx-=1.65*dot*n.x;b.vz-=1.65*dot*n.z;b.vx*=.78;b.vz*=.78;b.vy=Math.max(1.6,b.vy);b.ballSpin=null;b.spin*=.4;b.spinY*=.25;b.power=0;b.last=p;b.free=.20;event(g,'deflect');return;}
      }
      if(b.y>1.18)continue;
    }
    const reach=p.keeper?(p.i===5?1.18:1.0):p.human?1.19:speed>17?.73:1.01;
    const d=dist(b,p);
    if(d<reach*(p.human?reachBonus(g):1)&&d<nearest){best=p;nearest=d;}
  }
  if(best)control(g,best);
}
export function step(g,dt,input={x:0,z:0,sprint:false}){
  if(g.over)return;
  g.clock+=dt;
  if(!g.practice){g.time=Math.max(0,g.time-dt);if(g.time<.0001){g.time=0;g.over=true;cancelShot(g);event(g,'end');return;}}
  if(g.freeze>0){g.freeze-=dt;if(g.freeze<=0)reset(g);return;}
  if(g.charging)g.charge=Math.min(1,g.charge+dt*1.66);
  const length=Math.hypot(input.x,input.z),p=g.players[0];
  if(g.ball.last!==p||g.ball.owner||g.ball.y<.4&&g.ball.vy<=0)p.flick=false;
  if(g.charging&&input.spinOffset)g.spinOffset=input.spinOffset;
  g.sprinting=!!input.sprint&&length>.05&&!g.isExhausted&&p.down<=0;
  if(g.heroId||Object.keys(g.effects).length)updateAbilities(g,dt,liveWorlds.get(g),FIELD,control,input.facing??{x:p.fx,z:p.fz});
  prepareAir(g,g.detector,dt);
  if(input.stance&&!p.aerial&&!g.airInput&&!g.wasStance&&!g.charging&&!g.pendingShot&&p.down<=0)reachBall(g,true);
  g.wasStance=!!input.stance;
  const sprint=updateStamina(g,dt,!!input.sprint&&length>.05&&p.down<=0&&!p.aerial&&!p.intercept&&(!p.effect||p.flick)&&(!g.charging||!!g.airInput),!!input.sprint);
  const speed=g.isExhausted?7.12*STAMINA.exhaustedSpeed:sprint?(g.burst>0?12.4:10.45):7.12;
  for(const a of g.players){
    for(const k of ['cd','saveFx','guard','down','skillCD','feintLeft'])a[k]=Math.max(0,a[k]-dt);
    if(a.effect){a.effect.left-=dt;if(a.effect.left<=0)a.effect=null;}
  }
  const plans=planBots(g,FIELD);
  if(!advanceAir(g,p,dt,FIELD)&&!advanceIntercept(g,p,dt,FIELD)&&!overrideMovement(g,p,dt)){
    const dir={x:input.x/Math.max(1,length),z:input.z/Math.max(1,length)};
    if(g.charging&&!g.airInput){
      // Keep the locked shot direction independent from movement and spin.
      const k=length>.05 ? 1-Math.exp(-dt*12) : 1-Math.exp(-dt*1.4);
      p.vx+=(dir.x*speed*.82-p.vx)*k;
      p.vz+=(dir.z*speed*.82-p.vz)*k;
      p.x=clamp(p.x+p.vx*dt,-FIELD.x+.52,FIELD.x-.52);
      p.z=clamp(p.z+p.vz*dt,-FIELD.z+.38,FIELD.z-.38);
    }else move(p,dir,speed*(input.stance&&!sprint?.72:1),dt);
  }
  if(!p.aerial&&input.stance&&input.facing&&!p.effect&&!p.down&&!p.intercept)face(p,input.facing);
  for(const a of g.players.slice(1))if(a.active&&!advanceAir(g,a,dt,FIELD)&&!overrideMovement(g,a,dt)){
    if(a.keeper)ai(g,a,dt);
    else executePlan(g,a,plans.get(a.i),dt);
  }
  ballStep(g,dt);
  if(g.ball.owner){g.canVolley=false;g.contest=null;clearBuffer(g);}

  if(g.pendingShot){const t=g.pendingShot;
    if(g.clock>t.expires||!canPlay(g)||p.down>0)g.pendingShot=null;
    else if(canKick(g))kickShot(g,t.k);
  }
}
