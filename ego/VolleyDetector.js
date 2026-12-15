import {reachBonus} from './HeroAbilitySystem.js?v=2026121604';
import {createBallPhysics,PHYSICS_STEP} from './BallPhysics.js?v=2026121604';

export const VOLLEY_HORIZONTAL_RADIUS=4.8;
export const VOLLEY_HEIGHT_RANGE=[.6,3.8];
export const PREDICTION_TIME=.85;
export const VOLLEY=Object.freeze({
  horizon:PREDICTION_TIME,minY:VOLLEY_HEIGHT_RANGE[0],maxY:VOLLEY_HEIGHT_RANGE[1],
  radius:VOLLEY_HORIZONTAL_RADIUS,effortRadius:6,trigger:3.5,
  leg:.8,buffer:.8,windup:.22
});

export const inAir=b=>!b.owner&&b.y>=VOLLEY.minY&&b.y<=VOLLEY.maxY;
export const range=(g,p)=> (p.human&&(g.effort>0||g.sprinting||g.burst>0)?VOLLEY.effortRadius:VOLLEY.radius)*(p.human?reachBonus(g):1);
const matches=(a,b)=>a&&['x','y','z','vx','vy','vz','spin','spinY'].every(k=>Math.abs(a[k]-b[k])<.001);

// Keep the preview world one prediction horizon ahead. Rebuild only after a discontinuity
// (kick, deflection, possession change), not once per player or per frame.
export class VolleyDetector {
  constructor(field){
    this.world=createBallPhysics(field);
    this.samples=[];
    this.valid=false;
  }
  dispose(){this.world.dispose();}
  scan(g,step=PHYSICS_STEP){
    if(this.wall!==g.effects?.Fissure){
      this.wall=g.effects?.Fissure;this.world.barrier(this.wall);this.valid=false;
    }
    const count=Math.round(VOLLEY.horizon/step);
    if(step!==this.step){
      this.step=step;this.valid=false;
      this.samples=Array.from({length:count+1},()=>({}));
    }
    const b=g.ball;
    g.canVolley=false;
    if(b.owner||g.freeze>0||g.over||(b.y<VOLLEY.minY&&b.vy<=0)){
      this.valid=false;
      return;
    }
    const a=this.samples;
    if(this.valid&&matches(a[1],b)){
      const tail=a.shift();
      this.world.advance(this.future,step);
      a.push(Object.assign(tail,this.future));
    }else{
      this.future={...b};
      Object.assign(a[0],b);
      for(let i=1;i<=count;i++){
        this.world.advance(this.future,step);
        Object.assign(a[i],this.future);
      }
    }
    this.valid=true;
    const p=g.players[0],r=range(g,p);
    g.canVolley=!p.aerial&&p.down<=0&&(!p.cd||p.flick)&&a.some(s=>inAir(s)&&Math.hypot(s.x-p.x,s.z-p.z)<=r);
  }
  target(g,p){
    if(!this.valid)return null;
    const b=g.ball,d=Math.hypot(b.x-p.x,b.z-p.z);
    const step=this.step,ticks=Math.round(VOLLEY.windup/step);
    const target=this.samples[ticks];
    if(!inAir(target)||b.last===p&&b.free>ticks*step)return null;
    const distance=Math.hypot(target.x-p.x,target.z-p.z);
    // Launch at 3.5 m, or lead a fast ball crossing the player before impact.
    if(d>VOLLEY.trigger*(p.human?reachBonus(g):1)){
      const crosses=(b.x-p.x)*(target.x-p.x)+(b.z-p.z)*(target.z-p.z)<=0;
      if(d>range(g,p)||!crosses)return null;
    }
    if(distance>range(g,p))return null;
    return {...target,t:ticks*step};
  }
}
