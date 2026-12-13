import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ROOF_SNOW,snowRoofColor,paintWindowGarland,streetGarlands,snowDrifts,cityTreeSites} from '../js/gta-winter-city.mjs';

test('snow shades are deterministic over the city grid',()=>{
  const vals=Array.from({length:48},(_,i)=>snowRoofColor(i,i*.73));
  assert(vals.every(c=>ROOF_SNOW.includes(c)));
  assert(new Set(vals).size>1);
  assert.equal(snowRoofColor(-312.5,102),snowRoofColor(-312.5,102));
});

test('window glass uses one whole-pane wash with different colors per phase',()=>{
  function paint(phase){
    const fills=[];
    const painter=()=>({
      createLinearGradient(...axis){return {axis,stops:[],addColorStop(...v){this.stops.push(v);}};},
      fillRect(...box){fills.push({box,axis:this.fillStyle.axis,stops:this.fillStyle.stops});}
    });
    paintWindowGarland(painter(),painter(),4,5,16,14,phase);
    return fills;
  }
  const fills=paint(2);
  assert.equal(fills.length,2);
  for(const {box,axis,stops} of fills){
    assert.deepEqual(box,[4,5,16,14]);
    assert.deepEqual(axis,[4,5,4,19]);
    assert.deepEqual(stops.map(([offset])=>offset),[0,1]);
  }
  assert.notDeepEqual(fills,paint(1));
  assert.deepEqual(fills,paint(7));
});

test('street spans are bounded and prioritize the main square',()=>{
  const n=40,x=[],z=[],es=[];
  for(let i=0;i<n;i++){x.push(0,40);z.push(i*65,i*65);es.push({u:i*2,v:i*2+1,w:12,len:40});}
  const out=[],c=streetGarlands(es,x,z,{x:20,z:0},()=>10,()=>false,(...v)=>out.push(v),{cap:4});
  assert.equal(c,4);
  assert.equal(out.filter(v=>v[0]==='pole').length,8);
  assert(out.filter(v=>v[0]==='bulb').every(v=>v[2]>15));
  assert(out.some(v=>v[0]==='pole'&&Math.abs(v[3])<10));
  assert.equal(streetGarlands(es,x,z,{x:20,z:0},()=>0,()=>false,()=>{}),0);
  assert.equal(streetGarlands(es,x,z,{x:20,z:0},()=>10,()=>true,()=>{}),0);
});

test('snow piles are deterministic, capped and never added to blocked or wet areas',()=>{
  const es=[],x=[],z=[],out=[];
  for(let i=0;i<90;i++){es.push({u:i*2,v:i*2+1,w:12,len:60});x.push(0,60);z.push(i*30,i*30);}
  const generate=(ground,clear,target)=>snowDrifts(es,x,z,ground,clear,(...args)=>target.push(args),{cap:8});
  assert.equal(generate(()=>10,(_x,z,pad)=>z>300&&pad>=2,out),8);
  assert.equal(out.length,16);
  assert(out.every(([,y,z])=>z>299&&y>10));
  const later=[];
  generate(()=>10,(_x,z,pad)=>z>300&&pad>=2,later);
  assert.deepEqual(out,later);
  assert.equal(generate(()=>0,()=>true,[]),0);
  assert.equal(generate(()=>10,()=>false,[]),0);
});


test('decorated trees are spread out, repeatable and avoid blocked or wet land',()=>{
  const edges=[],x=[],z=[];
  for(let i=0;i<40;i++){x.push(0,55);z.push(i*45,i*45);edges.push({u:i*2,v:i*2+1,w:12,len:55});}
  const fixtures=[edges,x,z,{x:24,z:120}];
  const clear=(x,z,pad)=>z>80 && pad>=2;
  const sites=cityTreeSites(...fixtures,()=>10,clear,{cap:12});
  assert.equal(sites.length,12);
  assert(sites.every(p=>clear(p.x,p.z,2.25)&&p.y===10&&p.size>.75&&p.size<1.28));
  assert(sites.every((p,i)=>sites.slice(0,i).every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=47)));
  assert.deepEqual(sites,cityTreeSites(...fixtures,()=>10,clear,{cap:12}));
  assert.deepEqual([],cityTreeSites(...fixtures,()=>0,clear));
  assert.deepEqual([],cityTreeSites(...fixtures,()=>10,()=>false));
});
