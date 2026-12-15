import {ARENA} from './ArenaPhysics.js?v=1';

export const abilities={
  invoker:[
    ['Tornado',8,'Вихрь подбрасывает мяч на 2,6 м.','M3 5Q12 0 21 5Q15 10 5 8M5 11Q14 14 19 9M7 15L16 14 10 21'],
    ['Sun Strike',10,'Через 0,6 с выбивает мяч в радиусе 2 м.','M12 1V16M8 3L10 15M16 3L14 15M7 12L2 18 12 22 22 18 17 12']
  ],
  antimage:[
    ['Blink',7,'Переносит на 7 м по движению или взгляду.','M3 4L10 12 3 20M12 4L20 12 12 20'],
    ['Counterspell',9,'Щит на 1,5 с отражает мяч со скоростью ×1,3.','M12 2L21 6 19 16 12 22 5 16 3 6ZM8 12L12 8 16 12M12 8V17']
  ],
  pudge:[
    ['Meat Hook',9,'Цепь притягивает мяч с расстояния до 12 м.','M13 2L17 6 13 10 9 6ZM13 10V16A5 5 0 1 1 3 16L5 12 8 16'],
    ['Rot',8,'3 с усиливает подкат и тормозит мяч в радиусе 3 м.','M5 18A4 4 0 0 1 5 10A7 7 0 0 1 19 10A4 4 0 0 1 19 18ZM9 14V11M15 14V11']
  ],
  earthshaker:[
    ['Fissure',12,'Стена 5 × 2,2 м отражает мяч 3 с.','M2 20V10L7 8V20ZM9 20V5L14 2V20ZM16 20V9L22 12V20Z'],
    ['Enchant Totem',8,'4 с на удар или прыжок. Радиус +40%, сила ×1,5.','M6 3H18V17H6ZM12 17V23M6 7L12 12 18 7']
  ]
};
export const ultimates={
  invoker:['Chaos Meteor','Метеор падает впереди и толкает мяч на ходу 3 с.'],
  antimage:['Mana Void','Ударная волна в радиусе 6 м отправляет мяч по взгляду.'],
  pudge:['Dismember','Притягивает мяч с 4 м на 4 с. Следующий удар ×1,5.'],
  earthshaker:['Echo Slam','Останавливает мяч в радиусе 6 м и подбрасывает под вынос.']
};
export function award(g,value){
  if(g.ultimate>=100)return;
  g.ultimate=Math.min(100,g.ultimate+value);
  if(g.ultimate===100)g.events.push({type:'ultimateReady'});
}
export function ultimate(g,aim){
  const p=g.players[0],b=g.ball,name=ultimates[g.heroId??'invoker']?.[0];
  if(!name||g.over||g.freeze>0||p.down>0||g.ultimate<100||g.effects[name])return false;
  g.ultimate=0;
  const a=g.effects[name]={name,x:p.x,z:p.z,dx:aim.x,dz:aim.z,t:0};
  if(name==='Chaos Meteor'){a.x+=aim.x*2;a.z+=aim.z*2;}
  if(dist(p,b)<=6&&(name==='Mana Void'||name==='Echo Slam')){
    const slam=name==='Echo Slam';
    if(slam&&b.last?.team===1&&b.vz>2)award(g,25);
    Object.assign(b,{owner:null,onTarget:false,last:p,free:.32,ballSpin:null,spin:0,spinY:0,power:slam?0:1,
      vx:slam?0:aim.x*38,vz:slam?0:aim.z*38,vy:slam?6.7:0});
    if(slam){
      b.x=clamp(p.x+aim.x*.86,16.68);b.z=clamp(p.z+aim.z*.86,26.68);b.y=.33;
    }
  }
  g.events.push({type:'ultimate',name});
  return true;
}
const clamp=(x,r)=>Math.min(r,Math.max(-r,x));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function cast(g,key,aim,move,target,field){
  const p=g.players[0],skill=abilities[g.heroId]?.[key];
  if(!skill||g.over||g.freeze>0||p.down>0||g.cooldowns[key]>g.clock+1e-8)return false;
  const [name,cd]=skill;
  const a={name,x:p.x,z:p.z,dx:aim.x,dz:aim.z,t:0};
  if(name==='Blink'){
    if(p.aerial)return false;
    const v=Math.hypot(move.x,move.z);
    const x=v>.1?move.x/v:aim.x,z=v>.1?move.z/v:aim.z;
    p.x=clamp(p.x+x*7,field.x-.52);p.z=clamp(p.z+z*7,field.z-.38);
    a.endX=p.x;a.endZ=p.z;p.intercept=p.effect=null;
    if(g.ball.owner===p){g.ball.x=p.x;g.ball.z=p.z;}
  }
  if(name==='Sun Strike'){
    a.x=clamp(target.x,field.x);a.z=clamp(target.z,field.z);
  }
  if(name==='Fissure'){
    a.x=clamp(p.x+aim.x*3,field.x-2.5*Math.abs(aim.z)-.2);
    a.z=clamp(p.z+aim.z*3,field.z-2.5*Math.abs(aim.x)-.2);
    a.yaw=Math.atan2(aim.x,aim.z);
  }
  g.cooldowns[key]=g.clock+cd;
  g.effects[name]=a;
  return true;
}

