const tacticsState=new WeakMap();
const tc=(x,a,b)=>Math.max(a,Math.min(b,x));
const td=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const tv=(x,z)=>({x,z});
const tk=v=>Number.isFinite(v)?v:0;
export function resetTactics(g){tacticsState.delete(g);}
export function planBots(g, field){
  const b=g.ball,owner=b.owner,now=g.clock,players=g.players.filter(p=>p.active);
  let s=tacticsState.get(g);
  if(!s){s={next:0,owner:null,since:now,press:[-1,-1],until:[0,0],plans:new Map(),carryLane:0,actionAt:0};tacticsState.set(g,s);}
  if(owner!==s.owner){s.owner=owner;s.since=now;s.actionAt=0;s.next=0;
    if(owner){const near=players.filter(x=>x.team!==owner.team&&!x.keeper&&!x.down).sort((a,b)=>td(a,owner)-td(b,owner))[0];const side=near&&Math.abs(near.x-owner.x)>.23?Math.sign(owner.x-near.x):(owner.i%2?1:-1);s.carryLane=tc(owner.x+side*3.6,-field.x+3,field.x-3);}
  }
  if(now<s.next)return s.plans;
  s.next=now+.16;
  const plans=new Map();s.plans=plans;
  const point=tv(tc(b.x+tk(b.vx)*.19,-field.x+.8,field.x-.8),tc(b.z+tk(b.vz)*.19,-field.z+.9,field.z-.9));
  for(const team of [0,1]){
    const attack=team===0?-1:1, ours=players.filter(p=>p.team===team&&!p.keeper), live=ours.filter(p=>!p.down), foes=players.filter(p=>p.team!==team&&!p.keeper&&!p.down);
    const pressable=live.filter(o=>!o.human||(td(o,point)<4.2&&(tk(o.vx)*(point.x-o.x)+tk(o.vz)*(point.z-o.z))>2));
    const first=[...pressable].sort((a,c)=>td(a,point)-td(c,point)||a.i-c.i)[0];
    const held=pressable.find(p=>p.i===s.press[team]);
    if(!held||(first&&held!==first&&now>=s.until[team]&&td(first,point)+2.4<td(held,point))){s.press[team]=first?.i??-1;s.until[team]=now+.95;}
    for(const p of ours){
      if(p.human||p.down)continue;
      if(p===owner){
        const front=field.z-p.z*attack,elapsed=now-s.since,near=foes.reduce((v,o)=>Math.min(v,td(p,o)),Infinity);
        const target=tv(tc(s.carryLane*(front<9?.52:1),-field.x+3,field.x-3),attack*(field.z-.9));
        const ready=elapsed>.46&&!(p.cd>.001)&&!(p.feintLeft>.001)&&now>=s.actionAt;
        let cmd={role:'carry',target,speed:6.62,stop:.4};
        if(ready&&front<13){const keeper=players.find(o=>o.keeper&&o.team!==team),kx=keeper?.x??0;const side=Math.abs(kx)>.55?-Math.sign(kx):Math.sign(p.x)||1;cmd={...cmd,action:'shot',aim:tv(side*(field.goal-1.50+Math.sin(now*.91+p.i)*.54)-p.x,attack*(field.z+.6)-p.z),power:.62+.13*Math.sin(now*1.6+p.i)};s.actionAt=now+.52;}
        else if(ready&&(near<4.4||elapsed>1.7||g.requestUntil>now)){
          const last=g.lastPass;
          const candidates=live.filter(o=>o!==p&&td(o,p)>5.0&&td(o,p)<21&&(attack*(o.z-p.z)>3||o.human&&g.requestUntil>now)&&!(last&&last.from===o.i&&last.to===p.i&&now-last.at<3.6));
          const open=candidates.find(o=>foes.every(f=>td(f,o)>3.2&&tacticsLaneDistance(f,p,o)>1.65));
          if(open){cmd={...cmd,action:'pass',receiver:open.i};s.actionAt=now+.64;}
          else if(near<1.6&&elapsed>1){cmd={...cmd,action:'feint',aim:tv(Math.sign(target.x-p.x)||1,attack*.36)};s.actionAt=now+1.55;}
        }
        plans.set(p.i,cmd);continue;
      }
      if(owner?.team===team){
        const lane=(p.i%2?1:-1)*(field.x*.6);
        plans.set(p.i,{role:'support',target:tv(tc(lane+owner.x*.2,-field.x+2,field.x-2),tc(owner.z+attack*7,-field.z+5,field.z-5)),speed:6.4,stop:1.55});continue;
      }
      if(p.i===s.press[team]){
        const target=owner?tv(tc(owner.x+tk(owner.vx)*.16,-field.x+.9,field.x-.9),tc(owner.z+tk(owner.vz)*.16-attack*.45,-field.z+.8,field.z-.8)):point;
        const cmd={role:'press',target,speed:owner?7.04:7.45,stop:owner?.team!==team&&owner?.guard>0?1.95:.57};
        const duel=g.lastDuel, rematch=duel&&duel.loser===p.i&&duel.winner===owner?.i&&now-duel.at<2.22;
        if(owner&&!rematch&&now-s.since>.56&&!(owner.guard>0)&&!(owner.feintLeft>0)&&!(p.cd>0)&&td(p,owner)<2.05){cmd.action='tackle';cmd.aim=tv(owner.x-p.x,owner.z-p.z);cmd.slide=td(p,owner)>1.58&&((Math.floor(now*1.6)+p.i)%4===0);}
        plans.set(p.i,cmd);continue;
      }
      const lane=(p.i%2?1:-1)*field.x*.34;
      plans.set(p.i,{role:'cover',target:tv(tc(b.x*.45+lane,-field.x+2,field.x-2),tc(b.z-attack*8,-field.z+4,field.z-4)),speed:5.82,stop:1.5});
    }
  }
  return plans;
}
function tacticsLaneDistance(f,a,b){const x=b.x-a.x,z=b.z-a.z;const t=tc(((f.x-a.x)*x+(f.z-a.z)*z)/(x*x+z*z||1),0,1);return Math.hypot(f.x-a.x-t*x,f.z-a.z-t*z);}
