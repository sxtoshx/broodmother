/* Фото и вход для админов. Бэкенд: Supabase (см. SETUP.md).
   Заполните две строки ниже: ключи из Project Settings → API.
   Anon-ключ публичный по задумке: права защищены правилами в supabase/setup.sql. */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://jvtfesteizjephsylmhp.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_KEX1tEDh_-_hpCkKjnwz_w_qk1Q3K4F';

  var LOGIN_DOMAIN = 'broodmother.ru'; // логин «bepis» превращается в bepis@broodmother.ru
  var BUCKET = 'photos', MAX_SIDE = 2000, MAX_BYTES = 10 * 1024 * 1024;
  var SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var ROLE_NAME = { bepis: 'бепис', admin: 'админ' };

  var $ = function (id) { return document.getElementById(id); };
  var gallery = $('gallery'), drop = $('drop'), fileInput = $('fileInput'), pickBtn = $('pickBtn'),
      upStatus = $('upStatus'), whoText = $('whoText'), loginBtn = $('loginBtn'), logoutBtn = $('logoutBtn'),
      wrap = $('loginWrap'), form = $('loginForm'), errEl = $('loginErr'), lb = $('lightbox'),
      lbImg = lb.querySelector('img');
  var sb = null, role = null, photos = [], started = false, lastFocus = null, reloadTimer = 0;
  var clientPromise = null, sessionRevision = 0;

  function uid() {
    return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function loadSdk() {
    return new Promise(function (res, rej) {
      if (window.supabase) return res();
      var s = document.createElement('script');
      s.src = SDK; s.onload = res; s.onerror = function () { rej(new Error('sdk')); };
      document.head.appendChild(s);
    });
  }
  function note(text) {
    gallery.textContent = '';
    var p = document.createElement('p');
    p.className = 'media-placeholder gallery-empty';
    p.textContent = text;
    gallery.appendChild(p);
  }

  function connect() {
    if (!clientPromise) {
      clientPromise = loadSdk().then(function () {
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        sb.auth.onAuthStateChange(function (_e, session) { setTimeout(function () { applySession(session); }, 0); });
        return sb;
      }).catch(function (error) { clientPromise = null; throw error; });
    }
    return clientPromise;
  }
  window.BroodMedia = {
    connect: connect,
    openLogin: function () { openLogin(); },
    logout: function () { if (sb) sb.auth.signOut(); },
    get role() { return role; },
    url: SUPABASE_URL,
    publishableKey: SUPABASE_KEY
  };

  /* ---------- запуск при первом открытии раздела ---------- */
  async function start() {
    if (started) return;
    started = true;
    if (!SUPABASE_URL || !SUPABASE_KEY) {
      note('Галерея ещё не подключена. Владелец сайта: заполните js/photos.js по инструкции из SETUP.md.');
      loginBtn.disabled = true;
      return;
    }
    note('Загружаю фото…');
    try { await connect(); }
    catch (e) { started = false; note('Не удалось загрузить библиотеку. Проверьте соединение и откройте раздел заново.'); return; }
    await load();
    sb.channel('photos-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'photos' }, function () {
        clearTimeout(reloadTimer); reloadTimer = setTimeout(load, 250);
      }).subscribe();
  }

  /* ---------- сессия и роли ---------- */
  async function applySession(session) {
    var revision = ++sessionRevision;
    role = null;
    // Anonymous listeners can personalise BROODTIFY but never receive media-admin rights.
    if (session && !session.user.is_anonymous) {
      var r = await sb.from('admins').select('role').eq('user_id', session.user.id).maybeSingle();
      if (revision !== sessionRevision) return;
      role = !r.error && r.data && Object.hasOwn(ROLE_NAME, r.data.role) ? r.data.role : null;
      if (!role) {
        errEl.textContent = r.error ? 'Не удалось проверить права админа.' : 'У этого аккаунта нет прав админа.';
        await sb.auth.signOut();
        return;
      }
      if (!wrap.hidden) closeLogin();
    }
    renderWho();
    if (started) render();
    dispatchEvent(new CustomEvent('brood:media-role'));
  }
  function renderWho() {
    var on = !!role;
    drop.hidden = !on; loginBtn.hidden = on; logoutBtn.hidden = !on;
    whoText.textContent = on ? 'Вы вошли как ' + ROLE_NAME[role] : '';
  }

  /* ---------- галерея ---------- */
  async function load() {
    var r = await sb.from('photos').select('id,path,role,created_at').order('created_at', { ascending: false });
    if (r.error) { note('Не удалось загрузить фото. Обновите страницу.'); return; }
    photos = r.data; render();
  }
  function render() {
    if (!sb) return;
    gallery.textContent = '';
    if (!photos.length) { note(role ? 'Здесь пока пусто. Загрузите первое фото.' : 'Фото пока нет. Загляните позже.'); return; }
    var frag = document.createDocumentFragment();
    photos.forEach(function (p) {
      var url = sb.storage.from(BUCKET).getPublicUrl(p.path).data.publicUrl;
      var fig = document.createElement('figure'); fig.className = 'shot';
      var open = document.createElement('button'); open.type = 'button'; open.className = 'open'; open.setAttribute('aria-label', 'Открыть фото');
      var img = document.createElement('img'); img.src = url; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      open.appendChild(img);
      open.addEventListener('click', function () { openLightbox(url, img); });
      var cap = document.createElement('figcaption');
      var d = document.createElement('span');
      d.textContent = new Date(p.created_at).toLocaleDateString('ru-RU');
      cap.appendChild(d);
      if (role) {
        var del = document.createElement('button'); del.type = 'button'; del.className = 'ui-btn del'; del.textContent = 'Удалить';
        if (window.loudBtn) window.loudBtn(del);
        del.addEventListener('click', function () {
          if (!del.classList.contains('sure')) {
            del.classList.add('sure'); del.textContent = 'Точно удалить?';
            setTimeout(function () { del.classList.remove('sure'); del.textContent = 'Удалить'; }, 3000);
            return;
          }
          removePhoto(p, del);
        });
        cap.appendChild(del);
      }
      fig.appendChild(open); fig.appendChild(cap); frag.appendChild(fig);
    });
    gallery.appendChild(frag);
    if (window.SiteMotion) window.SiteMotion.group(gallery, '.shot');
  }
  async function removePhoto(p, btn) {
    btn.disabled = true;
    var r = await sb.from('photos').delete().eq('id', p.id);
    if (r.error) { btn.disabled = false; upStatus.textContent = 'Не удалось удалить фото: ' + r.error.message; return; }
    await sb.storage.from(BUCKET).remove([p.path]);
    photos = photos.filter(function (x) { return x.id !== p.id; });
    render();
  }

  /* ---------- загрузка ---------- */
  async function prepare(file) {
    if (!/^image\//.test(file.type)) throw new Error('это не изображение');
    if (file.type === 'image/gif') {
      if (file.size > MAX_BYTES) throw new Error('GIF больше 10 МБ');
      return { blob: file, ext: 'gif', type: 'image/gif' };
    }
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { throw new Error('формат не поддерживается браузером'); }
    var k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)),
        w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    var blob = await new Promise(function (r) { c.toBlob(r, 'image/webp', 0.86); });
    if (blob && blob.type === 'image/webp') return { blob: blob, ext: 'webp', type: 'image/webp' };
    blob = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.88); });
    return { blob: blob, ext: 'jpg', type: 'image/jpeg' };
  }
  async function upload(files) {
    var list = [].slice.call(files || []);
    if (!role || !list.length) return;
    var ok = 0, fails = [];
    pickBtn.disabled = true;
    for (var i = 0; i < list.length; i++) {
      upStatus.textContent = 'Загружаю ' + (i + 1) + ' из ' + list.length + '…';
      try {
        var f = await prepare(list[i]), path = uid() + '.' + f.ext;
        var u = await sb.storage.from(BUCKET).upload(path, f.blob, { contentType: f.type, cacheControl: '31536000' });
        if (u.error) throw u.error;
        var ins = await sb.from('photos').insert({ path: path, role: role });
        if (ins.error) { await sb.storage.from(BUCKET).remove([path]); throw ins.error; }
        ok++;
      } catch (e) { fails.push(list[i].name + ': ' + (e.message || 'ошибка')); }
    }
    pickBtn.disabled = false; fileInput.value = '';
    upStatus.textContent = (ok ? 'Загружено: ' + ok + '. ' : '') + (fails.length ? 'Не загружено: ' + fails.join('; ') : '');
    await load();
  }
  pickBtn.addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () { upload(fileInput.files); });
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); });
  });
  drop.addEventListener('drop', function (e) { upload(e.dataTransfer.files); });

  /* ---------- вход ---------- */
  var loginRun = 0, loginClosing = false;
  function openLogin() {
    loginRun++; loginClosing = false;
    lastFocus = document.activeElement; errEl.textContent = ''; wrap.hidden = false; $('loginName').focus();
    if (window.SiteMotion) window.SiteMotion.enter(form);
  }
  function closeLogin() {
    if (loginClosing || wrap.hidden) return;
    loginClosing = true;
    var run = ++loginRun;
    var finish = function () {
      if (run !== loginRun) return;
      wrap.hidden = true; form.reset(); loginClosing = false;
      if (lastFocus && lastFocus.isConnected) lastFocus.focus({preventScroll:true});
    };
    if (window.SiteMotion) window.SiteMotion.exit(form).then(finish); else finish();
  }
  loginBtn.addEventListener('click', openLogin);
  $('loginCancel').addEventListener('click', closeLogin);
  wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) closeLogin(); });
  logoutBtn.addEventListener('click', function () { if (sb) sb.auth.signOut(); });
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var name = $('loginName').value.trim().toLowerCase(), pass = $('loginPass').value;
    if (!name || !pass) { errEl.textContent = 'Введите логин и пароль.'; return; }
    var btn = form.querySelector('[type=submit]');
    btn.disabled = true; errEl.textContent = '';
    try {
      await connect();
      var r = await sb.auth.signInWithPassword({ email: name.indexOf('@') > -1 ? name : name + '@' + LOGIN_DOMAIN, password: pass });
      if (r.error) errEl.textContent = /invalid/i.test(r.error.message) ? 'Неверный логин или пароль.' : 'Не удалось войти. Попробуйте ещё раз.';
    } catch (e) {
      errEl.textContent = 'Не удалось подключиться к серверу. Попробуйте ещё раз.';
    } finally { btn.disabled = false; }
  });

  /* ---------- просмотр ---------- */
  var photoRun = 0, photoClosing = false, photoFocus = null;
  function openLightbox(url, source) {
    var from = source.getBoundingClientRect();
    var run = ++photoRun;
    photoClosing = false; photoFocus = source.closest('button');
    if (window.SiteMotion) window.SiteMotion.cancel(lbImg);
    lb.classList.remove('bm-photo-in');
    lbImg.onload = null;
    lbImg.src = url;
    lb.hidden = false;
    lb.querySelector('button').focus({preventScroll:true});
    if (document.documentElement.matches('.fx-muted,.serious')) return;
    function enter() {
      if (run !== photoRun || lb.hidden || !lbImg.naturalWidth) return;
      var to = lbImg.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height) return;
      lbImg.style.setProperty('--photo-x', (from.left + from.width / 2 - to.left - to.width / 2) + 'px');
      lbImg.style.setProperty('--photo-y', (from.top + from.height / 2 - to.top - to.height / 2) + 'px');
      lbImg.style.setProperty('--photo-scale', Math.min(1, Math.max(.12, Math.min(from.width / to.width, from.height / to.height))));
      lb.classList.add('bm-photo-in');
    }
    if (lbImg.complete) enter();
    else lbImg.onload = enter;
  }
  function closeLightbox() {
    if (photoClosing || lb.hidden) return;
    photoClosing = true;
    var run = ++photoRun;
    lbImg.onload = null;
    var finish = function () {
      if (run !== photoRun) return;
      lb.hidden = true; photoClosing = false; lbImg.removeAttribute('src');
      lb.classList.remove('bm-photo-in');
      if (photoFocus && photoFocus.isConnected) photoFocus.focus({preventScroll:true});
    };
    var destination = null;
    if (photoFocus && photoFocus.isConnected) {
      var source = photoFocus.getBoundingClientRect(), target = lbImg.getBoundingClientRect();
      if (source.width && target.width && source.bottom > 0 && source.top < innerHeight) {
        destination = 'translate(' + (source.left + source.width/2 - target.left - target.width/2) +
          'px,' + (source.top + source.height/2 - target.top - target.height/2) +
          'px) scale(' + Math.min(source.width/target.width,source.height/target.height) + ')';
      }
    }
    if (window.SiteMotion) window.SiteMotion.exit(lbImg,destination).then(finish); else finish();
  }
  lb.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab' && (!lb.hidden || !wrap.hidden)) {
      var container = !lb.hidden ? lb : form;
      var buttons = [].slice.call(container.querySelectorAll('button:not(:disabled),input:not(:disabled)'));
      var first = buttons[0], last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if (e.key !== 'Escape') return;
    if (!lb.hidden) closeLightbox();
    else if (!wrap.hidden) closeLogin();
  });

  addEventListener('view:open', function (e) { if (e.detail === 'photosView') start(); });
})();