export function updateAbilities(g,dt,physics,field,control,aim){
  const p=g.players[0],b=g.ball,f=g.effects;
  function launch(x,y,z,power=0,spin=null){
    Object.assign(b,{owner:null,onTarget:false,last:p,free:.24,vx:x,vy:y,vz:z,power,spin:0,spinY:0,ballSpin:spin});
  }
  for(const a of Object.values(f)){
    a.t+=dt;
    const t=a.t+1e-8;
    switch(a.name){
      case 'Chaos Meteor':
        if(t>=.55){
          const travel=11*(Math.max(0,a.t-.55)-Math.max(0,a.t-dt-.55));
          a.x+=a.dx*travel;a.z+=a.dz*travel;
          if(!a.hit&&Math.hypot(a.x-b.x,a.z-b.z,1-b.y)<1.55){
            launch(a.dx*51,4,a.dz*51,1);a.hit=true;
          }
        }
        if(t>=3.55)delete f[a.name];
        break;
      case 'Dismember':
        if(t>=4)delete f[a.name];
        else if(dist(p,b)<=4&&b.y<3.8&&b.owner!==p&&!(b.last===p&&b.free>0)){
          delete f['Meat Hook'];
          control(g,p);
          b.x=p.x+p.fx*.85;b.z=p.z+p.fz*.85;
        }
        break;
      case 'Echo Slam':
      case 'Mana Void':
        if(t>=.65)delete f[a.name];
        break;
      case 'Tornado':
        a.x+=a.dx*dt*14;a.z+=a.dz*dt*14;
        if(!a.hit&&dist(a,b)<1.24&&b.y<=2.9){
          a.hit=true;
          launch(0,Math.sqrt(2*ARENA.gravity*Math.max(0,2.6-b.y))+.025,0,0,{x:0,y:19,z:0});
          b.free=.18;
        }
        if(t>=1.5||Math.abs(a.x)>field.x||Math.abs(a.z)>field.z)delete f[a.name];
        break;
      case 'Sun Strike':
        if(t>=.6&&!a.fired){
          a.fired=true;
          if(dist(a,b)<=2)launch(a.dx*39,3.6,a.dz*39,1);
        }
        if(t>=.96)delete f[a.name];
        break;
      case 'Blink':
        if(t>=.43)delete f[a.name];
        break;
      case 'Counterspell':{
        const inside=Math.hypot(p.x-b.x,p.z-b.z,b.y-.95)<1.87;
        if(inside&&!a.inside&&b.owner!==p){
          const speed=Math.hypot(b.vx,b.vy,b.vz)*1.3;
          if(speed>.01)launch(aim.x*speed,0,aim.z*speed,.85);
        }
        a.inside=inside;
        if(t>=1.5)delete f[a.name];
        break;
      }
      case 'Meat Hook':{
        if(!a.returning){
          const step=Math.min(24*dt,12-(a.distance||0));
          a.distance=(a.distance||0)+step;
          a.x+=a.dx*step;a.z+=a.dz*step;
          a.caught=physics.hookTouches(a,b);
          a.returning=a.caught||a.distance>=12||Math.abs(a.x)>=field.x||Math.abs(a.z)>=field.z;
        }
        if(a.returning){
          const d=dist(a,p),k=Math.min(1,dt*26/(d||1));
          a.x+=(p.x-a.x)*k;a.z+=(p.z-a.z)*k;
          if(a.caught){
            launch(0,0,0);
            Object.assign(b,{x:a.x,z:a.z,y:field.ball});
          }
          if(d<1||t>2){
            if(a.caught&&d<1)control(g,p);
            delete f[a.name];
          }
        }
        break;
      }
      case 'Rot':
        if(!b.owner&&dist(p,b)<3&&b.y<=field.ball+.09){
          const drag=Math.exp(-3*dt);b.vx*=drag;b.vz*=drag;
        }
        if(t>=3)delete f[a.name];
        break;
      case 'Fissure':
        if(t>=3)delete f[a.name];
        break;
      case 'Enchant Totem':
        if(t>=4)delete f[a.name];
        break;
    }
  }
  physics.barrier(f.Fissure);
}
export const charged=g=>!!g.effects?.['Enchant Totem'];
export const reachBonus=g=>charged(g)?1.4:1;
export function consume(g){delete g.effects['Enchant Totem'];}
