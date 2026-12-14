/* Integration test on local PGlite only. Run: node tests/broodtify-rls.cjs */
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const { PGlite } = require(process.env.PGLITE_PATH || '@electric-sql/pglite');
const userA = '00000000-0000-4000-8000-000000000001';
const userB = '00000000-0000-4000-8000-000000000002';
const listId = 'c0000000-0000-4000-8000-000000000001';
const uploaded = '12345678-2222-4333-8444-987654321abc';
(async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon,authenticated;
      insert into auth.users values ('${userA}'),('${userB}');
      create table public.music_tracks(id uuid primary key);
      insert into public.music_tracks values ('${uploaded}');`);
    for (const p of ['supabase/supabase_feedback.sql','supabase/broodtify.sql','supabase/supabase_ratings.sql']) {
      const sql = await fs.readFile(p,'utf8');
      await db.exec(sql);await db.exec(sql); // rerunnable without data loss
    }
    const role = async (name,id='') => db.exec("reset role; set request.jwt.claim.sub='"+id+"'; set role "+name+";");
    const denied = async (sql) => assert.rejects(() => db.exec(sql));
    await role('anon');
    await db.exec("insert into public.feedback(category,message,page_url) values ('improvement','отзыв','https://broodmother.ru/')");
    await denied("select * from public.feedback");
    await denied(`insert into public.feedback(category,message,user_id) values ('complaint','spoof','${userB}')`);
    await denied("insert into public.feedback(category,message) values ('invalid','bad category')");
    await denied("insert into public.feedback(category,message) values ('shit','  ')");
    await denied("insert into public.broodtify_ratings(track_key,rating) values ('builtin:02',1)");
    await role('authenticated',userA);
    await db.exec(`insert into public.feedback(category,message,user_id) values ('complaint','мой отзыв','${userA}')`);
    await denied('select id from public.feedback');
    await denied(`insert into public.feedback(category,message,user_id) values ('complaint','not my id','${userB}')`);
    await db.exec(`insert into public.broodtify_ratings(track_key,user_id,rating) values
      ('builtin:02','${userA}', 3),('upload:${uploaded}','${userA}',5)
      on conflict (track_key,user_id) do update set rating=excluded.rating;`);
    await db.exec(`insert into public.broodtify_ratings(track_key,user_id,rating) values ('builtin:02','${userA}',4)
      on conflict (track_key,user_id) do update set rating=excluded.rating;`);
    await denied(`insert into public.broodtify_ratings(track_key,user_id,rating) values ('builtin:04','${userB}',3)`);
    await denied(`insert into public.broodtify_ratings(track_key,user_id,rating) values ('builtin:33','${userA}',3)`);
    await denied(`insert into public.broodtify_ratings(track_key,user_id,rating) values ('builtin:04','${userA}',6)`);
    await db.exec(`insert into public.broodtify_playlists(id,user_id,name,track_keys)
      values ('${listId}','${userA}','мой список',array['builtin:02'])`);
    await db.exec(`insert into public.broodtify_playlists(id,user_id,name,track_keys)
      values ('${listId}','${userA}','мой список',array['builtin:01'])
      on conflict(id) do update set track_keys=excluded.track_keys`);
    await role('authenticated',userB);
    assert.deepEqual((await db.query('select * from public.broodtify_playlists')).rows,[]);
    assert.deepEqual((await db.query('select * from public.broodtify_ratings')).rows,[]);
    await denied(`insert into public.broodtify_playlists(id,user_id,name)
      values ('${listId}','${userB}','перехват') on conflict(id) do update set name=excluded.name`);
    await db.exec(`insert into public.broodtify_ratings(track_key,user_id,rating) values ('builtin:02','${userB}',5)`);
    await role('anon');
    await denied('select * from public.broodtify_ratings');
    await denied('select * from public.broodtify_playlists');
    const aggregate=await db.query("select * from public.broodtify_rating_summary(array['builtin:02'])");
    assert.equal(Number(aggregate.rows[0].average),4.5);
    assert.equal(Number(aggregate.rows[0].votes),2);
    const setVote=(track,n,v=n,comment='null')=>db.exec(
      `select public.broodtify_save_rzt('${track}',${n}::int2,${n}::int2,${n}::int2,${n}::int2,${v}::int2,${comment});`
    );
    const keys="array['builtin:01','builtin:02','upload:"+uploaded+"']";
    await denied("select comment from public.track_ratings");
    await denied("select user_id from public.track_ratings");
    await denied("insert into public.track_ratings(track_id,rhymes,structure,style,charisma,vibe) values ('builtin:02',1,1,1,1,1)");
    await denied("select * from public.broodtify_my_rzt("+keys+")");
    await denied("select public.broodtify_save_rzt('builtin:01',1::int2,1::int2,1::int2,1::int2,1::int2)");
    await role('authenticated',userA);
    await setVote('builtin:01',1,1,"'личная заметка'");
    await setVote('builtin:02',10);
    await setVote('upload:'+uploaded,5,7);
    await assert.rejects(()=>setVote('builtin:09',0));
    await assert.rejects(()=>setVote('builtin:11',10));
    await assert.rejects(()=>setVote('builtin:01',10,10,"repeat('x',501)"));
    await denied("insert into public.track_ratings(track_id,rhymes,structure,style,charisma,vibe,total_score) values ('builtin:04',1,1,1,1,1,90)");
    await denied(`insert into public.track_ratings(track_id,user_id,rhymes,structure,style,charisma,vibe) values ('builtin:04','${userB}',1,1,1,1,1)`);
    const publicRows=(await db.query('select track_id,total_score from public.track_ratings order by track_id')).rows;
    assert.deepEqual(publicRows.map(r=>r.total_score),[6,90,39]);
    const ownA=(await db.query("select * from public.broodtify_my_rzt("+keys+")")).rows;
    assert.equal(ownA.find(r=>r.track_id==='builtin:01').comment,'личная заметка');
    await role('authenticated',userB);
    await db.exec("update public.track_ratings set vibe=10 where track_id='builtin:01'");
    assert.equal((await db.query("select total_score from public.track_ratings where track_id='builtin:01'")).rows[0].total_score,6);
    assert.deepEqual((await db.query("select * from public.broodtify_my_rzt("+keys+")")).rows,[]);
    await setVote('builtin:01',10,10,"'другая заметка'");
    await setVote('builtin:01',10,9);
    assert.equal((await db.query("select * from public.broodtify_my_rzt("+keys+")")).rows.length,1);
    await denied("select comment from public.track_ratings");
    await role('anon');
    const rzt=(await db.query("select * from public.broodtify_rzt_summary("+keys+") where track_id='builtin:01'")).rows[0];
    assert.equal(Number(rzt.votes),2);
    assert.equal(Number(rzt.average),46);
    console.log('SQL PASS: legacy isolation, RZT formula 6..90, one vote per account, public scores, private comments, owner-only writes, feedback & playlist RLS.');

  }finally{await db.close();}
})().catch(err=>{console.error(err);process.exit(1);});
