export const WINTER_BULBS = ['#ffc86e','#ff595f','#72e9b0','#77caff','#ffa2da'];
export const ROOF_SNOW = ['#dbe9f0','#d3e2ef','#e1e9ed','#d5e6f4'];

export function snowRoofColor(x,z) {
  return ROOF_SNOW[Math.abs(Math.round(x*11+z*19))%ROOF_SNOW.length];
}

const WINDOW_LIGHT = [
  ['#ffe2ac','#e9bb80','#e3a766','#b77a48'],
  ['#ffddd9','#dbafa8','#db989d','#aa6e78'],
  ['#e1efd1','#b4c6a9','#a8c493','#7b9978'],
  ['#dcebf7','#b2c4dc','#9ab8d9','#7590b1'],
  ['#ffe7ca','#ddbaa3','#dab08a','#ae805f']
];

export function paintWindowGarland(base,glow,x,y,w,h,phase=0) {
  const [glassTop,glassBottom,lightTop,lightBottom]=WINDOW_LIGHT[phase%WINDOW_LIGHT.length];
  for(const [ctx,top,bottom] of [[base,glassTop,glassBottom],[glow,lightTop,lightBottom]]){
    const tint=ctx.createLinearGradient(x,y,x,y+h);
    tint.addColorStop(0,top);tint.addColorStop(1,bottom);
    ctx.fillStyle=tint;ctx.fillRect(x,y,w,h);
  }
}

