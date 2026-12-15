(function () {
  'use strict';
  var view = document.getElementById('broodtifyView'), music = window.BMusic, media = window.BroodMedia;
  if (!view || !music || !media) return;
  var $ = function (id) { return document.getElementById(id); };
  var panes = {all:$('btAll'),lists:$('btLists'),rated:$('btRated')};
  var create = $('btCreate'), createForm = $('btCreateForm'), chooser = $('btTrackMenu');
  var nowView=$('btNowView'), queueDialog=$('btQueue'), ratingDialog=$('btRatingDialog'), listPane=$('btPlaylistPane');
  var status = $('btStatus'), syncButton = $('btSync'), player = $('btPlayer');
  var sb = null, user = null, connecting = null, active = 'all', started = false, summaries = new Map(), pendingSummary = 0;
  var detailsId = '', chooserKey = '', playingOrder = [], repeat = 'off', shuffle = false;
  var queueReady=false, nextEntry=0, noticeTimer=0;
  var trackMenu=$('btActionsMenu'), actionsList=$('btActionsList'), actionTarget=null;
  var scrub = null, syncBusy = false, writeChain = Promise.resolve(), catalogLoading = false, opened = false, levelFrame = 0;
  var screens = [player,nowView];
  var storageKey = 'broodtify-v1:', persistent = true;
  var uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  var validKey = /^(?:builtin:0[1-9]|upload:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
  var validCover = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  var axes = ['rhymes','structure','style','charisma','vibe'];
  var ratingForm = $('btRatingForm'), ratingKey = '', ratingOpener = null, sortAll = 'new', sortRated = 'rating';
  var state = read('guest'), ns = 'guest';

  function validVote(v) {
    return v && axes.every(function(k){return Number.isInteger(v[k])&&v[k]>=1&&v[k]<=10;})
      && (v.comment==null||typeof v.comment==='string'&&v.comment.length<=500);
  }
  function score(v) {
    return Math.round((v.rhymes+v.structure+v.style+v.charisma)*1.4*(1+(v.vibe-1)*0.06746));
  }
  function formatted(n) { return Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2}); }
  function tier(n) {return n>=80?'high':n>=55?'mid':'low';}

  function read(scope) {
    var blank = {votes:{},lists:[],dirtyVotes:[],dirtyLists:[]};
    try {
      var x = JSON.parse(localStorage.getItem(storageKey + scope) || 'null');
      if (!x || typeof x !== 'object') return blank;
      blank.votes = Object.fromEntries(Object.entries(x.rztVotes || {}).filter(function (p) {return validKey.test(p[0]) && validVote(p[1]);}));
      blank.lists = Array.isArray(x.lists) ? x.lists.filter(function (l) {return l && uuid.test(l.id) && typeof l.name === 'string' && Array.isArray(l.track_keys);}) : [];
      blank.dirtyVotes = Array.isArray(x.rztDirtyVotes) ? x.rztDirtyVotes.filter(function (k) {return Object.hasOwn(blank.votes,k);}) : [];
      blank.dirtyLists = Array.isArray(x.dirtyLists) ? x.dirtyLists.filter(function (id) {return uuid.test(id);}) : [];
    } catch (_) {}
    return blank;
  }
  function save() {
    try {
      // Preserve the old 5-star records without folding them into the new scale.
      var existing={};
      try{existing=JSON.parse(localStorage.getItem(storageKey + ns)||'null')||{};}catch(_){}
      if(typeof existing!=='object'||Array.isArray(existing))existing={};
      localStorage.setItem(storageKey + ns, JSON.stringify(Object.assign(existing,{
        rztVotes:state.votes,rztDirtyVotes:state.dirtyVotes,lists:state.lists,dirtyLists:state.dirtyLists
      })));
      persistent = true;
    }
    catch (_) { persistent = false; note('Браузер не смог сохранить изменения. Пока они доступны только в этой вкладке.', true); }
  }
  function note(message, bad) { status.dataset.tone = bad ? 'bad' : '';status.textContent = message; }
  function keyFor(t) {
    if (t.uploaded && uuid.test(String(t.id))) return 'upload:' + String(t.id).toLowerCase();
    var m = !t.uploaded && /^music\/(0[1-9])\.mp3$/.exec(t.src);
    return m ? 'builtin:' + m[1] : '';
  }
  function catalog() {
    return music.tracks.map(function (t) {return Object.assign({},t,{key:keyFor(t)});})
      .filter(function (t) {return t.key;});
  }
  function findTrack(key) { return catalog().find(function (t) {return t.key === key;}); }
  function byId(id) { return state.lists.find(function (l) {return l.id === id;}); }
  function el(tag, cls, value) {
    var node = document.createElement(tag); if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value; return node;
  }
  function button(label, action, text, cls) {
    var b = el('button',cls || 'ui-btn',text || label); b.type = 'button'; b.dataset.bt = action;
    if (text) b.setAttribute('aria-label',label);
    return b;
  }
  function addOnce(list,value){if(!list.includes(value))list.push(value);}
  function paintRating(b,track) {
    var summary=track&&summaries.get(track.key), own=track&&state.votes[track.key];
    var hasScore=summary&&Number(summary.votes)>0;
    var label=hasScore?formatted(summary.average)+' / 90':'Оценить';
    b.disabled=!track;
    b.dataset.key=track?track.key:'';
    b.dataset.tier=hasScore?tier(Number(summary.average)):'none';
    b.textContent=label;
    b.setAttribute('aria-label',(own?'Изменить оценку: ':'Оценить: ')+(track?track.title:'трек')
      +(hasScore?'. Средний балл '+formatted(summary.average)+' из 90. Голосов: '+summary.votes:'')
      +(own?'. Твой балл '+score(own)+' из 90':''));
    b.title=hasScore?'Средний балл · '+summary.votes+' оценок':own?'Твой балл: '+score(own)+' / 90':'Оценить по шкале РЗТ';
  }
  function ratingBadge(track) {
    var b=button('Оценить','rate',null,'ui-btn bt-rzt bt-rating-badge');
    b.setAttribute('aria-haspopup','dialog');paintRating(b,track);return b;
  }
  function trackRow(track, context, playlistId, index) {
    var row = el('article','bt-row');row.dataset.src = track.src;
    var play = button('Включить: '+track.title,'play','▸','ui-btn bt-row-play');
    play.dataset.key = track.key; play.dataset.from = context;
    if(context==='queue'){row.dataset.entry=track.entry;play.dataset.entry=track.entry;}
    var num=el('span','bt-row-number',String(index+1));
    var ico=el('span','bt-row-icon','▸');
    var meter=el('span','bt-eq');
    for(var i=0;i<3;i++)meter.append(el('i'));
    [num,ico,meter].forEach(function(n){n.setAttribute('aria-hidden','true');});
    play.replaceChildren(num,ico,meter);
    var label = el('div','bt-row-title');label.append(el('strong','',track.title),el('small','',track.uploaded?'Библиотека Broodmother':'Добрянка FM'));
    var own=state.votes[track.key], avg=el('span','bt-score',own?'Твой: '+score(own):'');
    avg.hidden=!own;
    var option = button('Действия: '+track.title,'track-menu','⋯','ui-btn bt-more');
    option.dataset.from=context;
    if(context==='queue')option.dataset.entry=track.entry;
    paintMenuTrigger(option,track,playlistId);
    row.append(play,label,avg,ratingBadge(track),option);
    return row;
  }
  function currentTrack() {
    return catalog().find(function (t) {return t.src === music.current.src;});
  }
  function selectedTracks(type) {
    var tracks = catalog();
    if(type==='queue')return tracksForOrder();
    if(type==='list') {
      var l = byId(detailsId), map = new Map(tracks.map(function(t){return [t.key,t];}));
      tracks = l ? l.track_keys.map(function(k){return map.get(k);}).filter(Boolean) : [];
    }
    if(type==='rated')tracks=tracks.filter(function(t){return !!state.votes[t.key];});
    var q = $('btSearch').value.toLocaleLowerCase('ru').trim(), src=$('btSource').value;
    if(q)tracks=tracks.filter(function(t){return t.title.toLocaleLowerCase('ru').includes(q);});
    if(src!=='all')tracks=tracks.filter(function(t){return src==='uploaded'?t.uploaded:!t.uploaded;});
    if(type==='list'&&$('btSort').value==='new')return tracks;
    var newest=function(a,b){return (Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0);};
    return tracks.sort($('btSort').value==='rating' ? function(a,b){
      if(type==='rated')return score(state.votes[b.key])-score(state.votes[a.key])||newest(a,b);
      var x=summaries.get(a.key)||{},y=summaries.get(b.key)||{};
      return (Number(y.average)||0)-(Number(x.average)||0)||(Number(y.votes)||0)-(Number(x.votes)||0)||newest(a,b);
    } : newest);
  }
  function putTracks(container,type,empty,id) {
    var tracks = selectedTracks(type), fragment=document.createDocumentFragment();
    if(catalogLoading && type!=='queue') {
      var skeleton=el('div','bt-skeleton');skeleton.setAttribute('aria-hidden','true');
      for(var i=0;i<3;i++)skeleton.append(el('i'));
      fragment.append(skeleton);
    }
    if(!tracks.length&&!catalogLoading)fragment.append(el('p','bt-note',empty));
    tracks.forEach(function (t,i) {fragment.append(trackRow(t,type,id,i));});
    container.setAttribute('aria-busy',String(catalogLoading&&type!=='queue'));
    container.replaceChildren(fragment);
  }
  function coverIn(cover,image) {
    if(typeof image==='string' && image.length<=160000 && validCover.test(image)) {
      var img=el('img');img.src=image;img.alt='';cover.replaceChildren(img);
    }else cover.textContent='♫';
  }
  function putLists() {
    var out=$('btPlaylists'), fragment=document.createDocumentFragment(),side=document.createDocumentFragment();
    if(!state.lists.length){fragment.append(el('p','bt-note','Плейлистов пока нет. Создай первый.'));side.append(el('p','bt-side-empty','Пока пусто'));}
    var q=$('btSearch').value.toLocaleLowerCase('ru').trim();
    state.lists.slice().sort(function(a,b){return String(b.updated_at).localeCompare(String(a.updated_at));}).forEach(function (l) {
      var nav=button(l.name,'details',null,'bt-side-entry');nav.dataset.id=l.id;nav.textContent='';
      var icon=el('span','bt-side-cover');coverIn(icon,l.cover);icon.setAttribute('aria-hidden','true');nav.append(icon,el('span','',l.name));
      if(active==='list'&&l.id===detailsId)nav.setAttribute('aria-current','true');
      side.append(nav);
      if(q&&!l.name.toLocaleLowerCase('ru').includes(q))return;
      var tile=el('article','bt-card'),open=button(l.name,'details',null,'bt-card-open');open.dataset.id=l.id;open.textContent='';
      var cover=el('span','bt-cover');coverIn(cover,l.cover);cover.setAttribute('aria-hidden','true');
      open.append(cover,el('strong','',l.name),el('small','',l.track_keys.length + ' в подборке'));
      var play=button('Включить плейлист: '+l.name,'play-list','▸','ui-btn bt-card-play');play.dataset.id=l.id;play.disabled=!l.track_keys.some(findTrack);
      tile.append(open,play);fragment.append(tile);
    });
    if(!fragment.childNodes.length)fragment.append(el('p','bt-note','Плейлисты не найдены.'));
    if(active==='lists')out.replaceChildren(fragment);
    $('btSideLists').replaceChildren(side);
  }
  function putDetails() {
    if(active!=='list')return;
    if(!byId(detailsId)){tab('lists');return;}
    putTracks($('btDetailsTracks'),'list','Пока нет подходящих треков.',detailsId);
  }
  function hero() {
    var l=active==='list'?byId(detailsId):null;
    var visible=active==='lists'?[]:selectedTracks(active);
    var ratingRows=visible.map(function(t){return summaries.get(t.key);}).filter(function(r){return r&&Number(r.votes)>0;});
    var votes=ratingRows.reduce(function(n,r){return n+Number(r.votes);},0);
    var total=ratingRows.reduce(function(n,r){return n+Number(r.average)*Number(r.votes);},0);
    $('btHeroTitle').textContent=l?l.name:{all:'BROODTIFY',rated:'Оцененные',lists:'Мои плейлисты'}[active]||'BROODTIFY';
    $('btHeroKicker').textContent=l?'ТВОЙ ПЛЕЙЛИСТ':'ДОБРЯНКА FM / МЕДИАТЕКА';
    $('btHeroText').textContent=l?(l.description||'Личная подборка'):active==='all'?'Музыка сайта':active==='rated'?'Твои оценки по шкале РЗТ':'Твои подборки';
    $('btHeroCount').textContent=active==='lists'?state.lists.length+' подборок':visible.length+' треков'+(votes?' · РЗТ '+formatted(total/votes)+' / 90':'');
    var cv=$('btHeroCover'),cover=l?l.cover:null;
    if(cv.dataset.list!==(l?l.id:'home')){coverIn(cv,cover);cv.dataset.list=l?l.id:'home';}
    $('btPlayShown').hidden=!visible.length;
  }
  function putChooser() {
    var t=findTrack(chooserKey);if(!t)return;
    $('btTrackMenuName').textContent=t.title;
    var frag=document.createDocumentFragment();
    if(!state.lists.length)frag.append(el('p','bt-note','Сначала создай плейлист.'));
    state.lists.forEach(function(l){
      var on=l.track_keys.includes(t.key), b=button(l.name,'toggle-list',null,'ui-btn bt-list-choice');
      b.dataset.id=l.id;b.dataset.key=t.key;b.setAttribute('aria-pressed',String(on));
      var mark=el('span','bt-list-check',on?'✓':'+');mark.setAttribute('aria-hidden','true');
      b.replaceChildren(el('span','',l.name),mark);frag.append(b);
    });
    var fresh=button('+ Создать плейлист','create');fresh.dataset.key=t.key;frag.append(fresh);
    $('btTrackListChoices').replaceChildren(frag);
  }
  function draw() {
    if(!started||view.hidden)return;
    var focused=document.activeElement, key=focused&&focused.dataset.key, action=focused&&focused.dataset.bt;
    var aKey=focused&&focused.dataset.id, entryId=focused&&focused.dataset.entry;
    if(active==='all')putTracks($('btTracks'),'all','Ничего не нашлось.');
    if(active==='rated')putTracks($('btRatedTracks'),'rated','Пока ты не оценил ни одного трека.');
    putLists();putDetails();hero();
    if(chooser.open)putChooser();if(queueDialog.open)showQueueRows();
    now(true);
    if((key||aKey)&&action&&focused&&!focused.isConnected){
      var area=document.querySelector('.bt-dialog[open]')||view;
      var next=Array.from(area.querySelectorAll('button[data-bt]')).find(function(b){return b.dataset.key===key&&b.dataset.id===aKey&&b.dataset.bt===action&&b.dataset.entry===entryId;});
      if(next)next.focus({preventScroll:true});
    }
  }
  function clock(n){return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');}
  function time(){
    if(view.hidden)return;
    var c=music.current;
    var fraction=c.duration?Math.max(0,Math.min(1,c.elapsed/c.duration)):0;
    player.querySelector('.bt-mobile-progress i').style.transform='scaleX('+fraction+')';
    screens.forEach(function(screen){
      var s = screen.querySelector('[data-seek]');
      s.disabled=!c.canSeek;if(scrub!==s)s.value=Math.round(fraction*1000);
      s.style.setProperty('--bt-fill',(Number(s.value)/10)+'%');
      screen.querySelector('[data-clock=elapsed]').textContent=clock(scrub===s?c.duration*Number(s.value)/1000:c.elapsed);
      screen.querySelector('[data-clock=duration]').textContent=clock(c.duration);
    });
  }
  function setArt(node,track){
    var id=track?track.key:'none';if(node.dataset.art===id)return;
    node.dataset.art=id;var tint=Array.from(id).reduce(function(x,k){return x+k.charCodeAt(0);},0)%3;
    var layer=el('span','bt-art-fade','♫');
    layer.dataset.tint=String(tint);
    var previous=node.lastElementChild;
    node.replaceChildren();
    if(previous)node.append(previous);
    node.append(layer);
    setTimeout(function(){if(layer===node.lastElementChild&&previous&&previous.parentElement===node)previous.remove();},250);
  }
  function marquee(){
    var box=player.querySelector('.bt-marquee'), label=$('btCurrent');
    if(!box||!label)return;
    var delta=Math.ceil(label.scrollWidth-box.clientWidth);
    label.classList.toggle('bt-overflow',delta>5);
    label.style.setProperty('--bt-marquee',Math.max(0,delta)+'px');
  }
  function statusRows(c){
    [view,queueDialog].forEach(function(node){node.querySelectorAll('.bt-row').forEach(function(row){
      var current=node===queueDialog&&queueReady ? Number(row.dataset.entry)===currentEntry(c)?.id : c.src===row.dataset.src;
      if(current)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current');
      row.dataset.playing=String(current&&c.playing);
      var play=row.querySelector('.bt-row-play');
      play.setAttribute('aria-label',(current&&c.playing?'Пауза: ':'Включить: ')+row.querySelector('strong').textContent);
      row.querySelector('.bt-row-icon').textContent=current&&c.playing?'Ⅱ':'▸';
    });});
  }
  function equalize(){
    levelFrame=0;
    if(view.hidden||!music.current.playing||document.documentElement.matches('.serious,.fx-muted'))return;
    var v = music.siteLevels();
    if(v)view.querySelectorAll('.bt-row[data-playing=true] .bt-eq i').forEach(function(e,i){
      e.style.setProperty('--bt-amp',String(Math.max(.23,v[i]*.95)));
    });
    levelFrame=requestAnimationFrame(equalize);
  }
  function now(force){
    if(view.hidden)return;
    var c=music.current,t=currentTrack(),k=t?t.key:'',ctrl=music.siteControls;
    var title=t?t.title:'Выбери трек', artist=t&&t.uploaded?'Библиотека Broodmother':'Добрянка FM';
    if($('btCurrent').textContent!==title){$('btCurrent').textContent=title;requestAnimationFrame(marquee);}
    $('btBigTitle').textContent=title;$('btCurrentArtist').textContent=artist;$('btBigArtist').textContent=artist;
    setArt($('btPlayerArt'),t);setArt($('btBigArt'),t);
    screens.forEach(function(screen){
      var toggle=screen.querySelector('[data-bt=toggle]');toggle.textContent=c.playing?'Ⅱ':'▸';toggle.setAttribute('aria-label',c.playing?'Пауза':'Воспроизвести');
      var rs=screen.querySelector('[data-bt=repeat]');
      rs.dataset.repeat=repeat;setMode(rs,repeat!=='off',repeat==='one'?'Повтор одного трека':repeat==='all'?'Повтор очереди':'Повтор: выкл');
      setMode(screen.querySelector('[data-bt=shuffle]'),shuffle,'Перемешивание: '+(shuffle?'вкл':'выкл'));
      var mb=screen.querySelector('[data-bt=track-menu]');
      paintMenuTrigger(mb,t,active==='list'?detailsId:'');
    });
    var vol=player.querySelector('[data-volume]');
    if(document.activeElement!==vol)vol.value=Math.round(ctrl.volume*100);
    vol.style.setProperty('--bt-fill',vol.value+'%');
    var mute=player.querySelector('[data-bt=mute]');
    mute.textContent=ctrl.muted?'◖×':'◖';mute.setAttribute('aria-pressed',String(ctrl.muted));mute.setAttribute('aria-label',ctrl.muted?'Включить звук':'Выключить звук');
    var badge=player.querySelector('[data-bt=rate-now]'), bigBadge=$('btNowRating');
    if(force||badge.dataset.key!==k){paintRating(badge,t);paintRating(bigBadge,t);}

    statusRows(c);
    if(c.playing&&!levelFrame)equalize();
    time();
  }
  function ratingDraft() {
    var v={comment:ratingForm.elements.comment.value.trim()};
    axes.forEach(function(k){v[k]=Number(ratingForm.elements[k].value);});
    return v;
  }
  function drawRatingDraft(){
    var v=ratingDraft(), n=score(v), meter=$('btRatingTotal');
    $('btRatingPoints').textContent=String(n);
    meter.dataset.tier=tier(n);
    axes.forEach(function(k){
      var input=ratingForm.elements[k];input.style.setProperty('--rzt-progress',((v[k]-1)/9*100)+'%');
      input.parentNode.querySelector('[data-criterion-value]').textContent=String(v[k]);
    });
  }
  function openRating(key,opener) {
    var t=findTrack(key);if(!t||ratingDialog.open)return;
    var own=state.votes[key];
    ratingKey=key; ratingOpener=opener;
    $('btRatingName').textContent=t.title;
    $('btRatingTitle').textContent=own?'Изменить оценку':'Оценить трек';
    $('btRatingHint').textContent=user?'Комментарий виден только тебе.':'Комментарий личный. Для общего рейтинга нажми «Синхронизировать» в медиатеке.';
    axes.forEach(function(k){ratingForm.elements[k].value=own?own[k]:5;});
    ratingForm.elements.comment.value=own&&own.comment||'';
    drawRatingDraft();ratingDialog.showModal();
  }
  ratingForm.addEventListener('input',function(e){if(e.target.type==='range')drawRatingDraft();});
  ratingForm.addEventListener('submit',function(e){
    e.preventDefault();
    var key=ratingKey,v=ratingDraft();
    if(!findTrack(key)||!validVote(v))return;
    state.votes[key]=v;ratingDialog.close();
    changed('vote',key);
    if(persistent)note(user?'Оценка сохранена. Отправляем в Supabase…':'Оценка сохранена в браузере. Для общего рейтинга нажми «Синхронизировать».');
  });
  ratingDialog.addEventListener('close',function(){
    var opener=ratingOpener;ratingKey='';ratingOpener=null;
    if(!opener||view.hidden)return;
    if(opener.isConnected){opener.focus({preventScroll:true});return;}
    var area=document.querySelector('.bt-dialog[open]')||view;
    var replacement=Array.from(area.querySelectorAll('button[data-bt]')).find(function(b){
      return b.dataset.bt===opener.dataset.bt&&b.dataset.key===opener.dataset.key;
    });
    if(replacement)replacement.focus({preventScroll:true});
  });
  function tab(name,focus){
    if(!panes[name]&&name!=='list')return;
    if(active!==name) $('btSearch').value='';
    if(active!==name) $('btSort').value=name==='rated'?sortRated:sortAll;
    active=name;listPane.hidden=name!=='list';
    $('btSortRating').textContent=name==='rated'?'Мой балл РЗТ':'Средний балл РЗТ';
    Object.keys(panes).forEach(function(k){panes[k].hidden=k!==name;});
    view.querySelectorAll('[data-tab]').forEach(function(b){var on=b.dataset.tab===(name==='list'?'lists':name);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on&&focus)b.focus();});
    $('btMain').scrollTop=0;draw();
  }
  function changed(kind,k) {
    addOnce(kind==='vote'?state.dirtyVotes:state.dirtyLists,k);save();draw();
    if(user)queueSync();
  }
  function changeTrack(id,key,remove) {
    var l=byId(id);if(!l||!findTrack(key))return;
    if(remove || l.track_keys.includes(key))l.track_keys=l.track_keys.filter(function(x){return x!==key;});
    else if(l.track_keys.length<1000)l.track_keys.push(key);
    else {note('Достигнут лимит в 1000 треков на плейлист.',true);return;}
    l.updated_at=new Date().toISOString();changed('list',id);
  }
  function setMode(b,on,label){
    b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',label);b.title=label;
  }
  function paintMenuTrigger(b,t,playlistId) {
    b.disabled=!t;b.dataset.key=t?t.key:'';b.dataset.id=playlistId||'';
    b.setAttribute('aria-controls',trackMenu.id);b.setAttribute('aria-haspopup','dialog');
    b.setAttribute('aria-expanded',String(trackMenu.open&&actionTarget?.opener===b));
    b.setAttribute('aria-label',t?'Действия: '+t.title:'Действия с текущим треком');
  }
  function entry(src,manual){var id=++nextEntry;return {id:id,src:src,manual:manual||'',rank:id};}
  function queueSrcs(){return playingOrder.map(function(q){return q.src;});}
  function currentEntry(c){
    return playingOrder[c.queueIndex]?.src===c.src?playingOrder[c.queueIndex]:playingOrder.find(function(q){return q.src===c.src;});
  }
  function queueIndex(c){return playingOrder.indexOf(currentEntry(c));}
  function updateOrder(position) {
    music.setSiteOrder(queueSrcs(),repeat,position);
    if(queueDialog.open)showQueueRows();
  }
  function tracksForOrder(){
    var tracks=catalog();if(!queueReady)return tracks;
    var map=new Map(tracks.map(function(t){return [t.src,t];}));
    return playingOrder.flatMap(function(q){return map.has(q.src)?[Object.assign({entry:q.id},map.get(q.src))]:[];});
  }
  function showQueueRows(){putTracks($('btQueueTracks'),'queue','Очередь пуста.');statusRows(music.current);}
  function reshuffle(pos) {
    var natural=playingOrder.slice(pos+1).filter(function(q){return !q.manual;});
    if(shuffle){
      for(var i=natural.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)), tmp=natural[i];natural[i]=natural[j];natural[j]=tmp;}
    } else natural.sort(function(a,b){return a.rank-b.rank;});
    var offset=0;
    for(var k=pos+1;k<playingOrder.length;k++)if(!playingOrder[k].manual)playingOrder[k]=natural[offset++];
  }
  function playAt(i) {
    var q=playingOrder[i];if(!q)return;
    music.playTrack(q.src,queueSrcs(),repeat,i,true);
    now(false);
  }
  function startOrder(t,list){
    if(!t)return;
    var pending=playingOrder.slice(queueIndex(music.current)+1).filter(function(q){return q.manual;});
    playingOrder=Array.from(new Set(list.map(function(x){return x.src;}))).map(function(src){return entry(src);});
    var i=playingOrder.findIndex(function(q){return q.src===t.src;});
    if(i<0){playingOrder.unshift(entry(t.src));i=0;}
    playingOrder.splice.apply(playingOrder,[i+1,0].concat(pending.filter(function(q){return q.manual==='next';})));
    playingOrder=playingOrder.concat(pending.filter(function(q){return q.manual==='end';}));
    queueReady=true;
    reshuffle(i);playAt(i);
    if(queueDialog.open)showQueueRows();
  }
  function play(key,source,id){
    var t=findTrack(key);if(!t)return;
    if(source==='queue'&&queueReady){
      var i=playingOrder.findIndex(function(q){return q.id===Number(id);});
      if(i<0)return;
      if(i===queueIndex(music.current))music.toggleSite();else playAt(i);
      now(false);return;
    }
    if(t.src===music.current.src){music.toggleSite();now(false);return;}
    startOrder(t,selectedTracks(source));
  }
  function addToQueue(key,next){
    var t=findTrack(key);if(!t)return false;
    var c=music.current;
    if(!queueReady){queueReady=true;playingOrder=c.src?[entry(c.src)]:[];}
    if(playingOrder.length>=1500){notifyQueue('Очередь заполнена');return false;}
    var at=queueIndex(c), q=entry(t.src,next?'next':'end');
    if(next)playingOrder.splice(at+1,0,q);else playingOrder.push(q);
    updateOrder(at);
    notifyQueue(next?'Трек добавлен следующим в очередь':'Трек добавлен в очередь');
    return true;
  }
  function step(delta){
    var c=music.current;
    if(delta<0&&c.elapsed>3&&c.canSeek)return music.seek(0);
    if(!queueReady){
      var tracks=catalog(), i=tracks.findIndex(function(t){return t.src===c.src;});
      var j=i<0?0:(i+delta+tracks.length)%tracks.length;
      startOrder(tracks[j],tracks);return;
    }
    var position=queueIndex(c), order=playingOrder, playable=new Set(catalog().map(function(t){return t.src;}));
    for(var move=1;move<=order.length;move++){
      var index=position<0?move-1:position+delta*move;
      if(repeat==='all')index=(index+order.length)%order.length;
      if(index<0||index>=order.length)break;
      if(playable.has(order[index].src)){playAt(index);return;}
    }
  }
  function toggle(){
    if(music.current.src){music.toggleSite();now(false);return;}
    if(queueReady&&playingOrder.length){step(1);return;}
    var list=selectedTracks(active),first=list[0]||catalog()[0];
    startOrder(first,list);
  }
  function notifyQueue(message) {
    var parent=queueDialog.open?queueDialog:nowView.open?nowView:document.body,n=$('btQueueToast');
    if(n.parentNode!==parent)parent.append(n);
    clearTimeout(noticeTimer);
    n.hidden=false;n.textContent=message;
    noticeTimer=setTimeout(function(){n.hidden=true;n.textContent='';},2900);
  }
  function menuPosition(){
    var target=actionTarget;if(!trackMenu.open||!target)return;
    var a=target.opener.isConnected?target.opener.getBoundingClientRect():target.rect, vv=window.visualViewport;
    var minX=(vv?vv.offsetLeft:0)+8,minY=(vv?vv.offsetTop:0)+8;
    var maxX=minX+(vv?vv.width:innerWidth)-16,maxY=minY+(vv?vv.height:innerHeight)-16;
    trackMenu.style.maxWidth=Math.max(0,maxX-minX)+'px';
    trackMenu.style.maxHeight=Math.max(0,maxY-minY)+'px';
    var w=trackMenu.offsetWidth,h=trackMenu.offsetHeight;
    var down=a.bottom+5,up=a.top-5-h;
    var top=down+h<=maxY?down:up>=minY?up:Math.min(down,maxY-h);
    trackMenu.style.left=Math.max(minX,Math.min(a.right-w,maxX-w))+'px';
    trackMenu.style.top=Math.max(minY,Math.min(top,maxY-h))+'px';
  }
  function openTrackMenu(b){
    var t=findTrack(b.dataset.key);if(!t||trackMenu.open)return;
    var owner=b.closest('dialog')|| (player.contains(b)?player:view);
    var listId=active==='list'?detailsId:'', l=byId(listId);
    actionTarget={key:t.key,playlist:l&&l.track_keys.includes(t.key)?listId:'',opener:b,owner:owner,rect:b.getBoundingClientRect()};
    $('btActionsTitle').textContent=t.title;
    trackMenu.querySelector('[data-bt=menu-remove]').hidden=!actionTarget.playlist;
    trackMenu.showModal();b.setAttribute('aria-expanded','true');menuPosition();
    trackMenu.querySelector('[data-bt=menu-next]').focus({preventScroll:true});
  }
  function closeTrackMenu(restore){
    var target=actionTarget;if(!target)return null;
    actionTarget=null;
    trackMenu.close();
    target.opener.setAttribute('aria-expanded','false');
    if(!target.opener.isConnected||target.opener.disabled){
      target.opener=Array.from(target.owner.querySelectorAll('[data-bt=track-menu]')).find(function(b){
        return b.dataset.key===target.key&&b.dataset.entry===target.opener.dataset.entry;
      })||target.opener;
    }
    if(restore&&target.opener.isConnected&&!target.opener.disabled)target.opener.focus({preventScroll:true});
    return target;
  }
  trackMenu.addEventListener('cancel',function(e){e.preventDefault();closeTrackMenu(true);});
  trackMenu.addEventListener('pointerdown',function(e){
    if(e.target!==trackMenu)return;
    var r=trackMenu.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeTrackMenu(true);
  });
  actionsList.addEventListener('keydown',function(e){
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    var buttons=Array.from(actionsList.querySelectorAll('button:not([hidden])')),i=buttons.indexOf(document.activeElement);
    e.preventDefault();
    buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();
  });
  addEventListener('resize',menuPosition);
  if(window.visualViewport){window.visualViewport.addEventListener('resize',menuPosition);window.visualViewport.addEventListener('scroll',menuPosition);}
  function showCreate(key){
    if(chooser.open)chooser.close();
    createForm.reset();createForm.dataset.key=key||'';$('btCreateStatus').textContent='';create.showModal();
  }
  async function imageCover(file) {
    if(!file || !file.size)return null;
    if(file.size>8*1024*1024 || !/^image\/(?:jpeg|png|webp|gif)$/.test(file.type))throw Error('Выбери JPEG, PNG, GIF или WebP до 8 МБ.');
    var u=URL.createObjectURL(file);
    try {
      var img=new Image();img.src=u;await img.decode();
      var c=document.createElement('canvas'),s=Math.min(img.width,img.height);c.width=c.height=320;
      c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,320,320);
      var data=c.toDataURL('image/jpeg',.78);
      if(!validCover.test(data)||data.length>160000)throw Error('Не удалось подготовить обложку.');
      return data;
    }finally{URL.revokeObjectURL(u);}
  }
  createForm.addEventListener('submit',async function(e){
    e.preventDefault();var b=createForm.querySelector('[type=submit]');
    if(b.disabled)return;
    var data=new FormData(createForm), name=String(data.get('name')||'').trim();
    if(!name){$('btCreateStatus').textContent='Введи название плейлиста.';return;}
    if(state.lists.length>=50){$('btCreateStatus').textContent='Можно хранить до 50 плейлистов.';return;}
    b.disabled=true;
    try{
      var cover=await imageCover(data.get('cover')), id=crypto.randomUUID();
      var key=createForm.dataset.key, tracks=findTrack(key)?[key]:[];
      state.lists.push({id:id,name:name,description:String(data.get('description')||'').trim(),cover:cover,track_keys:tracks,updated_at:new Date().toISOString()});
      create.close();tab('lists');changed('list',id);
    }catch(error){$('btCreateStatus').textContent=error.message||'Не удалось создать плейлист.';}
    finally{b.disabled=false;}
  });
  function click(e){
    var b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-dialog-close')){b.closest('dialog').close();return;}
    if(b.dataset.tab){tab(b.dataset.tab,false);return;}
    var key=b.dataset.key;
    switch(b.dataset.bt){
      case 'create':showCreate(key);break;
      case 'details':detailsId=b.dataset.id;tab('list');break;
      case 'play-list': {
        var l=byId(b.dataset.id);
        if(!l)break;
        var map=new Map(catalog().map(function(t){return [t.key,t];}));
        var list=l.track_keys.map(function(k){return map.get(k);}).filter(Boolean);
        startOrder(list[0],list);break;
      }
      case 'play-shown':{var shown=selectedTracks(active);startOrder(shown[0],shown);break;}
      case 'track-menu':openTrackMenu(b);break;
      case 'menu-next':
      case 'menu-add':{
        var qTarget=closeTrackMenu(true);
        if(qTarget)addToQueue(qTarget.key,b.dataset.bt==='menu-next');break;
      }
      case 'menu-playlist':{
        var listTarget=closeTrackMenu(true);
        if(listTarget){chooserKey=listTarget.key;putChooser();chooser.showModal();}break;
      }
      case 'menu-rate':{
        var rateTarget=closeTrackMenu(true);
        if(rateTarget)openRating(rateTarget.key,rateTarget.opener);break;
      }
      case 'menu-remove':{
        var removeTarget=closeTrackMenu(false);
        if(removeTarget?.playlist){
          changeTrack(removeTarget.playlist,removeTarget.key,true);
          var fallback=removeTarget.owner.querySelector('#btDetailsTracks [data-bt=track-menu]')||$('btSearch');
          fallback.focus({preventScroll:true});
        }break;
      }
      case 'toggle-list':changeTrack(b.dataset.id,key,false);break;
      case 'rate':openRating(key,b);break;
      case 'play':play(key,b.dataset.from,b.dataset.entry);break;
      case 'toggle':toggle();break;
      case 'prev':step(-1);break;
      case 'next':step(1);break;
      case 'mute':music.toggleSiteMute();now(false);break;
      case 'queue':if(queueDialog.open)queueDialog.close();else {queueDialog.showModal();showQueueRows();}break;
      case 'now-playing':if(!nowView.open){nowView.showModal();now(true);}break;
      case 'rate-now':openRating(key,b);break;
      case 'sidebar':{
        var collapsed=view.classList.toggle('bt-sidebar-small');
        b.setAttribute('aria-expanded',String(!collapsed));
        b.setAttribute('aria-label',collapsed?'Развернуть медиатеку':'Свернуть медиатеку');break;
      }
      case 'repeat':{
        repeat={off:'all',all:'one',one:'off'}[repeat];updateOrder(queueIndex(music.current));now(false);break;
      }
      case 'shuffle':{
        shuffle=!shuffle;
        if(!queueReady&&music.current.src){
          var t=currentTrack();playingOrder=catalog().map(function(item){return entry(item.src);});queueReady=!!t;
        }
        var position=queueIndex(music.current);reshuffle(position);
        updateOrder(position);now(false);break;
      }
      case 'sync':activateSync();break;
    }
  }
  [view,player,create,chooser,nowView,queueDialog,ratingDialog,trackMenu].forEach(function(node){node.addEventListener('click',click);});
  view.querySelector('[role=tablist]').addEventListener('keydown',function(e){
    var names=['all','rated','lists'], i=names.indexOf(active==='list'?'lists':active);
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();
    tab(names[e.key==='Home'?0:e.key==='End'?2:(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)+names.length)%names.length],true);
  });
  document.addEventListener('keydown',function(e){
    if(e.code!=='Space'||e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||view.hidden)return;
    if(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.closest('input,textarea,select,button,a,[role=button],[role=tab],[contenteditable=true]')))return;
    if(document.querySelector('dialog[open]:not(#btNowView):not(#btQueue)'))return;
    e.preventDefault();toggle();
  });
  $('btSearch').addEventListener('input',draw);$('btSort').addEventListener('change',function(){if(active==='rated')sortRated=this.value;else sortAll=this.value;draw();});$('btSource').addEventListener('change',draw);
  screens.forEach(function(screen){
    var input=screen.querySelector('[data-seek]');
    input.addEventListener('input',function(){scrub=this;time();});
    input.addEventListener('change',function(){music.seek(Number(this.value)/1000);scrub=null;time();});
    input.addEventListener('pointercancel',function(){scrub=null;time();});
  });
  player.querySelector('[data-volume]').addEventListener('input',function(){music.setSiteVolume(Number(this.value)/100);now(false);});
  addEventListener('resize',marquee);
  addEventListener('bmusic:site-track',function(){now(false);});
  addEventListener('bmusic:time',time);
  addEventListener('bmusic:catalog',function(){
    draw();
    if(started){refreshSummary();if(user)loadMyRatings().catch(function(){});}
  });
  addEventListener('bmusic:catalog-state',function(e){
    catalogLoading=false;draw();
    if(e.detail&&!e.detail.ready)note('Публичный каталог не ответил. Пока доступны встроенные треки.',true);
  });

  async function connect(){
    if(sb)return sb;
    if(!connecting)connecting=media.connect().then(function(client){
      sb=client;
      if(client.auth.onAuthStateChange)client.auth.onAuthStateChange(function(evt,session){
        if(evt==='SIGNED_OUT')setProfile(null);
        else if(evt==='SIGNED_IN' && session && (!user || user.id!==session.user.id)) {
          // Explicit guest migration is handled by the sync button itself.
          if(!syncBusy)window.setTimeout(function(){setProfile(session.user);loadAccount().catch(function () {});},0);
        }
      });
      return client;
    }).catch(function(e){connecting=null;throw e;});
    return connecting;
  }
  function setProfile(account){
    var next=account?account.id:'guest';
    user=account;
    if(ns===next)return;
    if(ratingDialog.open)ratingDialog.close();
    ns=next;state=read(ns);draw();
    syncButton.textContent=user?'Синхронизация':'Синхронизировать';
  }
  async function refreshSummary(){
    var token=++pendingSummary;
    try{
      var client=await connect(),t=catalog();
      if(!t.length)return;
      var r=await client.rpc('broodtify_rzt_summary',{p_keys:t.map(function(x){return x.key;})});
      if(r.error)throw r.error;
      if(token!==pendingSummary)return;
      summaries=new Map((r.data||[]).map(function(x){return [x.track_id,x];}));draw();
    }catch(_){/* Local and personal ratings remain usable before migrations. */}
  }
  async function loadMyRatings() {
    if(!sb||!user)return;
    var current=state,id=user.id, originals=Object.assign({},state.votes);
    var r=await sb.rpc('broodtify_my_rzt',{p_keys:catalog().map(function(x){return x.key;})});
    if(!user||user.id!==id||current!==state)return;
    if(r.error)throw r.error;
    (r.data||[]).forEach(function(row){
      if(!validKey.test(row.track_id)||!validVote(row)||state.dirtyVotes.includes(row.track_id)||state.votes[row.track_id]!==originals[row.track_id])return;
      var v={comment:row.comment||''};axes.forEach(function(k){v[k]=row[k];});state.votes[row.track_id]=v;
    });
    save();draw();
  }
  async function loadAccount(){
    if(!sb||!user)return;
    var id=user.id;
    var own=loadMyRatings().catch(function(){});
    var result=await sb.from('broodtify_playlists').select('id,name,description,cover,track_keys,updated_at').eq('user_id',id).order('updated_at',{ascending:false}).limit(50);
    if(!user||user.id!==id)return;
    if(!result.error){
      (result.data||[]).forEach(function(l){
        var local=byId(l.id);
        if(local&&!state.dirtyLists.includes(l.id))state.lists[state.lists.indexOf(local)]=l;
        if(!local)state.lists.push(l);
      });
      save();draw();
    }
    await own;
  }
  function mergeGuest(guest){
    Object.keys(guest.votes).forEach(function(k){if(!(k in state.votes)){state.votes[k]=guest.votes[k];addOnce(state.dirtyVotes,k);}});
    guest.lists.forEach(function(l){if(!byId(l.id)&&state.lists.length<50){state.lists.push(l);addOnce(state.dirtyLists,l.id);}});
    save();draw();
  }
  function queueSync() {
    var account=user;if(!account)return Promise.resolve(false);
    writeChain=writeChain.catch(function(){}).then(async function(){
      if(!user||user.id!==account.id)return false;
      var source=state,id=account.id;
      try{
        var dirtyVotes=source.dirtyVotes.slice(), dirtyLists=source.dirtyLists.slice();
        var failed=false;
        for(var k of dirtyVotes){
          if(!user||user.id!==id||source!==state)return false;
          var vote=source.votes[k], params={p_track_id:k,p_comment:vote.comment||null};
          axes.forEach(function(axis){params['p_'+axis]=vote[axis];});
          try {
            var result=await sb.rpc('broodtify_save_rzt',params);
            if(result.error)throw result.error;
            if(source===state && source.votes[k]===vote){source.dirtyVotes=source.dirtyVotes.filter(function(x){return x!==k;});save();}
          } catch(_) {failed=true;}
        }
        for(var plistId of dirtyLists){
          if(!user||user.id!==id||source!==state)return false;
          var l=byId(plistId);if(!l)continue;
          var snapshot=JSON.stringify(l);
          var saved=await sb.from('broodtify_playlists').upsert(Object.assign({user_id:id},JSON.parse(snapshot)),{onConflict:'id'});
          if(saved.error)throw saved.error;
          if(source===state && JSON.stringify(byId(plistId))===snapshot){source.dirtyLists=source.dirtyLists.filter(function(x){return x!==plistId;});save();}
        }
        if(source!==state)return false;
        if(persistent)note(failed?'Не все оценки синхронизированы. Они остались в браузере.':'Оценки и плейлисты синхронизированы.',failed);
        refreshSummary();
        return !failed;
      }catch(_){if(source===state)note('Не удалось синхронизировать. Изменения остались в браузере.',true);return false;}
    });
    return writeChain;
  }
  async function activateSync(){
    if(syncBusy)return;
    syncBusy=true;syncButton.disabled=true;note('Подключаем синхронизацию…');
    try{
      var guest=read('guest'),client=await connect(),r=await client.auth.getSession();
      if(r.error)throw r.error;
      var session=r.data&&r.data.session;
      if(!session){
        // Avoid signing in a visitor until the owner has applied the ratings migration.
        var support=await client.rpc('broodtify_rzt_summary',{p_keys:[]});
        if(support.error)throw support.error;
        r=await client.auth.signInAnonymously();
        if(r.error)throw r.error;
        session=r.data&&r.data.session;
      }
      if(!session)throw Error('no session');
      setProfile(session.user);await loadAccount();mergeGuest(guest);await queueSync();
    }catch(_){note('Синхронизация пока недоступна. Оценки и плейлисты остаются в браузере.',true);}
    finally{syncBusy=false;syncButton.disabled=false;}
  }
  async function openView(){
    catalogLoading=!!window.BroodTracks && !opened;opened=true;draw();
    if(window.BroodTracks)window.BroodTracks.refresh().then(function(ready){catalogLoading=false;draw();refreshSummary();if(!ready)note('Публичный каталог не ответил. Пока доступны встроенные треки.',true);});
    refreshSummary();
    try{
      var client=await connect(),r=await client.auth.getSession(),session=r.data&&r.data.session;
      if(session && !syncBusy){setProfile(session.user);await loadAccount();await queueSync();}
    }catch(_){/* Unconfigured or offline: use local catalogue state. */}
  }
  addEventListener('view:open',function(e){if(e.detail!==view.id)return;started=true;openView();});
})();
