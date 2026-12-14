/* Loaded only by the explicit loopback preview server, never by the normal site. */
(function(){
  'use strict';
  var tag='broodtify-demo-v1', data={feedback:[],track_ratings:[],broodtify_playlists:[],user:null};
  try{Object.assign(data,JSON.parse(localStorage.getItem(tag)||'{}'));}catch(_){}
  function save(){try{localStorage.setItem(tag,JSON.stringify(data));}catch(_){}}
  function session(){return data.user?{user:data.user}:null;}
  var listeners=[], original=window.fetch;
  window.fetch=function(first,options){
    var u=new URL(typeof first==='string'?first:first.url||String(first),location.href);
    if(u.pathname==='/rest/v1/music_tracks')return original.call(window,'/__bt_public_catalog',{signal:AbortSignal.timeout(16000)});
    return original(first,options);
  };
  window.supabase={createClient:function(){return {
    auth:{
      getSession:async function(){return {data:{session:session()}};},
      onAuthStateChange:function(fn){listeners.push(fn);return {data:{subscription:{unsubscribe:function(){}}}};},
      signInAnonymously:async function(){data.user=data.user||{id:crypto.randomUUID(),is_anonymous:true};save();listeners.forEach(function(fn){fn('SIGNED_IN',session());});return {data:{session:session()}};},
      signOut:async function(){data.user=null;save();listeners.forEach(function(fn){fn('SIGNED_OUT',null);});return {};},
      signInWithPassword:async function(){return {error:{message:'Демо без авторизации админов'}};}
    },
    rpc:async function(name,args){
      if(name==='broodtify_my_rzt'){
        return {data:data.track_ratings.filter(function(r){return data.user&&r.user_id===data.user.id&&args.p_keys.includes(r.track_id);})};
      }
      if(name==='broodtify_save_rzt'){
        if(!data.user)return {error:{message:'Демо без сессии'}};
        var row={track_id:args.p_track_id,user_id:data.user.id,comment:args.p_comment};
        ['rhymes','structure','style','charisma','vibe'].forEach(function(k){row[k]=args['p_'+k];});
        var i=data.track_ratings.findIndex(function(r){return r.track_id===row.track_id&&r.user_id===row.user_id;});
        if(i<0)data.track_ratings.push(row);else data.track_ratings[i]=row;
        save();return {data:null};
      }
      if(name!=='broodtify_rzt_summary')return {data:null};
      var result=(args.p_keys||[]).flatMap(function(k){
        var rows=data.track_ratings.filter(function(r){return r.track_id===k;});
        return rows.length?[{track_id:k,votes:rows.length,average:rows.reduce(function(s,r){
          return s+Math.round((r.rhymes+r.structure+r.style+r.charisma)*1.4*(1+(r.vibe-1)*0.06746));
        },0)/rows.length}]:[];
      });
      return {data:result};
    },
    from:function(name){
      var rows=data[name]||[];
      return {
        select:function(){return {
          order:async function(){return {data:[]};},
          eq:function(k,value){var set=rows.filter(function(r){return r[k]===value;});return {
            maybeSingle:async function(){return {data:null};},
            limit:async function(){return {data:set};},order:function(){return {limit:async function(){return {data:set};}};}
          }; }
        };},
        upsert:async function(row){var i=rows.findIndex(function(r){return name==='broodtify_playlists'?r.id===row.id:r.track_key===row.track_key&&r.user_id===row.user_id;});if(i>=0)rows[i]=row;else rows.push(row);save();return {data:null};},
        insert:async function(row){rows.push(row);save();return {data:null};}
      };
    }
  };}};
  document.addEventListener('DOMContentLoaded',function(){
    var p=document.createElement('p');p.className='bt-note';
    p.textContent='Демо читает публичный каталог. Отзывы, оценки и плейлисты остаются в браузере.';
    var status=document.getElementById('btStatus');if(status)status.parentElement.insertBefore(p,status);
    var form=document.getElementById('broodFeedbackForm');if(form)form.insertBefore(p.cloneNode(true),document.getElementById('btFeedbackStatus'));
  });
})();