export function streetGarlands(edges,nx,nz,center,ground,blocked,put,{cap=32}={}) {
  const candidates=[],flicker=WINTER_BULBS.length;
  for(let i=0;i<edges.length;i++){
    const e=edges[i];
    if(e.w<8 || e.len<30)continue;
    const ax=nx[e.u],az=nz[e.u],bx=nx[e.v],bz=nz[e.v],dx=(bx-ax)/e.len,dz=(bz-az)/e.len;
    for(const t of e.len>100?[.27,.70]:[.5]){
      const x=ax+(bx-ax)*t,z=az+(bz-az)*t,d=Math.hypot(x-center.x,z-center.z);
      const hash=Math.abs(Math.sin(i*71.36+t*114.5)*13491.43)%1;
      if(d<1000 || hash<.17)candidates.push({i,e,x,z,dx,dz,d,hash,priority:d<190?-10000+d:d<550?-1000+hash*800:hash*2300});
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority);
  const selected=[],districts=new Map();
  for(const a of candidates){
    if(selected.length>=cap)break;
    const key=Math.floor(a.x/190)+':'+Math.floor(a.z/190),count=districts.get(key)||0;
    if(count>=3 || selected.some(b=>Math.hypot(b.x-a.x,b.z-a.z)<49))continue;
    const half=a.e.w/2+1.6,x0=a.x-a.dz*half,x1=a.x+a.dz*half,z0=a.z+a.dx*half,z1=a.z-a.dx*half;
    const g0=ground(x0,z0),g1=ground(x1,z1);
    if(Math.min(g0,g1)<.7||Math.abs(g0-g1)>2.6||blocked(x0,z0,.7)||blocked(x1,z1,.7))continue;
    const h=Math.max(g0,g1,ground(a.x,a.z))+6.7;
    put('pole',x0,(g0+h)/2,z0,.13,h-g0,.13,'#343441');
    put('pole',x1,(g1+h)/2,z1,.13,h-g1,.13,'#343441');
    let prev=null;
    for(let i=0;i<=12;i++){
      const t=i/12,p=[x0+(x1-x0)*t,h-Math.sin(Math.PI*t)*1.12,z0+(z1-z0)*t];
      if(prev)put('wire',...prev,...p,'#2f3445');
      if(i%2===1){
        const c=WINTER_BULBS[(i+a.i)%flicker];
        put('bulb',p[0],p[1]-.12,p[2],.24,.31,.24,c);
      }else if(i>0&&i<12){
        put('bulb',p[0],p[1]-.08,p[2],.13,.18,.13,'#ffecb3');
      }
      prev=p;
    }
    selected.push(a);districts.set(key,count+1);
  }
  return selected.length;
}

export function snowDrifts(edges,nx,nz,ground,clear,put,{cap=100}={}) {
  const hash=n=>(Math.imul(n^0x7fa8f091,0x45d9f3b)>>>0)/4294967296;
  const candidates=[],cells=new Map();
  for(let i=0;i<edges.length;i++){
    const e=edges[i],r=hash(i+1);
    if(e.len<20||r>.62)continue;
    const dx=(nx[e.v]-nx[e.u])/e.len,dz=(nz[e.v]-nz[e.u])/e.len;
    const side=hash(i+7)<.5?-1:1,dist=e.w/2+2.8+3.8*hash(i+41),t=.23+.54*hash(i+19);
    const x=nx[e.u]+(nx[e.v]-nx[e.u])*t-dz*dist*side,z=nz[e.u]+(nz[e.v]-nz[e.u])*t+dx*dist*side;
    candidates.push({x,z,dx,dz,key:Math.floor(x/100)+':'+Math.floor(z/100),i,r});
  }
  candidates.sort((a,b)=>a.r-b.r);
  let count=0;
  for(const a of candidates){
    if(count>=cap)break;
    if((cells.get(a.key)||0)>=2 || !clear(a.x,a.z,2.1))continue;
    const land=ground(a.x,a.z),angle=Math.atan2(-a.dz,a.dx);
    if(land<.7 || Math.abs(ground(a.x+a.dx*1.6,a.z+a.dz*1.6)-land)>.52 ||
      Math.abs(ground(a.x-a.dx*1.6,a.z-a.dz*1.6)-land)>.52)continue;
    const size=.6+.48*hash(a.i+29);
    for(const [offset,w,h,d] of [[-.64,2.75,.9,1.48],[.64,2.25,.68,1.35]]){
      const x=a.x+a.dx*offset,z=a.z+a.dz*offset,y=ground(x,z);
      put(x,y+h*size*.14,z,angle,w*size,h*size,d*size,snowRoofColor(x,z));
    }
    cells.set(a.key,(cells.get(a.key)||0)+1);count++;
  }
  return count;
}


export function cityTreeSites(edges,nx,nz,center,ground,clear,{cap=28}={}) {
  const options=[],sites=[],districts=new Map();
  for(let i=0;i<edges.length;i++){
    const e=edges[i];
    if(e.len<27 || e.w<5)continue;
    const ax=nx[e.u],az=nz[e.u],dx=(nx[e.v]-ax)/e.len,dz=(nz[e.v]-az)/e.len;
    for(const side of [-1,1]){
      const seed=i*2+(side===1?1:0),r=(Math.imul(seed+31,0x9e3779b1)>>>0)/4294967296;
      const t=.28+.44*r, offset=e.w*.5+4.4+r*2.7;
      const x=ax+dx*e.len*t-dz*offset*side,z=az+dz*e.len*t+dx*offset*side;
      const d=Math.hypot(x-center.x,z-center.z), key=Math.floor(x/150)+':'+Math.floor(z/150);
      if(d<1450)options.push({x,z,dx,dz,key,r,d,score:r+(d<220?-1:d<550?0:.65)});
    }
  }
  options.sort((a,b)=>a.score-b.score);
  for(const a of options){
    if(sites.length>=cap)break;
    const count=districts.get(a.key)||0;
    if(count>=2 || sites.some(p=>Math.hypot(p.x-a.x,p.z-a.z)<47) || !clear(a.x,a.z,2.25))continue;
    const {x,z,dx,dz,r}=a,y=ground(x,z);
    if(y<.75 || [[dx,dz],[-dx,-dz],[-dz,dx],[dz,-dx]].some(([u,v])=>Math.abs(ground(x+u*1.6,z+v*1.6)-y)>.58))continue;
    const size=.79+.35*r+(a.d<230?.12:0);
    sites.push({x,y,z,size,angle:r*Math.PI*2});
    districts.set(a.key,count+1);
  }
  return sites;
}
