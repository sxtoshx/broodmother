// Local opt-in diagnostics. No network or storage.
export function frameStats(){
  const output=document.createElement('output');
  output.style.cssText='position:fixed;left:8px;top:15%;z-index:2000;color:white;background:#101522e8;font:13px monospace;white-space:pre;padding:6px;pointer-events:none';
  document.body.append(output);
  let start=0,last=0,frames=0,maxGap=0,slow=0,maxRender=0,maxCPU=0,inputs=0,mouse=0,maxInput=0,shown=0;
  function record(e){
    if(e.type==='mousemove')mouse++;else inputs++;
    maxInput=Math.max(maxInput,performance.now()-e.timeStamp);
  }
  for(const type of ['pointermove','mousemove'])document.addEventListener(type,record,{capture:true,passive:true});
  return (begin,render,end,quality)=>{
    if(!start)start=begin;
    if(last){
      const gap=begin-last;
      maxGap=Math.max(maxGap,gap);
      if(gap>100)slow++;
    }
    last=begin;frames++;
    maxRender=Math.max(maxRender,end-render);
    maxCPU=Math.max(maxCPU,render-begin);
    if(end-shown<500)return;
    shown=end;
    output.textContent=[quality+' · '+Math.round(frames*1000/(end-start))+' FPS · '+frames+' кадров',
      'Макс. интервал '+Math.round(maxGap)+' мс · >100 мс: '+slow,
      'Логика '+Math.round(maxCPU)+' мс · рендер '+Math.round(maxRender)+' мс',
      (document.pointerLockElement?'Захват':'Без захвата')+' · P '+inputs+' M '+mouse+' · задержка до '+Math.round(maxInput)+' мс'].join('\n');
  };
}
