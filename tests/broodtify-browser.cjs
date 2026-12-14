/* Local integration test. Start a static server and set BT_TEST_URL (default http://127.0.0.1:8413).
   External network is blocked, and every Supabase read/write is a test double. */
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const root=process.env.BT_TEST_URL||'http://127.0.0.1:8413';
const uid='00000000-0000-4000-8000-000000000001';
const uploaded='12345678-2222-4333-8444-987654321abc';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--no-sandbox','--autoplay-policy=user-gesture-required']});
 const errors=[];
 try{
 async function page(options){
  const p=await b.newPage({...options,reducedMotion:'reduce'});
  const catalogRows=[{id:uploaded,title:'Арена тест',path:uploaded+'.mp3',created_at:'2026-12-14T00:00:00Z'}];
  await p.exposeFunction('testMediaSaved',row=>{catalogRows.unshift({...row,id:row.path.slice(0,-4),created_at:'2026-12-15T00:00:00Z'});});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===root)return r.continue();
   if(u.pathname==='/rest/v1/music_tracks')return r.fulfill({json:catalogRows,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey'}});
   return r.abort();
  });
  await p.addInitScript(({uid})=>{
   localStorage.setItem('cookiesAccepted','1');
   const NativeAudio=window.Audio;
   window.Audio=function(...args){const media=new NativeAudio(...args);(window.testAudio??=[]).push(media);return media;};
   const table={track_ratings:[],broodtify_playlists:[],feedback:[],music_tracks:[]};
   let session=null,listeners=[];
   window.testBt={table,failFeedback:false,failRating:false,authChanges:[],mp3:[]};
   window.supabase={createClient:()=>({
    auth:{getSession:async()=>({data:{session}}),
     onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}};},
     signInAnonymously:async()=>{session={user:{id:uid,is_anonymous:true}};listeners.forEach(f=>f('SIGNED_IN',session));return {data:{session}};},
     signInWithPassword:async()=>{session={user:{id:uid,is_anonymous:false}};listeners.forEach(f=>f('SIGNED_IN',session));return {data:{session}};},
     signOut:async()=>{testBt.authChanges.push('out');session=null;listeners.forEach(f=>f('SIGNED_OUT',null));return {};}},
    storage:{from:bucket=>({
      async upload(path,file){if(bucket!=='brood-music'||session?.user.is_anonymous!==false)throw Error('wrong upload permission');testBt.mp3.push({path,bytes:file.size});return {data:{path}};},
      async remove(){throw Error('test must not delete any uploaded tracks');}
    })},
    rpc:async(name,params)=>{
     const rows=table.track_ratings;
     if(name==='broodtify_my_rzt')return {data:rows.filter(r=>r.user_id===session?.user.id&&params.p_keys.includes(r.track_id))};
     if(name==='broodtify_save_rzt'){
      if(!session||testBt.failRating)return {error:{code:'TEST_OFFLINE'}};
      const {p_track_id:track_id,p_comment:comment,p_rhymes:rhymes,p_structure:structure,p_style:style,p_charisma:charisma,p_vibe:vibe}=params;
      const row={track_id,user_id:session.user.id,comment,rhymes,structure,style,charisma,vibe};
      const i=rows.findIndex(x=>x.track_id===track_id&&x.user_id===row.user_id);
      if(i<0)rows.push(row);else rows[i]=row;
      return {data:null};
     }
     if(name!=='broodtify_rzt_summary')throw Error('wrong RPC '+name);
     return {data:params.p_keys.includes('builtin:01')?[{track_id:'builtin:01',votes:10,average:78.25}]:[]};
    },
    from:name=>{
     if(name==='admins') return {select:()=>({eq:()=>({maybeSingle:async()=>({data:session?.user.is_anonymous===false?{role:'admin'}:null})})})};
     if(name==='photos')return {select:()=>({order:async()=>({data:[]})})};
     if(!Object.hasOwn(table,name))throw Error('unexpected table '+name);
     return {
      select(){return {eq(_,id){const result={data:table[name].filter(x=>x.user_id===id)};return {limit:async()=>result,order:()=>({limit:async()=>result})};}};},
      async upsert(value){const a=table[name],i=a.findIndex(x=>name==='broodtify_playlists'?x.id===value.id:x.track_key===value.track_key&&x.user_id===value.user_id);if(i<0)a.push(value);else a[i]=value;return {data:null};},
      async insert(value){if(name==='feedback'&&testBt.failFeedback)return {error:{code:'PGRST205'}};table[name].push(value);if(name==='music_tracks')await window.testMediaSaved(value);return {data:null};}
     };
    }
   })};
  },{uid});
  p.on('pageerror',err=>errors.push(err.message));
  return p;
 }
 const p=await page({viewport:{width:1366,height:850}});
 await p.goto(root+'/',{waitUntil:'domcontentloaded'});
 const homeCard=p.locator('#menu .menu-btn#broodtifyBtn');
 assert.equal(await homeCard.count(),1);
 assert.equal(await p.locator('#musicView, #menu [data-view=musicView]').count(),0);
 assert.equal(await p.locator('.odin #broodtifyBtn').count(),0);
 await p.waitForFunction(()=>{const img=document.querySelector('#broodtifyBtn img');return img?.complete&&img.naturalWidth>0;});
 assert.equal(await homeCard.locator('img').getAttribute('src'),'avatar.webp');
 await homeCard.click();
 await p.locator('#broodtifyView').waitFor();
 await p.locator('#btTracks .bt-row').first().waitFor();
 await p.waitForFunction(()=>document.querySelector('#btTracks .bt-row strong')?.textContent==='Арена тест');
 await p.selectOption('#btSort','rating');
 await p.waitForFunction(()=>document.querySelector('#btTracks .bt-row').dataset.src==='music/01.mp3');
 await p.selectOption('#btSort','new');
 await p.fill('#btSearch','снайпер');
 assert.equal(await p.locator('#btTracks .bt-row').count(),1);
 const modal = p.locator('#btRatingDialog'), sliders=modal.locator('input[type=range]');
 await p.locator('#btTracks [data-bt=rate]').click();
 await modal.waitFor();
 assert.equal(await modal.locator('#btRatingName').innerText(),'снайпер');
 assert.equal(await sliders.count(),5);
 for(const slider of await sliders.all())await slider.press('Home');
 assert.equal(await modal.locator('#btRatingPoints').innerText(),'6');
 for(const slider of await sliders.all())await slider.press('End');
 assert.equal(await modal.locator('#btRatingPoints').innerText(),'90');
 assert.equal(await modal.locator('#btRatingTotal').getAttribute('data-tier'),'high');
 await modal.locator('textarea').fill('Отличный вайб!');
 if(process.env.BT_RZT_SHOT)await p.screenshot({path:process.env.BT_RZT_SHOT,animations:'disabled'});
 await modal.locator('[type=submit]').click();
 assert.equal(await p.locator('#btTracks .bt-score').innerText(),'Твой: 90');
 await p.locator('#btTracks [data-bt=play]').click();
 await p.waitForFunction(()=>BMusic.current.playing&&BMusic.current.title==='снайпер'&&BMusic.current.elapsed>.16);
 await p.locator('#btPlayer [data-bt=rate-now]').click();
 assert.equal(await modal.locator('textarea').inputValue(),'Отличный вайб!');
 await modal.locator('input[name=vibe]').press('ArrowLeft');
 assert.equal(await modal.locator('#btRatingPoints').innerText(),'86');
 await modal.locator('[type=submit]').click();
 const beforePause=await p.evaluate(()=>BMusic.current.elapsed);
 await p.locator('#btTracks [data-bt=play]').click();
 await p.waitForFunction(()=>!BMusic.current.playing);
 const paused=await p.evaluate(()=>BMusic.current.elapsed);assert(paused>=beforePause&&paused>0);
 await p.locator('#btTracks [data-bt=play]').click();
 await p.waitForFunction(t=>BMusic.current.playing&&BMusic.current.elapsed>=t,paused);
 await p.locator('#btSearch').focus();
 await p.keyboard.press('Space');assert(await p.evaluate(()=>BMusic.current.playing));
 await p.locator('#btSearch').fill('снайпер');
 await p.locator('#btHeroTitle').click();
 await p.keyboard.press('Space');await p.waitForFunction(()=>!BMusic.current.playing);
 await p.keyboard.press('Space');await p.waitForFunction(()=>BMusic.current.playing);
 await p.locator('#btPlayer [data-bt=mute]').click();assert(await p.evaluate(()=>BMusic.siteControls.muted&&BMusic.current.playing));
 await p.locator('#btPlayer [data-bt=mute]').click();
 await p.locator('#btPlayer [data-bt=repeat]').click();
 const repeatButton=p.locator('#btPlayer [data-bt=repeat]');
 assert.equal(await repeatButton.getAttribute('aria-pressed'),'true');
 assert.equal(await repeatButton.getAttribute('title'),'Повтор очереди');
 assert.equal(await repeatButton.evaluate(e=>{const c=getComputedStyle(e,'::after');return c.width+' '+c.height+' '+c.opacity;}),'4px 4px 1');
 await repeatButton.click();
 assert.equal(await repeatButton.getAttribute('title'),'Повтор одного трека');
 assert(await repeatButton.locator('.bt-repeat-one').isVisible());
 await p.evaluate(()=>testAudio.find(a=>a.src.endsWith('/music/04.mp3')).dispatchEvent(new Event('ended')));
 assert.equal(await p.evaluate(()=>BMusic.current.src),'music/04.mp3');
 await repeatButton.click();
 assert.equal(await repeatButton.getAttribute('title'),'Повтор: выкл');
 assert.equal(await repeatButton.evaluate(e=>getComputedStyle(e,'::after').opacity),'0');
 const shuffleButton=p.locator('#btPlayer [data-bt=shuffle]');
 await shuffleButton.click();assert.equal(await shuffleButton.getAttribute('title'),'Перемешивание: вкл');
 await shuffleButton.click();assert.equal(await shuffleButton.getAttribute('title'),'Перемешивание: выкл');
 await p.locator('#btPlayer [data-bt=queue]').click();
 assert.equal(await p.locator('#btQueueTracks .bt-row').count(),1);
 await p.locator('#btQueue [data-dialog-close]').click();

 const menu=p.locator('#btActionsMenu');
 const track=(title)=>p.locator('#btTracks .bt-row').filter({hasText:title});
 const desktopMore=track('снайпер').locator('[data-bt=track-menu]');
 await p.mouse.move(1,1);
 assert.equal(await desktopMore.evaluate(e=>getComputedStyle(e).opacity),'0');
 await track('снайпер').hover();
 await desktopMore.click();
 await menu.waitFor();
 assert.equal(await menu.locator('[data-bt=menu-remove]').isVisible(),false);
 await p.keyboard.press('Escape');
 assert.equal(await menu.isVisible(),false);
 assert(await desktopMore.evaluate(e=>document.activeElement===e));
 await desktopMore.click();
 await p.mouse.click(2,2);
 assert.equal(await menu.isVisible(),false);
 await p.locator('#btSearch').fill('О бруде');
 await track('О бруде').hover();await track('О бруде').locator('[data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-next]').click();
 await p.getByText('Трек добавлен следующим в очередь',{exact:true}).waitFor();
 await p.locator('#btSearch').fill('выводы');
 await track('выводы').hover();await track('выводы').locator('[data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-add]').click();
 await p.locator('#btPlayer [data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-add]').click(); // Current track must add a distinct occurrence.
 await shuffleButton.click();await shuffleButton.click();
 await p.locator('#btPlayer [data-bt=queue]').click();
 assert.deepEqual(await p.locator('#btQueueTracks article').evaluateAll(rows=>rows.map(r=>r.dataset.src)),
  ['music/04.mp3','music/03.mp3','music/08.mp3','music/04.mp3']);
 assert.equal(await p.locator('#btQueueTracks [aria-current=true]').count(),1);
 await p.locator('#btQueue [data-dialog-close]').click();
 await p.evaluate(()=>testAudio.find(a=>a.src.endsWith('/music/04.mp3')).dispatchEvent(new Event('ended')));
 await p.waitForFunction(()=>BMusic.current.src==='music/03.mp3'&&BMusic.current.queueIndex===1);
 await p.locator('#btPlayer [data-bt=next]').click();
 await p.waitForFunction(()=>BMusic.current.src==='music/08.mp3'&&BMusic.current.queueIndex===2);
 await p.locator('#btPlayer [data-bt=next]').click();
 await p.waitForFunction(()=>BMusic.current.src==='music/04.mp3'&&BMusic.current.queueIndex===3);
 await repeatButton.click();
 await p.evaluate(()=>testAudio.find(a=>a.src.endsWith('/music/04.mp3')).dispatchEvent(new Event('ended')));
 await p.waitForFunction(()=>BMusic.current.src==='music/04.mp3'&&BMusic.current.queueIndex===0);
 await repeatButton.click();await repeatButton.click();

 await p.locator('#btSearch').fill('Арена тест');
 await track('Арена тест').hover();
 await track('Арена тест').locator('[data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-rate]').click();
 assert.equal(await modal.locator('#btRatingName').innerText(),'Арена тест');
 for(const slider of await sliders.all())await slider.press('Home');
 await modal.locator('[type=submit]').click();
 await p.locator('#btTabRated').click();
 assert.deepEqual(await p.locator('#btRatedTracks strong').allInnerTexts(),['снайпер','Арена тест']);
 assert.equal(await p.locator('#btRatedTracks strong').allInnerTexts().then(x=>x[0]),'снайпер');
 assert.equal(await p.evaluate(()=>BMusic.current.playing),true);
 await p.locator('#btTabLists').click();
 await p.locator('#btLists [data-bt=create]').click();
 await p.waitForFunction(()=>{const r=document.getElementById('btCreate').getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)<3&&Math.abs(r.y+r.height/2-innerHeight/2)<4;});
 await p.locator('#btCreateForm input[name=name]').fill('После катки');
 await p.locator('#btCreateForm textarea').fill('Вечерний плейлист');
 await p.locator('#btCreateForm input[name=cover]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1cAAAAASUVORK5CYII=','base64')});
 await p.locator('#btCreateForm [type=submit]').click();
 await p.locator('#btPlaylists .bt-card').waitFor();assert.equal(await p.locator('#btPlaylists img').count(),1);
 await p.locator('#btTabAll').click();
 await track('снайпер').hover();
 await track('снайпер').locator('[data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-playlist]').click();
 await p.waitForFunction(()=>{const r=document.getElementById('btTrackMenu').getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)<3&&Math.abs(r.y+r.height/2-innerHeight/2)<4;});
 await p.locator('#btTrackListChoices [data-bt=toggle-list]').click();
 assert.equal(await p.locator('#btTrackListChoices [data-bt=toggle-list]').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('#btTrackListChoices .bt-list-check').innerText(),'✓');
 await p.locator('#btTrackMenu [data-dialog-close]').click();
 await p.locator('#btTabLists').click();await p.locator('#btPlaylists .bt-card-open').click();
 assert.equal(await p.locator('#btDetailsTracks strong').innerText(),'снайпер');
 await p.locator('#btDetailsTracks [data-bt=play]').click();await p.waitForFunction(()=>!BMusic.current.playing);
 await p.locator('#btDetailsTracks [data-bt=play]').click();await p.waitForFunction(()=>BMusic.current.playing);
 await p.locator('#btDetailsTracks article').hover();
 await p.locator('#btDetailsTracks [data-bt=track-menu]').click();
 await menu.locator('[data-bt=menu-remove]').click();
 assert.equal(await p.locator('#btDetailsTracks .bt-row').count(),0);

 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#btTabRated').click();assert.equal(await p.locator('#btRatedTracks strong').first().innerText(),'снайпер');
 await p.locator('#btTabLists').click();assert.equal(await p.locator('#btPlaylists .bt-card strong').innerText(),'После катки');
 await p.locator('#btSync').click();
 await p.waitForFunction(()=>testBt.table.track_ratings.length===2 && testBt.table.broodtify_playlists.length===1);
 await p.locator('#btTabRated').click();
 await p.locator('#btRatedTracks article').filter({hasText:'снайпер'}).locator('[data-bt=rate]').click();
 assert.equal(await modal.locator('textarea').inputValue(),'Отличный вайб!');
 await modal.locator('input[name=vibe]').press('Home');
 await p.evaluate(()=>testBt.failRating=true);
 await modal.locator('[type=submit]').click();
 await p.getByText('Не все оценки синхронизированы.',{exact:false}).waitFor();
 await p.evaluate(()=>testBt.failRating=false);
 await p.locator('#btSync').click();
 await p.waitForFunction(()=>testBt.table.track_ratings.length===2 && testBt.table.track_ratings.some(r=>r.comment==='Отличный вайб!'&&r.vibe===1));
 assert.deepEqual(await p.evaluate(()=>testBt.authChanges),[]);
 assert.equal(await p.locator('#broodtifyView [data-feedback]').count(),0);
 await p.locator('#sheetBack').click();await p.locator('footer [data-feedback]').click();
 await p.locator('input[name=category][value=complaint]').check();
 await p.locator('#broodFeedback textarea').fill('Нужны ещё треки');
 await p.evaluate(()=>testBt.failFeedback=true);
 await p.locator('#broodFeedback [type=submit]').click();
 await p.getByText('Текст остался в форме.',{exact:false}).waitFor();
 assert.equal(await p.locator('#broodFeedback textarea').inputValue(),'Нужны ещё треки');
 await p.evaluate(()=>testBt.failFeedback=false);
 await p.locator('#broodFeedback [type=submit]').click();
 await p.locator('#btFeedbackToast').waitFor();
 assert.equal(await p.locator('#broodFeedback textarea').inputValue(),'');
 assert.deepEqual(await p.evaluate(()=>testBt.table.feedback[0]),{category:'complaint',message:'Нужны ещё треки',user_id:uid,page_url:root+'/'});
 if(process.env.BT_SHOT) {
   await p.locator('#broodtifyBtn').click();
   await p.locator('#btTabAll').click();
   await p.locator('#btSearch').fill('');
   await p.waitForTimeout(500);
   await p.screenshot({path:process.env.BT_SHOT,animations:'disabled'});
 }
 if(await p.locator('#broodtifyView').isVisible())await p.locator('#sheetBack').click();
 await p.locator('#menu [data-view=gamesView]').click();await p.locator('#egoArenaLink').waitFor();
 await p.close();
 const m=await page({...devices['iPhone 13'],viewport:{width:390,height:650},deviceScaleFactor:1});
 await m.goto(root+'/',{waitUntil:'domcontentloaded'});
 await m.waitForFunction(()=>!document.documentElement.classList.contains('web-pending'));
 const pre=await m.evaluate(()=>({web:document.documentElement.classList.contains('web'),w:innerWidth,scroll:document.scrollingElement.scrollHeight,h:innerHeight}));
 await m.locator('.bm-m-open').click();
 await m.locator('.bm-m-import').click();
 await m.locator('#btPlayer').waitFor();
 assert(await m.locator('#btCatalogAdmin').evaluate(e=>e.open));
 await m.locator('#btCatalogAdmin summary').click();
 await m.waitForFunction(()=>{const r=document.getElementById('btPlayer').getBoundingClientRect();return r.right<=innerWidth+.01&&r.bottom<=innerHeight+.01&&r.top>0;});
 await m.locator('#btTracks article[data-src="music/04.mp3"] [data-bt=play]').click();
 const smallMore=m.locator('#btTracks [data-bt=track-menu]').first();
 assert.equal(await smallMore.evaluate(e=>getComputedStyle(e).opacity),'1');
 await m.locator('#btPlayer [data-bt=track-menu]').click();
 const mmenu=m.locator('#btActionsMenu');await mmenu.waitFor();
 assert(await mmenu.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+1;}));
 await mmenu.locator('[data-bt=menu-rate]').click();

 const mm=m.locator('#btRatingDialog');await mm.waitFor();
 assert(await mm.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+1;}));
 if(process.env.BT_RZT_MOBILE)await m.screenshot({path:process.env.BT_RZT_MOBILE,animations:'disabled'});
 await mm.locator('[data-dialog-close]').click();
 await m.locator('#btPlayer [data-bt=now-playing]').click();
 await m.locator('#btNowView').waitFor();
 assert(await m.locator('#btNowView').evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=innerWidth-1&&r.height>=innerHeight-1;}));
 await m.locator('#btNowView [data-bt=rate-now]').click();
 await mm.waitFor();await mm.locator('[data-dialog-close]').click();
 assert(await m.locator('#btNowView').isVisible());
 await m.locator('#btNowView [data-bt=track-menu]').click();
 await mmenu.locator('[data-bt=menu-add]').click();
 assert(await m.locator('#btNowView #btQueueToast').isVisible());
 await m.locator('#btNowView [data-dialog-close]').click();
 const admin=await page({viewport:{width:1366,height:850}});
 await admin.goto(root+'/#music',{waitUntil:'domcontentloaded'});
 await admin.locator('#broodtifyView').waitFor();
 assert(admin.url().endsWith('#broodtify'));
 await admin.getByRole('button',{name:'Загрузить свой трек',exact:false}).click();
 await admin.waitForFunction(()=>document.getElementById('btUploadTrack').getAttribute('aria-expanded')==='true');
 assert(await admin.locator('#trackLogin').evaluate(e=>e===document.activeElement));
 assert.equal(await admin.locator('#trackUpload').isVisible(),false);
 await admin.locator('#trackLogin').click();
 await admin.locator('#loginName').fill('local-test');
 await admin.locator('#loginPass').fill('local-test-password');
 await admin.locator('#loginForm [type=submit]').click();
 await admin.locator('#trackUpload').waitFor();
 assert.equal(await admin.locator('#trackList li').count(),1);
 await admin.locator('#trackFile').setInputFiles({name:'Мок MP3.mp3',mimeType:'audio/mpeg',buffer:Buffer.from([73,68,51,3,0,0])});
 await admin.locator('#trackUpload [type=submit]').click();
 await admin.getByText('Добавлен: Мок MP3',{exact:true}).waitFor();
 assert.equal(await admin.locator('#trackList li').count(),2);
 assert.equal(await admin.locator('#btTracks article').count(),11);
 assert.equal(await admin.evaluate(()=>testBt.mp3.length),1);
 await admin.locator('#trackLogout').click();
 await admin.locator('#trackUpload').waitFor({state:'hidden'});
 assert.equal(await admin.locator('#btTracks article').count(),11);
 assert.deepEqual(errors,[]);
 console.log({pre,search:true,aggregateSort:true,rating:true,likedAfterReload:true,playbackPersists:true,playlistCover:true,addRemove:true,syncMock:true,feedbackErrorAndSuccess:true,spaceAndRowToggle:true,centeredDialogs:true,fullscreenPlayer:true,mobile:true,queueDuplicatesAndAutoRepeat:true,contextMenu:true,existingGames:true,unifiedCatalog:true,mp3AdminMock:true,legacyMusicHash:true});
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1);});
