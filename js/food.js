(function () {
  'use strict';
  var API = 'https://broodmother.nouten.ru/api/food/estimate';
  var SIDE = 1024, SHAWARMA_KCAL = 650, RUN_KCAL_PER_MIN = 10;
  var view = document.getElementById('foodView');
  if (!view) return;
  var pick = document.getElementById('foodPick'), file = document.getElementById('foodFile');
  var shot = view.querySelector('.food-shot'), preview = document.getElementById('foodPreview');
  var status = document.getElementById('foodStatus'), result = document.getElementById('foodResult');

  function say(text) { status.textContent = text; }
  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
  }
  function decimal(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }

  var UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
  function shrink(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch (err) {
          reject(new Error(UNREADABLE));
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(UNREADABLE)); };
      img.src = url;
    });
  }
  function isEstimate(r) {
    return !!r && Array.isArray(r.items) && ['kcal_min', 'kcal_max', 'protein', 'fat', 'carbs', 'left'].every(function (k) { return typeof r[k] === 'number'; });
  }

  function render(r) {
    result.replaceChildren();
    if (!r.items.length) {
      result.append(node('p', 'food-none', 'Еды не нашёл. МВД Добрянки тоже ничего не нашло.'));
    } else {
      var middle = (r.kcal_min + r.kcal_max) / 2, minutes = Math.round(middle / RUN_KCAL_PER_MIN);
      var total = node('p', 'food-total');
      total.append(node('b', null, r.kcal_min + '–' + r.kcal_max + ' ккал'), node('span', null, 'уверенность ' + r.confidence));
      var list = node('ul', 'food-items');
      r.items.forEach(function (item) {
        var li = node('li');
        li.append(node('span', null, item.name), node('span', 'food-g', item.grams + ' г'), node('span', 'food-k', item.kcal + ' ккал'));
        list.append(li);
      });
      result.append(
        total,
        list,
        node('p', 'food-macros', 'Белки ' + r.protein + ' г, жиры ' + r.fat + ' г, углеводы ' + r.carbs + ' г'),
        node('p', 'food-joke', 'Это ≈ ' + decimal(middle / SHAWARMA_KCAL) + ' шаурмы. Или ' + minutes + ' ' + plural(minutes, 'минута', 'минуты', 'минут') + ' убегать от МВД Добрянки.')
      );
    }
    result.append(node('p', 'food-left', 'Осталось фото на сегодня: ' + r.left));
    result.hidden = false;
  }

  function ask(dataUrl) {
    return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: dataUrl }) })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (body) {
          if (!res.ok) throw new Error((body && body.error) || 'Нейросеть не ответила. Попробуй ещё раз.');
          if (!isEstimate(body)) throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
          return body;
        });
      }, function () { throw new Error('Нет связи с сервером. Попробуй ещё раз.'); });
  }

  pick.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () {
    var chosen = file.files && file.files[0];
    file.value = '';
    if (!chosen) return;
    pick.disabled = true;
    result.hidden = true;
    say('Ужимаю фото…');
    shrink(chosen)
      .then(function (dataUrl) {
        preview.src = dataUrl;
        shot.hidden = false;
        say('Нейросеть разглядывает тарелку…');
        return ask(dataUrl);
      })
      .then(function (r) {
        say('');
        render(r);
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (err) { say(err.message || 'Что-то сломалось. Попробуй ещё раз.'); })
      .then(function () { pick.disabled = false; });
  });
})();
