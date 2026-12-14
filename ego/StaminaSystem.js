export const STAMINA=Object.freeze({
  max:100, sprint:31, recovery:25, unlock:25, effort:8, lunge:12, exhaustedSpeed:.65
});

function set(g,value){
  g.stamina=Math.min(STAMINA.max,Math.max(0,value));
  if(Math.abs(g.stamina-STAMINA.unlock)<1e-8)g.stamina=STAMINA.unlock;
  const tired=g.stamina===0 || (g.isExhausted && g.stamina<STAMINA.unlock);
  if(tired===g.isExhausted)return;
  g.isExhausted=g.players[0].isExhausted=tired;
  if(tired){
    g.burst=g.effort=0;
    g.chargeEffort=false;
    g.players[0].intercept=null;
  }
  g.events.push({type:tired?'exhausted':'recovered'});
}
export function spend(g,cost){
  if(g.isExhausted||g.stamina<cost)return false;
  set(g,g.stamina-cost);
  return true;
}
export function updateStamina(g,dt,wantsSprint,held=wantsSprint){
  for(const key of ['effort','burst','burstCD'])g[key]=Math.max(0,(g[key]??0)-dt);
  const sprint=wantsSprint&&!g.isExhausted;
  if(sprint&&!g.sprintHeld&&!g.burstCD&&g.stamina>STAMINA.effort){
    spend(g,STAMINA.effort);
    g.burst=.34;g.effort=.78;g.burstCD=.95;
  }
  set(g,g.stamina+dt*(sprint?-STAMINA.sprint:STAMINA.recovery));
  g.sprintHeld=held;
  return sprint&&!g.isExhausted;
}
