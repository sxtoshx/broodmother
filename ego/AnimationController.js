const states={
  Idle:'Idle',Jog:'Run',Sprint:'Sprint',StrafeLeft:'Run',StrafeRight:'Run',
  ExhaustedWalk:'Run',SlideTackle:'Tackle',VolleyKick:'Kick',Dive:'Kick',
  kick:'Kick',tackle:'Tackle',feint:'Feint',fall:'Knockdown'
};
const once=new Set(['SlideTackle','VolleyKick','Dive','kick','tackle','feint','fall']);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

// Bake variants on the cloned tracks so the shared GLB remains immutable.
function variant(T,source,state){
  const clip=source.clone();
  clip.name=state;
  const side=state==='StrafeLeft'?-1:state==='StrafeRight'?1:0;
  const tired=state==='ExhaustedWalk',high=state==='VolleyKick'||state==='Dive';
  if(!side&&!tired&&!high)return clip;
  const q=new T.Quaternion(),offset=new T.Quaternion(),angles=new T.Euler();
  for(const track of clip.tracks){
    if(!track.name.endsWith('.quaternion'))continue;
    const thigh=track.name.startsWith('Thigh_'),spine=track.name==='Spine.quaternion';
    for(let i=0;i<track.times.length;i++){
      q.fromArray(track.values,i*4);
      const phase=track.times[i]/clip.duration;
      let pitch=0,roll=0;
      if(side&&thigh){
        angles.setFromQuaternion(q);
        roll=side*angles.x*.86;
        angles.x*=.24;
        q.setFromEuler(angles);
      }
      if(tired){
        q.slerp(offset.identity(),.44);
        if(spine)pitch=.29;
      }
      if(high){
        const lift=Math.sin(Math.PI*phase);
        if(spine){pitch=-.25*lift;roll=.32*lift;}
        if(track.name==='Thigh_R.quaternion')pitch=-.58*lift;
      }
      q.multiply(offset.setFromEuler(angles.set(pitch,0,roll))).normalize().toArray(track.values,i*4);
    }
  }
  return clip;
}

export class AnimationController {
  constructor(T,model,clips){
    this.T=T;
    this.mixer=new T.AnimationMixer(model);
    this.actions=new Map();
    for(const [state,name] of Object.entries(states)){
      const source=clips.find(c=>c.name===name);
      if(source)this.actions.set(state,this.mixer.clipAction(variant(T,source,state)));
    }
    this.lean=0;this.land=0;this.air=0;
    this.play('Idle');
  }
  play(state,duration){
    const next=this.actions.get(state)??this.actions.get('Idle');
    if(this.current===next&&!duration)return;
    const one=once.has(state);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(duration?next.getClip().duration/duration:1);
    next.clampWhenFinished=one;
    next.setLoop(one?this.T.LoopOnce:this.T.LoopRepeat,one?1:Infinity).play();
    if(this.current&&this.current!==next){
      // A third transition can interrupt an earlier blend.
      for(const action of this.actions.values()){
        if(action!==this.current&&action!==next&&action.isRunning())action.stop();
      }
      this.current.setEffectiveWeight(1).crossFadeTo(next,.17,false);
    }
    this.current=next;
  }
  trigger(name,duration){
    this.forced={name,duration,left:duration};
    this.play(name,duration);
  }
  update(p,pose,dt,turnRate){
    const v=Math.hypot(p.vx,p.vz),effect=p.effect;
    const lateral=p.vz*p.fx-p.vx*p.fz;
    const move=v<.52?'Idle':p.isExhausted?'ExhaustedWalk':
      Math.abs(lateral)>v*.68?(lateral>0?'StrafeRight':'StrafeLeft'):v>8.85?'Sprint':'Jog';
    if(this.forced&&(this.forced.left-=dt)<=0)this.forced=null;
    const state=p.down>0?'fall':effect?.kind==='slide'?'SlideTackle':
      ['roulette','fake','rainbow'].includes(effect?.kind)?'feint':this.forced?.name??move;
    this.play(state);
    if(!once.has(state))this.current.setEffectiveTimeScale(state==='Idle'?1:
      state==='ExhaustedWalk'?.63:clamp(v/(state==='Sprint'?10:6.6),.55,1.42));
    this.mixer.update(dt);
    const phase=effect?1-effect.left/effect.duration:0;
    const action=this.forced?.name===state?1-this.forced.left/this.forced.duration:0;
    const jump=effect?.kind==='rainbow' ? .52*Math.sin(phase*Math.PI) :
      (state==='VolleyKick'||state==='Dive') ? .32*Math.sin(action*Math.PI) : 0;
    if(this.air>0&&jump<=0)this.land=.24;
    this.air=jump;
    const squat=Math.sin(Math.PI*this.land/.24);
    this.land=Math.max(0,this.land-dt);
    this.lean+=(clamp(-turnRate*v*.004,-.36,.36)-this.lean)*(1-Math.exp(-dt*11));
    pose.scale.y=1-.085*squat;
    pose.position.y=jump;
    pose.rotation.set(.13*squat+(state==='Dive'?.76*Math.sin(action*Math.PI):0),
      effect?.kind==='roulette'?phase*Math.PI*2*effect.side:0,
      this.lean+(effect?.kind==='fake'?Math.sin(phase*Math.PI)*effect.side*.31:0));
  }
  dispose(){
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
