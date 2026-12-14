/* Публичный список треков и админская загрузка через тот же вход, что у фото. */
(function () {
  'use strict';
  var media = window.BroodMedia, player = window.BMusic;
  var view = document.getElementById('musicView');
  if (!media || !player || !view) return;

  var bucket = 'brood-music', maxBytes = 20 * 1024 * 1024;
  var validPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/;
  var list = view.querySelector('#trackList'), catalogNote = view.querySelector('#trackCatalogNote');
  var form = view.querySelector('#trackUpload'), titleInput = view.querySelector('#trackTitle');
  var fileInput = view.querySelector('#trackFile'), submit = form.querySelector('button');
  var login = view.querySelector('#trackLogin'), logout = view.querySelector('#trackLogout');
  var status = view.querySelector('#trackStatus');
  var uploaded = [], fetchedAt = 0, pending = null, catalogReady = false, deleting = false;
  var started = false;

  function note(message) { status.textContent = message; }
  function canManage() { return media.role === 'admin' || media.role === 'bepis'; }
  var trackRows = new Map(), currentRow = null;
  function markTrack() {
    var next = trackRows.get(player.playingSrc);
    if (next === currentRow) return;
    if (currentRow) currentRow.removeAttribute('aria-current');
    if (next) next.setAttribute('aria-current', 'true');
    currentRow = next;
  }
  addEventListener('bmusic:site-track', markTrack);
  function render() {
    var admin = canManage();
    form.hidden = !(admin && catalogReady);
    login.hidden = admin;
    logout.hidden = !admin;
    var uploadedBySrc = new Map(uploaded.map(function (t) { return [t.src, t]; }));
    var rows = document.createDocumentFragment();
    trackRows.clear();
    player.tracks.forEach(function (t) {
      var row = document.createElement('li');
      trackRows.set(t.src, row);
      var title = document.createElement('span');
      title.textContent = t.title;
      row.appendChild(title);
      var entry = uploadedBySrc.get(t.src);
      if (admin && catalogReady && entry) {
        var remove = document.createElement('button');
        remove.type = 'button'; remove.className = 'ui-btn';
        remove.textContent = 'Удалить';
        remove.setAttribute('aria-label', 'Удалить: ' + t.title);
        remove.addEventListener('click', function () { deleteTrack(entry, remove); });
        row.appendChild(remove);
      }
      rows.appendChild(row);
    });
    list.replaceChildren(rows);
    markTrack();
    if (window.SiteMotion) window.SiteMotion.group(list, 'li');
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
      catalogNote.textContent = uploaded.length ? '' : 'Загруженных треков пока нет. Ниже стандартный плейлист.';
      return true;
    }).catch(function () {
      catalogReady = false;
      catalogNote.textContent = 'Не удалось получить загруженные треки. Стандартный плейлист доступен.';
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
    if (!canManage() || deleting || !window.confirm('Удалить из плейлиста: «' + track.title + '»?')) return;
    deleting = true; button.disabled = true;
    try {
      var sb = await media.connect();
      var dropped = await sb.from('music_tracks').delete().eq('id', track.id).select('id').maybeSingle();
      if (dropped.error || !dropped.data) throw new Error('Не удалось удалить трек из каталога.');
      var gone = await sb.storage.from(bucket).remove([track.path]);
      await refresh(true);
      note(gone.error ? 'Трек убран из плейлиста, но не удалось удалить MP3 из хранилища.' : 'Трек удалён.');
    } catch (error) { note(error.message || 'Не удалось удалить трек.'); }
    finally { deleting = false; button.disabled = false; }
  }

  fileInput.addEventListener('change', function () {
    if (fileInput.files[0] && !titleInput.value.trim()) titleInput.value = fileInput.files[0].name.replace(/\.mp3$/i, '').slice(0, 120);
  });
  login.addEventListener('click', function () { media.openLogin(); });
  logout.addEventListener('click', function () { media.logout(); });
  addEventListener('brood:media-role', function () { if (started) render(); });
  addEventListener('view:open', function (event) {
    if (event.detail !== 'musicView') return;
    started = true;
    render();
    refresh();
    media.connect().catch(function () { note('Вход администратора пока недоступен.'); });
  });
  window.BroodTracks = { refresh: refresh };
})();
