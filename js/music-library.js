/* Публичный список треков и админская загрузка через тот же вход, что у фото. */
(function () {
  'use strict';
  var media = window.BroodMedia, player = window.BMusic;
  var view = document.getElementById('btCatalogAdmin');
  if (!media || !player || !view) return;

  var bucket = 'brood-music', maxBytes = 20 * 1024 * 1024;
  var validPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/;
  var list = view.querySelector('#trackList'), manager = view.querySelector('#trackManage');
  var form = view.querySelector('#trackUpload'), titleInput = view.querySelector('#trackTitle');
  var fileInput = view.querySelector('#trackFile'), submit = form.querySelector('button');
  var login = view.querySelector('#trackLogin'), logout = view.querySelector('#trackLogout');
  var status = view.querySelector('#trackStatus');
  var uploadButton = document.getElementById('btUploadTrack');
  var uploaded = [], fetchedAt = 0, pending = null, catalogReady = false, deleting = false;
  var started = false;

  function note(message) { status.textContent = message; }
  function canManage() { return media.role === 'admin' || media.role === 'bepis'; }
  function render() {
    var admin = canManage(), ready = admin && catalogReady;
    form.hidden = !ready;
    manager.hidden = !ready || !uploaded.length;
    login.hidden = admin;
    logout.hidden = !admin;
    if (!ready || !view.open) { list.replaceChildren(); return; }
    var rows = document.createDocumentFragment(), focus = document.activeElement?.dataset.removeId;
    uploaded.forEach(function (entry) {
      var row = document.createElement('li');
      var title = document.createElement('span');
      title.textContent = entry.title;
      var remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'ui-btn';
      remove.textContent = 'Удалить';
      remove.dataset.removeId = entry.id;
      remove.setAttribute('aria-label', 'Удалить из каталога: ' + entry.title);
      remove.addEventListener('click', function () { deleteTrack(entry, remove); });
      row.append(title, remove);
      rows.appendChild(row);
    });
    list.replaceChildren(rows);
    if(focus) Array.from(list.querySelectorAll('button')).find(function(b){return b.dataset.removeId===focus;})?.focus({preventScroll:true});
  }

  function refresh(force) {
    if (pending) {
      if (!force) return pending;
      return pending.then(function () { return refresh(true); });
    }
    if (!force && Date.now() - fetchedAt < 30000) return Promise.resolve(catalogReady);
    var query = new URLSearchParams({ select: 'id,title,path,created_at', order: 'created_at.desc,id.desc', limit: '1000' });
    var signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(6000) : undefined;
    pending = fetch(media.url + '/rest/v1/music_tracks?' + query, {
      headers: { apikey: media.publishableKey }, cache: 'no-store', signal: signal
    }).then(function (res) {
      if (!res.ok) throw new Error('catalog');
      return res.json();
    }).then(function (rows) {
      if (!Array.isArray(rows)) throw new Error('catalog');
      uploaded = rows.filter(function (r) { return r && typeof r.title === 'string' && validPath.test(r.path); }).map(function (r) {
        return { id: r.id, createdAt: r.created_at, path: r.path, title: r.title, src: media.url + '/storage/v1/object/public/' + bucket + '/' + r.path, uploaded: true };
      });
      player.setUploadedTracks(uploaded);
      catalogReady = true;
      return true;
    }).catch(function () {
      catalogReady = false;
      return false;
    }).finally(function () {
      fetchedAt = Date.now(); pending = null;
      dispatchEvent(new CustomEvent('bmusic:catalog-state',{detail:{ready:catalogReady}}));
      if (started) render();
    });
    return pending;
  }

  async function checkFile(file) {
    if (!file || !/\.mp3$/i.test(file.name)) throw new Error('Выбери MP3-файл.');
    if (file.size < 4 || file.size > maxBytes) throw new Error('MP3 должен быть не больше 20 МБ и не пустым.');
    var a = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!(a[0] === 73 && a[1] === 68 && a[2] === 51) &&
        !(a[0] === 255 && (a[1] & 224) === 224 && (a[1] & 6) !== 0 && (a[2] & 240) !== 240)) {
      throw new Error('Файл не похож на MP3.');
    }
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!canManage() || !catalogReady || submit.disabled) return;
    var title = titleInput.value.trim();
    var file = fileInput.files[0];
    submit.disabled = true;
    try {
      if (!title || title.length > 120) throw new Error('Введи название от 1 до 120 символов.');
      await checkFile(file);
      note('Загружаю трек…');
      var sb = await media.connect(), path = crypto.randomUUID() + '.mp3';
      var result = await sb.storage.from(bucket).upload(path, file, { contentType: 'audio/mpeg', cacheControl: '3600', upsert: false });
      if (result.error) throw new Error('Не удалось загрузить MP3. Проверь подключение, размер файла и доступ.');
      var saved = await sb.from('music_tracks').insert({ title: title, path: path });
      if (saved.error) {
        await sb.storage.from(bucket).remove([path]).catch(function () {});
        throw new Error('Не удалось добавить трек в каталог.');
      }
      form.reset();
      await refresh(true);
      note('Добавлен: ' + title);
    } catch (error) { note(error.message || 'Не удалось загрузить трек.'); }
    finally { submit.disabled = false; }
  });

  async function deleteTrack(track, button) {
    if (!canManage() || deleting || !window.confirm('Удалить «' + track.title + '» из общего каталога и хранилища MP3?')) return;
    deleting = true; button.disabled = true;
    try {
      var sb = await media.connect();
      var dropped = await sb.from('music_tracks').delete().eq('id', track.id).select('id').maybeSingle();
      if (dropped.error || !dropped.data) throw new Error('Не удалось удалить трек из каталога.');
      var gone = await sb.storage.from(bucket).remove([track.path]);
      await refresh(true);
      note(gone.error ? 'Трек убран из каталога, но не удалось удалить MP3 из хранилища.' : 'Трек удалён.');
    } catch (error) { note(error.message || 'Не удалось удалить трек.'); }
    finally { deleting = false; button.disabled = false; }
  }

  fileInput.addEventListener('change', function () {
    if (fileInput.files[0] && !titleInput.value.trim()) titleInput.value = fileInput.files[0].name.replace(/\.mp3$/i, '').slice(0, 120);
  });
  login.addEventListener('click', function () { media.openLogin(); });
  logout.addEventListener('click', function () { media.logout(); });
  uploadButton.addEventListener('click', function () {
    view.open = !view.open;
    if (!view.open) return;
    if (!form.hidden) fileInput.focus();
    else if (!login.hidden) login.focus();
    else view.querySelector('summary').focus();
  });
  view.addEventListener('toggle', function () {
    uploadButton.setAttribute('aria-expanded', String(view.open));
    if (started) render();
  });
  addEventListener('brood:media-role', function () { if (started) render(); });
  addEventListener('view:open', function (event) {
    if (event.detail !== 'broodtifyView') return;
    started = true;
    render();
    media.connect().catch(function () { note('Вход администратора пока недоступен.'); });
  });
  window.BroodTracks = { refresh: refresh };
})();
