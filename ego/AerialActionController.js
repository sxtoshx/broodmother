import {charged,consume} from './HeroAbilitySystem.js?v=2026121604';
import {VOLLEY,inAir,range} from './VolleyDetector.js?v=2026121604';
import {shotVelocity} from './ShotSystem.js?v=2026121604';
import {ARENA} from './ArenaPhysics.js?v=1';

export const AIR=Object.freeze({
  Header:.86,BicycleKick:1.25,SideVolley:1.08,VolleyKick:1,
  headerSpeed:21.5,passSpeed:17,hitstop:.04
});
export function actionKind(height,button,dot){
  if(button==='pass'&&height>1.9)return 'Header';
  if(button==='shot'&&height>=1.3&&height<=2.6&&dot<=.45)return 'BicycleKick';
  if(button==='shot'&&height<1.3)return 'SideVolley';
  return 'VolleyKick';
}
export function clearBuffer(g){
  g.airInput=null;g.volleyBufferTimer=0;
}
export function bufferAir(g,button,aim,camera=aim){
  const b=g.ball,p=g.players[0];
  if(b.owner||g.over||g.freeze>0||p.down>0||p.aerial||p.intercept||
    (b.y<.4&&b.vy<=0)||b.last===p&&b.free>0&&!p.flick)return false;
  g.airInput={button,aim:{...aim},camera:{...camera},charge:g.charge};
  g.volleyBufferTimer=VOLLEY.buffer;
  if(button==='pass'){g.charging=false;g.charge=0;}
  g.pendingShot=null;
  return true;
}
export function resetAir(g){
  clearBuffer(g);g.contest=null;g.canVolley=false;g.hitstop=0;
  for(const p of g.players){p.aerial=null;p.y=p.vy=0;p.flick=false;}
}
function eligible(g,p){
  return p.active&&(!p.keeper||p.human&&charged(g))&&!p.aerial&&p.down<=0&&p.cd<=0&&
    (!p.effect||p.flick)&&!p.intercept&&(!p.human||!g.isExhausted);
}
function launch(g,p,target,input){
  // A sprint after a self-flick can carry the runner past the ball.
  const overtake=p.flick&&(g.effort>0||Math.hypot(p.vx,p.vz)>8);
  const driftX=overtake?p.vx:0,driftZ=overtake?p.vz:0;
  const dx=target.x-p.x-driftX*target.t,dz=target.z-p.z-driftZ*target.t,d=Math.hypot(dx,dz);
  const startDistance=Math.hypot(target.x-p.x,target.z-p.z);
  if(startDistance>range(g,p))return;
  const nx=d?dx/d:p.fx,nz=d?dz/d:p.fz;
  const dot=nx*input.camera.x+nz*input.camera.z;
  const kind=actionKind(target.y-p.y,input.button,dot);
  const duration=target.t;
  const length=Math.hypot(input.aim.x,input.aim.z)||1;
  const fx=input.aim.x/length,fz=input.aim.z/length;
  const height=Math.max(.08,target.y-(kind==='Header'?1.78:kind==='SideVolley'?.95:1.32));
  p.effect=null;p.flick=false;p.fx=fx;p.fz=fz;
  p.aerial={kind,input,startDistance,elapsed:0,duration,height,
    fromX:p.x,fromZ:p.z,toX:target.x-fx*VOLLEY.leg,toZ:target.z-fz*VOLLEY.leg};
  if(p.human&&charged(g)){p.aerial.enchanted=true;consume(g);}
  g.events.push({type:'aerial',who:p.i,kind,duration:duration+.32});
}
export function prepareAir(g,detector,dt){
  detector.scan(g,dt);
  if(g.ball.owner||g.players[0].down>0)clearBuffer(g);
  if(g.airInput){
    g.volleyBufferTimer=Math.max(0,g.volleyBufferTimer-dt);
    if(g.volleyBufferTimer<1e-8){
      if(g.airInput.button==='shot'&&g.charging)g.volleyBufferTimer=VOLLEY.buffer;
      else clearBuffer(g);
    }
  }
  if(!detector.valid||g.contest)return;
  const candidates=g.players.filter(p=>eligible(g,p)&&(p.human?g.airInput:
    g.ball.y>=1.3&&g.ball.last!==p&&Math.hypot(g.ball.x-p.x,g.ball.z-p.z)<3.2));
  for(const initiator of candidates){
    const target=detector.target(g,initiator);
    if(!target)continue;
    for(const p of candidates){
      if(g.ball.last===p&&g.ball.free>target.t)continue;
      const dir={x:0,z:p.team?1:-1};
      launch(g,p,target,p.human?g.airInput:{button:target.y>1.9?'pass':'shot',aim:dir,camera:dir});
    }
    const group=g.players.filter(p=>p.aerial?.elapsed===0);
    if(!group.length)continue;
    group.sort((a,b)=>a.aerial.startDistance-b.aerial.startDistance||a.i-b.i);
    g.contest={group,at:g.clock+Math.max(0,target.t-dt),last:g.ball.last};
    if(g.players[0].aerial)clearBuffer(g);
    break;
  }
}
export function advanceAir(g,p,dt,field){
  const a=p.aerial;
  if(!a)return false;
  if(p.down>0){p.aerial=null;p.y=p.vy=0;return false;}
  a.elapsed+=dt;
  const phase=Math.min(1,a.elapsed/a.duration);
  if(!a.released){
    const t=phase*phase*(3-2*phase);
    p.x=Math.max(-field.x+.52,Math.min(field.x-.52,a.fromX+(a.toX-a.fromX)*t));
    p.z=Math.max(-field.z+.38,Math.min(field.z-.38,a.fromZ+(a.toZ-a.fromZ)*t));
    // The animation owns translation. Do not feed snap speed into camera FOV.
    p.vx=p.vz=0;
  }
  // Kinematic wind-up, followed by ballistic descent.
  if(phase<1){p.y=a.height*phase*(2-phase);p.vy=0;}
  else{
    p.vy-=ARENA.gravity*dt;p.y=Math.max(0,p.y+p.vy*dt);
    if(p.y===0){p.vy=0;p.aerial=null;}
  }
  return true;
}
export function resolveAir(g,strike){
  const c=g.contest,b=g.ball;
  if(!c)return false;
  if(!b.owner&&b.last===c.last&&g.clock+1e-6<c.at)return false;
  g.contest=null;
  let hit=false;
  for(const p of c.group){
    const a=p.aerial;
    if(!a)continue;
    a.released=true;p.vx=p.vz=0;
    const d=Math.hypot(b.x-p.x,b.z-p.z);
    if(hit||p.down>0||b.last!==c.last||!inAir(b)||d>1.45)continue;
    const {aim,button}=a.input,pass=button==='pass',header=a.kind==='Header';
    if(pass){
      const lift=header?(aim.lift<-.1?-5:3.4):2.8;
      hit=strike(g,p,aim,header?AIR.headerSpeed:AIR.passSpeed,lift,'airContact',0,0,.4,1.46);
    }else{
      const power=p.human?(g.charging?g.charge:a.input.charge):.55;
      const offset=p.human&&g.charging?g.spinOffset:{x:aim.curve,y:aim.vertical};
      const k=shotVelocity(g,{...aim,curve:offset.x,vertical:offset.y},power,AIR[a.kind]*(p.human&&g.positionId==='striker'?1.1:1),true);
      hit=strike(g,p,k,k.speed,k.lift,'airContact',k.spin,k.spinY,power,1.46);
    }
    if(!hit)continue;
    if(p.human){
      if(pass&&!header)g.passes++;else g.shots++;
      if(!pass)g.hitstop=AIR.hitstop;
    }
    g.events.push({type:'airHit',kind:a.kind,who:p.i});
    g.canVolley=false;
  }
  if(c.group.some(p=>p.human)){g.charging=false;g.charge=0;}
  return hit;
}
