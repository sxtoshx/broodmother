import {BROOD_RADIO} from './radioCatalog.js?v=2026121307';
const trackPath=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.mp3$/i;
const clampRadio=(v)=>Math.max(0,Math.min(1,Number.isFinite(+v)?+v:0));
const safeGet=(key)=>{try{return localStorage.getItem(key);}catch{return null;}};
const safeSet=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const baseTracks=BROOD_RADIO.tracks.map(t=>({title:t.title,url:new URL(t.path,BROOD_RADIO.site).href}));
export function normalizeRadioTracks(rows){
  if(!Array.isArray(rows))return [];
  const seen=new Set();
  return rows.flatMap(r=>{
    if(!r||typeof r.title!=='string'||typeof r.path!=='string'||!trackPath.test(r.path)||seen.has(r.path))return [];
    seen.add(r.path);
    return [{title:r.title.trim().slice(0,120)||'Трек с сайта',url:BROOD_RADIO.catalog+'/storage/v1/object/public/brood-music/'+r.path}];
  });
}
export async function fetchRadioTracks(signal){
  const search=new URLSearchParams({select:'title,path',order:'created_at.desc,id.desc',limit:'1000'});
  const response=await fetch(BROOD_RADIO.catalog+'/rest/v1/music_tracks?'+search,{headers:{apikey:BROOD_RADIO.publicKey},credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw new Error('Public radio catalog unavailable');
  return normalizeRadioTracks(await response.json());
}
export class ArenaRadio {
  constructor({audioFactory=()=>new Audio(),requestCatalog=fetchRadioTracks,changed=()=>{}}={}){
    this._audioFactory=audioFactory;this._requestCatalog=requestCatalog;this._changed=changed;
    this.tracks=[...baseTracks];this.track=null;this.history=[];this.upNext=[];
    this.active=false;this.enabled=safeGet('ego-radio-on')==='1';
    this.volume=clampRadio(safeGet('ego-radio-volume')??.30);
    this.status=this.enabled?'ПАУЗА':'ВЫКЛ';this.ducked=false;
    this._attempted=new Set();this._playSerial=0;this._refreshAt=0;this._refresh=null;
  }
  snapshot(){return {on:this.enabled,live:this.active,volume:this.volume,status:this.status,title:this.track?.title??'',tracks:this.tracks.length,playing:this.status==='ЭФИР'};}
  _emit(){this._changed(this.snapshot());}
  _create(){
    if(this.audio)return this.audio;
    const a=this.audio=this._audioFactory();a.preload='none';
    a.addEventListener('ended',()=>{if(this.active&&this.enabled)this.next(1);});
    a.addEventListener('playing',()=>{if(!this.active||!this.enabled){a.pause();return;}this._attempted.clear();this.status='ЭФИР';this._emit();});
    a.addEventListener('waiting',()=>{if(this.enabled&&this.active){this.status='БУФЕР';this._emit();}});
    a.addEventListener('error',()=>{if(this.active&&this.enabled)this._fail();});
    this._gain();return a;
  }
  _gain(){if(this.audio){try{this.audio.volume=this.volume*(this.ducked?.40:1);}catch{}}}
  setVolume(v){this.volume=clampRadio(v);safeSet('ego-radio-volume',String(this.volume));this._gain();this._emit();}
  setDucked(on){this.ducked=!!on;this._gain();}
  setLive(live){
    this.active=!!live;
    if(this.active&&this.enabled){this._fetchMore();this._play();}
    else{++this._playSerial;this.audio?.pause();this.status=this.enabled?'ПАУЗА':'ВЫКЛ';this._emit();}
  }
  toggle(){
    this.enabled=!this.enabled;safeSet('ego-radio-on',this.enabled?'1':'0');
    if(this.enabled){this._attempted.clear();}
    if(this.active&&this.enabled){this._fetchMore();this._play();}
    else{++this._playSerial;this.audio?.pause();this.status=this.enabled?'ПАУЗА':'ВЫКЛ';this._emit();}
  }
  _fetchMore(){
    const now=Date.now();
    if(this._refresh||(now-this._refreshAt)<60_000)return;
    this._refreshAt=now;
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),5500);
    this._refresh=Promise.resolve().then(()=>this._requestCatalog(ctl.signal)).then(list=>{
      if(!Array.isArray(list))return;
      const urls=new Set(baseTracks.map(t=>t.url));
      this.tracks=[...baseTracks,...list.filter(t=>{if(urls.has(t.url))return false;urls.add(t.url);return true;})];
      this.upNext=[];this._emit();
    }).catch(()=>{}).finally(()=>{clearTimeout(timer);this._refresh=null;});
  }
  _pick(exclude){
    if(!this.upNext.length){
      this.upNext=this.tracks.filter(t=>t.url!==exclude&&!this._attempted.has(t.url));
      for(let i=this.upNext.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[this.upNext[i],this.upNext[j]]=[this.upNext[j],this.upNext[i]];}
    }
    while(this.upNext.length){
      const t=this.upNext.pop();
      if(t.url!==exclude&&!this._attempted.has(t.url))return t;
    }
    return this.tracks.find(t=>t.url!==exclude&&!this._attempted.has(t.url))??null;
  }
  next(dir=1){
    const was=this.track, previous=dir<0?this.history.pop():null;
    const at=this.tracks.findIndex(t=>t.url===was?.url);
    const chosen=previous??(dir<0?this.tracks[(at-1+this.tracks.length)%this.tracks.length]:this._pick(was?.url));
    if(!chosen)return false;
    if(dir>0&&was){this.history.push(was);if(this.history.length>70)this.history.shift();}
    this.track=chosen;
    if(this.active&&this.enabled)this._play();
    else this._emit();
    return true;
  }
  _play(){
    if(!this.active||!this.enabled)return;
    this.track??=this.tracks[Math.min(2,this.tracks.length-1)];
    if(!this.track){this.status='НЕТ ТРЕКОВ';this._emit();return;}
    if(typeof navigator!=='undefined'&&navigator.onLine===false){this.status='НУЖЕН ИНТЕРНЕТ';this._emit();return;}
    const a=this._create(), id=++this._playSerial;
    this.status='ЗАГРУЗКА';this._emit();
    if(a.src!==this.track.url)a.src=this.track.url;
    this._gain();
    let result;
    try{result=a.play();}catch(e){this._reject(e,id);return;}
    result?.then(()=>{if(id===this._playSerial&&this.active&&this.enabled&&this.status==='ЗАГРУЗКА'){this.status='ЭФИР';this._emit();}},e=>this._reject(e,id));
  }
  _reject(e,id){
    if(id!==this._playSerial||!this.active||!this.enabled||e?.name==='AbortError')return;
    if(e?.name==='NotAllowedError'){this.status='НАЖМИ FM';this._emit();}
    else if(this.status!=='НЕТ СИГНАЛА')this._fail();
  }
  _fail(){
    if(this.track)this._attempted.add(this.track.url);
    if(this._attempted.size>=Math.min(4,this.tracks.length)||!this.next(1)){
      ++this._playSerial;this.audio?.pause();this.status='НЕТ СИГНАЛА';this._emit();
    }
  }
}
