import * as T from './vendor/three.module.min.js';
import {abilities} from './HeroAbilitySystem.js?v=2026121604';

export function abilityVisuals(scene){
  const nodes=new Map();
  const axis=new T.Vector3(0,1,0),vector=new T.Vector3();
  function build(name){
    const group=new T.Group();
    scene.add(group);
    const mesh=(geo,color,alpha=1)=>{
      const material=alpha===1?new T.MeshStandardMaterial({color,roughness:.85}):
        new T.MeshBasicMaterial({color,transparent:true,opacity:alpha,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
      const o=new T.Mesh(geo,material);
      group.add(o);return o;
    };
    const ring=(r,c)=>{const o=mesh(new T.TorusGeometry(r,.035,6,48),c,.9);o.rotation.x=Math.PI/2;return o;};
    const cylinder=(r,h,c,a)=>mesh(new T.CylinderGeometry(r,r,h,24),c,a);
    if(name==='Fissure'){
      const noise=i=>.5+.5*Math.sin(i*123.67+Math.sin(i*3.7)*23);
      const pixels=new Uint8Array(128*128);
      for(let i=0;i<pixels.length;i++){
        const x=i%128,y=i>>7;
        const vein=Math.sin(.29*x+.47*y+Math.sin(.33*y)*2+noise(i)*.9);
        pixels[i]=50+noise(i)*65+Math.abs(vein)*105;
      }
      const stone=new T.DataTexture(pixels,128,128,T.RedFormat);
      stone.magFilter=T.LinearFilter;stone.minFilter=T.LinearMipmapLinearFilter;
      stone.generateMipmaps=true;stone.needsUpdate=true;
      function basalt(i,x,y,z,w,h,d){
        const geo=new T.IcosahedronGeometry(1,1),v=geo.attributes.position;
        const colors=[];
        for(let j=0;j<v.count;j++){
          const a=v.getX(j),b=v.getY(j),c=v.getZ(j);
          const r=.8+.26*noise(a*4+b*7+c*5+i);
          const edge=n=>Math.sign(n)*Math.pow(Math.abs(n),.54);
          v.setXYZ(j,edge(a)*r,edge(b)*(.93+.10*r),edge(c)*r);
          const heat=Math.max(0,-b)*.38;
          colors.push(.14+heat,.11+heat*.23,.12+heat*.04);
        }
        geo.computeVertexNormals();
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        const rock=mesh(geo,0xffffff);
        rock.material.vertexColors=true;rock.material.flatShading=true;
        rock.material.bumpMap=stone;rock.material.bumpScale=.045;
        rock.material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            float grain=texture2D(bumpMap,vBumpMapUv).r;
            diffuseColor.rgb*=.26+grain*.94;
          `);
        };
        rock.position.set(x,y,z);rock.scale.set(w,h,d);
        rock.rotation.set(.19*noise(i),i*3.11,(noise(i+2)-.5)*.38);
        rock.castShadow=rock.receiveShadow=true;
      }
      for(let i=0;i<11;i++){
        const x=(i-5)*.45,h=.82+.32*noise(i);
        basalt(i,x,h-.04,0,.36,h,.39);
        for(const side of [-1,1]){
          basalt(i+12,x,.19,side*.34,.32,.23+noise(i)*.26,.26);
          const seam=mesh(new T.OctahedronGeometry(1),0xff6811,.92);
          seam.position.set(x+.19,h*.81,side*.29);
          seam.scale.set(.047,h*.84,.073);seam.rotation.z=(noise(i)-.5)*.35;
        }
      }
      const core=mesh(new T.BoxGeometry(4.94,1.45,.34),0x361400);
      core.material.emissive.setHex(0xff4304);core.material.emissiveIntensity=2;core.position.y=.72;
      for(let i=0;i<38;i++)mesh(new T.OctahedronGeometry(.024),0xff941e,.92);
    }else if(name==='Chaos Meteor'){
      const sphere=mesh(new T.IcosahedronGeometry(1.05,2),0x381312);
      sphere.material.flatShading=true;sphere.material.emissive.setHex(0xbb2300);
      mesh(new T.IcosahedronGeometry(1.08,1),0xff9922,.84).material.wireframe=true;
      for(let i=0;i<28;i++)mesh(new T.IcosahedronGeometry(.24,1),i%3?0xff3405:0xff9816,.32);
    }else if(name==='Mana Void'||name==='Echo Slam'){
      for(let i=0;i<5;i++)ring(1,name==='Mana Void'?0xb965ff:0xffab31);
      mesh(new T.SphereGeometry(1,32,12),name==='Mana Void'?0x992aff:0xff741a,.28);
    }else if(name==='Dismember'){
      ring(4,0xff2639);
      for(let i=0;i<17;i++)mesh(new T.OctahedronGeometry(.09),0xff1234,.9);
    }else if(name==='Tornado'){
      mesh(new T.CylinderGeometry(1.13,.32,3,32,1,true),0x88dfff,.19).position.y=1.5;
      const points=Array.from({length:90},(_,i)=>{
        const a=i*.32,r=.3+i*.01;return new T.Vector3(Math.cos(a)*r,i/30,Math.sin(a)*r);
      });
      mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),100,.04,5),0xbbeeff,.85);
    }else if(name==='Sun Strike'){
      ring(2,0xffad16);ring(1,0xffde77);
      for(const r of [.23,1.15,2])cylinder(r,18,0xffb325,r<1?.98:.19).position.y=9;
    }else if(name==='Counterspell'){
      mesh(new T.SphereGeometry(1.55,32,20),0x952cff,.18);
      for(let i=0;i<3;i++)ring(1.55,0xc69aff).rotation.y=i*1.05;
    }else if(name==='Meat Hook'){
      cylinder(.032,1,0xe2e8ff,.95);
      mesh(new T.TorusGeometry(.26,.075,8,24,4.6),0xff6333,.97);
      for(let i=0;i<23;i++)mesh(new T.TorusGeometry(.067,.019,5,9),0xdddddd);
    }else if(name==='Enchant Totem'){
      ring(1.15,0xff9317);ring(.98,0xffdb47);
      for(let i=0;i<9;i++)cylinder(.045,.62,0xffa328,.75).position.set(Math.sin(i*2.1),.55,Math.cos(i*2.1));
    }else{
      const blink=name==='Blink';
      const geometry=new T.IcosahedronGeometry(blink?.065:.54,1);
      for(let i=0;i<36;i++)mesh(geometry,blink?0xb15cff:0x84fb24,blink?.9:.09);
      if(!blink)ring(3,0x96ff28);
    }
    nodes.set(name,group);
    return group;
  }
  return g=>{
    for(const node of nodes.values())node.visible=false;
    if(document.documentElement.matches('.serious,.fx-muted'))return;
    const p=g.players[0];
    for(const a of Object.values(g.effects)){
      const n=nodes.get(a.name)??build(a.name),t=a.t;
      n.visible=true;n.position.set(a.x,.06,a.z);
      if(a.name==='Fissure'){
        n.rotation.y=a.yaw;
        n.scale.y=Math.min(1,t*8,(3-t)*9);
        n.children.slice(-38).forEach((o,i)=>o.position.set(Math.sin(i*4)*2.4,(t+i*.37)%2.6,Math.cos(i*7)*.48));
      }
      if(a.name==='Chaos Meteor'){
        n.position.y=1+12*Math.max(0,1-(t/.55)**2);
        n.rotation.y=Math.atan2(a.dx,a.dz);
        n.children.forEach((o,i)=>{
          if(i<2){o.rotation.x=t*10;return;}
          const k=(t*3+i*.13)%1;
          o.position.set(Math.sin(i*7)*(.95-k*.55),k*(t<.55?5:2.7),t<.55?Math.cos(i)*.7:-k*4);
          o.scale.set(1-k,1.65*(1-k),1.3*(1-k));
        });
      }
      if(a.name==='Mana Void'||a.name==='Echo Slam'){
        n.children.forEach((o,i)=>{
          const k=Math.max(0,Math.min(1,t/.65-i*.045)),r=6*Math.sqrt(k);
          o.scale.set(r,i===5?r*.29:r,r);
          o.material.opacity=(i===5?.31:1)*(1-k);
        });
      }
      if(a.name==='Dismember'){
        n.position.set(p.x,.09,p.z);n.rotation.y=t*5;
        n.children.forEach((o,i)=>{if(i)o.position.set(Math.sin(i*2.4)*.88,(t*2+i*.27)%2,Math.cos(i*2.4)*.88);});
      }
      if(a.name==='Tornado')n.rotation.y=-t*14;
      if(a.name==='Sun Strike')n.children.forEach((o,i)=>{
        if(i>=2){o.visible=a.fired===true;o.material.opacity=(i===2?1:.22)*Math.max(0,(.96-t)/.36);}
        if(i===1)o.scale.setScalar(Math.max(.1,2-t*3));
      });
      if(a.name==='Blink')n.children.forEach((o,i)=>{
        const k=i/36;
        o.position.set(k*(a.endX-a.x)+Math.sin(i*4)*t,.2+i%7*.23+t,k*(a.endZ-a.z)+Math.cos(i)*t);
        o.scale.setScalar(Math.max(0,1-t/.43)*1.8);
      });
      if(a.name==='Meat Hook'){
        const [line,hook,...links]=n.children;
        n.position.y=.56;
        vector.set(p.x-a.x,.37,p.z-a.z);
        const length=vector.length();
        line.position.copy(vector).multiplyScalar(.5);line.scale.y=length;
        line.quaternion.setFromUnitVectors(axis,vector.normalize());
        hook.rotation.y=Math.atan2(a.dx,a.dz);
        links.forEach((o,i)=>{o.position.copy(vector).multiplyScalar(i*length/23);o.quaternion.copy(line.quaternion);o.rotateY(i%2*1.57);});
      }
      if(['Counterspell','Rot','Enchant Totem'].includes(a.name)){
        n.position.set(p.x,a.name==='Counterspell'?.95:.09,p.z);n.rotation.y=t*2.2;
        if(a.name==='Rot')n.children.slice(0,36).forEach((o,i)=>{
          const r=.7+i%6*.39;o.position.set(Math.sin(i*2.4)*r,.45+.43*Math.sin(i+t*4),Math.cos(i*2.4)*r);
        });
      }
    }
  };
}

export function abilityHud(root,cast){
  let hero;
  return g=>{
    const list=abilities[g.heroId];
    root.hidden=!list;
    if(!list)return;
    if(hero!==g.heroId){
      hero=g.heroId;
      root.innerHTML=list.map(([name,cd,desc,d],i)=>`<button aria-label="${name}" title="${name} · ${desc}"><b>${'QE'[i]}</b><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span></span></button>`).join('');
      Array.from(root.children).forEach((button,i)=>button.onclick=()=>cast(i));
    }
    list.forEach(([name,cd],i)=>{
      const button=root.children[i],left=Math.max(0,g.cooldowns[i]-g.clock);
      button.style.setProperty('--cd',left/cd*100+'%');
      button.classList.toggle('active',!!g.effects[name]);
      button.disabled=left>1e-8;
      button.lastElementChild.textContent=button.disabled?(Math.ceil(left*10)/10).toFixed(1):'';
    });
  };
}
