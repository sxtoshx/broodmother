const MAX_ELAPSED = 86_400_000;
const CHECKPOINT_MS = 5000;

export function elapsedValue(value) {
  return Number.isFinite(value) && value >= 0 ? Math.min(MAX_ELAPSED,Math.floor(value)) : null;
}

export function formatElapsed(value) {
  const ms=elapsedValue(value);
  if(ms===null)return 'Не замерялось';
  if(ms<1000)return '< 1 сек';
  const sec=Math.floor(ms/1000);
  const hh=Math.floor(sec/3600), mm=Math.floor(sec/60)%60, ss=sec%60;
  const pad=n=>String(n).padStart(2,'0');
  return hh ? hh+' ч '+pad(mm)+' мин '+pad(ss)+' сек' :
    mm ? mm+' мин '+pad(ss)+' сек' : ss+' сек';
}

export function createModeClock({ now, read, write }) {
  let run=null;
  function save() {
    if(!run)return null;
    const time=now();
    const ms=elapsedValue(run.base+Math.max(0,time-run.start));
    // Не суммируем параллельные вкладки и не затираем более позднюю запись.
    const value=Math.max(ms,elapsedValue(read(run.mode,run.day))??0);
    run.written=time;
    write(run.mode,run.day,value);
    return value;
  }
  return {
    start(mode,day) {
      if(run?.mode===mode && run.day===day)return;
      if(run)save();
      const start=now();
      run={mode,day,start,written:start,base:elapsedValue(read(mode,day))??0};
    },
    checkpoint() {
      if(run && now()-run.written>=CHECKPOINT_MS)save();
    },
    stop() {
      const ms=save();
      run=null;
      return ms;
    },
    forget() { run=null; }
  };
}
