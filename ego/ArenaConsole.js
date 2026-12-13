const KITS = Object.freeze({signal:0xc8ff00,chalk:0xeef1eb,oxide:0xff2a4b});
const GLYPHS = '▧≠+XYZ#0123456789';

function scramble(node, duration, reduceMotion) {
  if (reduceMotion.matches) return;
  const original = node.dataset.original ??= node.textContent;
  const generation = node.dataset.generation = String(Number(node.dataset.generation || 0) + 1);
  const started = performance.now();
  function draw(now) {
    if (node.dataset.generation !== generation) return;
    if (reduceMotion.matches) { node.textContent = original; return; }
    const ratio = Math.min(1, Math.max(0, (now - started) / duration));
    const letters = Array.from(original);
    const settled = Math.floor(ratio * letters.length);
    node.textContent = letters.map((ch, index) => index < settled || !/[\p{L}\p{N}]/u.test(ch)
      ? ch : GLYPHS[(index * 7 + Math.floor((now-started) / 42)) % GLYPHS.length]).join('');
    if (ratio < 1) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

export function mountArenaConsole({ready, launch, setKit}) {
  const root = document.getElementById('ops-shell');
  if (!root) return null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.getElementById('ops-dialog');
  const dialogTitle = document.getElementById('ops-dialog-title');
  const modeButton = root.querySelector('[data-open="mode"]');
  const training = root.querySelector('[data-open="training"]');
  const fieldStatus = document.getElementById('ops-engine');
  const coordinates = [document.getElementById('ops-pos-x'),document.getElementById('ops-pos-z')];
  let selected = 'signal';
  let opener = null;
  try {
    const saved = localStorage.getItem('ego-arena-kit');
    if (Object.hasOwn(KITS,saved)) selected = saved;
  } catch {}
  const applyKit = (key,save=false) => {
    if (!Object.hasOwn(KITS,key)) return;
    selected = key;
    document.getElementById('ops-kit-readout').textContent = key.toUpperCase();
    dialog.querySelectorAll('[data-kit]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.kit===key)));
    setKit(KITS[key]);
    if (save) { try { localStorage.setItem('ego-arena-kit',key); } catch {} }
  };
  const syncSettings = () => {
    dialog.querySelectorAll('[data-setting]').forEach(button => {
      const original = document.getElementById(button.dataset.setting);
      button.lastElementChild.textContent = original.textContent;
      button.disabled = original.disabled;
      button.setAttribute('aria-pressed',original.getAttribute('aria-pressed') ?? 'false');
    });
  };
  const open = (key,from) => {
    opener = from;
    dialogTitle.textContent = ({mode:'PLAY / MATCH',kit:'LOADOUT',settings:'SETTINGS'})[key];
    for (const panel of dialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== key;
    dialog.querySelectorAll('[data-launch]').forEach(button => {button.disabled = !ready();});
    if (key === 'settings') syncSettings();
    dialog.showModal();
  };
  const start = practice => {
    if (!ready()) return;
    if (dialog.open) dialog.close('launch');
    launch(practice);
  };
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-open]');
    if (!button) return;
    if (button.dataset.open === 'training') start(true);
    else open(button.dataset.open, button);
  });
  const controlSource = document.querySelector('#manual .manual-body');
  if (controlSource) document.getElementById('ops-controls-copy').append(controlSource.cloneNode(true));
  dialog.addEventListener('click', event => {
    if (event.target === dialog) { dialog.close(); return; }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.classList.contains('ops-close')) dialog.close();
    if (button.dataset.launch) start(button.dataset.launch === 'practice');
    if (button.dataset.kit) applyKit(button.dataset.kit,true);
    if (button.dataset.setting) { document.getElementById(button.dataset.setting).click(); syncSettings(); }
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'launch') opener?.focus({preventScroll:true});
    dialog.returnValue = '';
  });
  for (const button of root.querySelectorAll('[data-open]')) {
    const label = button.querySelector('[data-hover-scramble]');
    button.addEventListener('pointerenter',() => scramble(label,245,reduce));
  }
  applyKit(selected);
  return {
    onReady(error) {
      modeButton.disabled = training.disabled = !!error;
      fieldStatus.dataset.error = String(!!error);
      fieldStatus.textContent = error ? '3D НЕ ЗАПУСТИЛОСЬ. ПРОВЕРЬ WEBGL И ОБНОВИ СТРАНИЦУ.' : 'ДВИЖОК ГОТОВ // ВЫБЕРИ РЕЖИМ';
      dialog.querySelectorAll('[data-launch]').forEach(button => {button.disabled = !!error;});
      syncSettings();
    },
    unblock() {
      modeButton.disabled = training.disabled = !ready();
      if (reduce.matches) return;
      root.classList.add('ops-animate');
      for (const el of root.querySelectorAll('[data-scramble]')) setTimeout(() => scramble(el,390,reduce),140);
    },
    applyKit() { applyKit(selected); },
    sample(x,z) {
      [x,z].forEach((value,i) => {const next = value.toFixed(1); if(coordsText(i)!==next) coordinates[i].textContent=next;});
    }
  };
  function coordsText(i){return coordinates[i].textContent;}
}
