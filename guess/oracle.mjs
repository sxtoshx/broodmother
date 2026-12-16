export function createOracle(){
  const root=document.getElementById('riddle'),canvas=root.querySelector('.firmament');
  const ctx=canvas.getContext('2d'),seer=root.querySelector('.seer');
  const stars=Array.from({length:94},()=>[Math.random(),Math.random(),Math.random()]);
  let frame=0,visible=false,w,h,x,y,radius,accent,phase=0,outcome=0,last=0;
  let target=0,turn=0;
  function fit(){
    const rect=canvas.getBoundingClientRect(),hood=seer.getBoundingClientRect();
    const dpr=Math.min(devicePixelRatio,2);
    w=rect.width;h=rect.height;
    x=hood.left-rect.left+hood.width*.54;
    y=hood.top-rect.top+hood.width*.323;
    radius=hood.width*.358;
    canvas.width=w*dpr;canvas.height=h*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    accent=getComputedStyle(root).getPropertyValue('--aura').trim();
  }
  function draw(now){
    const dt=Math.min(.06,(now-last)/1000);
    last=now;
    phase+=dt;
    outcome*=Math.exp(-dt*2);
    turn+=(target-turn)*(1-Math.exp(-dt*6));
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(x,y);
    ctx.strokeStyle=ctx.fillStyle=outcome<-.08?'#ff643e':accent;
    ctx.lineWidth=.85;
    ctx.rotate(phase*.039+turn);
    for(const dir of [-1,1]){
      ctx.save();
      ctx.scale(dir,1);
      ctx.globalAlpha=.5;
      ctx.beginPath();
      ctx.arc(0,0,radius,-1.43,.57);
      ctx.stroke();
      ctx.globalAlpha=.23;
      ctx.beginPath();
      ctx.arc(0,0,radius+8,-1.14,.42);
      ctx.stroke();
      for(let j=0;j<39;j++){
        ctx.save();
        ctx.rotate(j*.051-1.42);
        ctx.translate(radius,0);
        ctx.globalAlpha=.66;
        if(j%8===0){
          ctx.beginPath();
          ctx.moveTo(-7,0);ctx.lineTo(0,-3);ctx.lineTo(7,0);ctx.lineTo(0,3);ctx.closePath();
          ctx.fill();
        }else ctx.fillRect(2,0,j%4===0?10:4,1);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle=outcome<-.08?'#ff5429':accent;
    ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=6;
    for(const [a,b,c] of stars){
      const size=.6+c*1.6;
      const t=(b+phase*(.035+c*.055))%1;
      const px=x+(a-.5)*radius*3.6+Math.sin(phase*c+b*12)*13;
      const py=h*(1-t);
      ctx.globalAlpha=Math.min(1,(.55+.41*Math.sin(phase*2+36*b))*Math.sin(t*Math.PI)+Math.abs(outcome)*.62);
      ctx.fillRect(px,py,size,size);
    }
    ctx.restore();
    frame=requestAnimationFrame(draw);
  }
  function sync(){
    if(!visible||document.hidden||!window.BroodMotion.enabled()){
      cancelAnimationFrame(frame);
      frame=0;
    }else if(!frame)frame=requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas);
  new ResizeObserver(fit).observe(canvas);
  new MutationObserver(fit).observe(root,{attributes:true,attributeFilter:['data-mode']});
  document.addEventListener('visibilitychange',sync);
  addEventListener('bm:fx-change',sync);
  addEventListener('storage',sync);
  fit();
  function dust(el,amount){
    const box=el.getBoundingClientRect();
    if(!box.width||box.top>innerHeight||box.bottom<0)return;
    const field=document.createElement('canvas');
    const width=field.width=box.width+80,height=field.height=Math.min(300,box.height+170);
    field.style.cssText='position:absolute;pointer-events:none;left:0;top:-85px;z-index:3;width:100%;max-width:none';
    el.append(field);
    const paint=field.getContext('2d');
    const start=performance.now();
    function scatter(now){
      const t=Math.max(0,(now-start)/1050);
      if(t>=1||!el.isConnected||!window.BroodMotion.enabled()){field.remove();return}
      paint.clearRect(0,0,width,height);
      paint.fillStyle=accent;
      for(let i=0;i<amount;i++){
        const angle=i*2.399;
        const x=40+(width-80)*((i*.618)%1)+Math.cos(angle)*t*38;
        const y=height*.55+Math.sin(angle)*t*60-t*110+64*t*t;
        paint.globalAlpha=(1-t)*(.7+.3*Math.cos(angle+13*t));
        paint.fillRect(x,y,1+i%3,1+i%3);
      }
      requestAnimationFrame(scatter);
    }
    requestAnimationFrame(scatter);
  }
  return {
    turn(direction){
      target+=direction*Math.PI;
      seer.animate([{rotate:'y '+direction*34+'deg',scale:'.84',opacity:.36},{rotate:'y 0deg',scale:'1',opacity:1}],
        {duration:530,easing:'cubic-bezier(.16,1,.3,1)'});
      const quote=root.querySelector('#challenge .clue-text');
      if(quote)dust(quote.parentElement.closest('.challenge'),42);
    },
    answer(solved,mode){
      outcome=solved?1:-1;
      target+=solved?Math.PI:.22;
      const node=root.querySelector(mode==='classic'?'#guess-rows tr':'#challenge');
      node?.animate([{filter:'brightness(1)'},{filter:solved?'brightness(1.45)':'brightness(1.18) sepia(.35)'},{filter:'brightness(1)'}],{duration:500});
      if(mode==='screen')root.querySelector('.clue-screen')?.animate([{filter:'blur(3px)'},{filter:'blur(0px)'}],{duration:510});
    },
    celebrate(node){
      dust(node,84);
      node.querySelectorAll('tr,.portrait').forEach((el,i)=>el.animate([
        {opacity:0,translate:'0 14px',scale:'.92'},{opacity:1,translate:'0 0',scale:'1'}
      ],{duration:450,delay:64*i,fill:'backwards',easing:'cubic-bezier(.16,1,.3,1)'}));
    }
  };
}
