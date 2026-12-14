(function () {
  'use strict';
  var dialog = document.getElementById('broodFeedback');
  var form = document.getElementById('broodFeedbackForm');
  if (!dialog || !form || !window.BroodMedia) return;
  var status = document.getElementById('btFeedbackStatus'), toast = document.getElementById('btFeedbackToast');
  var submit = form.querySelector('[type=submit]'), busy = false, timer;
  document.addEventListener('click', function (e) {
    var button = e.target.closest('[data-feedback]');
    if (!button || dialog.open) return;
    status.textContent = '';
    dialog.showModal();
  });
  dialog.addEventListener('click', function (e) {
    if (!busy && e.target.closest('[data-dialog-close]')) dialog.close();
  });
  dialog.addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });

  form.addEventListener('submit',async function (e) {
    e.preventDefault();
    if (busy || !form.reportValidity()) return;
    var fields = new FormData(form), category = fields.get('category'), message = String(fields.get('message') || '').trim();
    if (!['improvement','complaint','shit'].includes(category) || !message || message.length > 2000) {
      status.dataset.tone = 'bad'; status.textContent = 'Выбери категорию и напиши от 1 до 2000 символов.'; return;
    }
    busy = true; submit.disabled = true;
    dialog.querySelector('[data-dialog-close]').disabled = true;
    status.dataset.tone = ''; status.textContent = 'Отправляем…';
    try {
      var sb = await window.BroodMedia.connect();
      var session = await sb.auth.getSession();
      if (session.error) throw session.error;
      var data = session.data && session.data.session;
      var section = /^#(?:broodtify|games|music|heroes|photos|vote)$/.test(location.hash) ? location.hash : '';
      var r = await sb.from('feedback').insert({category:category,message:message,user_id:data ? data.user.id : null,page_url:location.origin+location.pathname+section});
      if (r.error) throw r.error;
      form.reset(); status.textContent = ''; dialog.close();
      toast.textContent = 'Отзыв отправлен. Спасибо!';
      toast.hidden = false; clearTimeout(timer);
      timer = setTimeout(function () {toast.hidden = true;},4500);
    } catch (error) {
      status.dataset.tone = 'bad';
      status.textContent = error && ['42P01','PGRST205'].includes(error.code)
        ? 'Обратная связь ещё не подключена в базе. Текст остался в форме.'
        : 'Не удалось отправить. Проверь соединение и попробуй снова. Текст остался в форме.';
    } finally {busy = false; submit.disabled = false; dialog.querySelector('[data-dialog-close]').disabled = false;}
  });
})();
