/* Broodmother: «громкие» стили кнопок.
   - 10 старых стилей лежат в index.html (.loud-win95 ... .loud-gold), здесь ещё 45 новых + оформление иконок
   - стили раздаются «колодой»: пока не выданы все 55, ни один не повторяется
   - window.loudBtn(el) вешает кнопке следующий стиль (в режиме «1С» ничего не делает)
   - от «уменьшить движение» в системе не зависит */
(function () {
  'use strict';

  var OLD = ['win95', 'neon', 'brutal', 'chrome', 'comic', 'pixel', 'bsod', 'vapor', 'caution', 'gold'];

  /* иконки (img в меню) для старых стилей */
  var OLD_IMG = {
    win95: 'border:2px solid;border-color:#fff #404040 #404040 #fff;border-radius:0',
    neon: 'border:2px solid #39ff14;border-radius:4px;box-shadow:0 0 10px #39ff14',
    brutal: 'border:3px solid #000;border-radius:0;box-shadow:4px 4px 0 #000',
    chrome: 'border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #6b7a8c',
    comic: 'border:3px dashed #fff200;border-radius:18px 4px 18px 4px',
    pixel: 'border:0;border-radius:0;image-rendering:pixelated;box-shadow:0 0 0 4px #000',
    bsod: 'border:2px solid #fff;border-radius:0',
    vapor: 'border:2px solid #fff;border-radius:12px;box-shadow:0 0 14px #ff71ce',
    caution: 'border:3px solid #111;border-radius:0',
    gold: 'border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 3px #b36b00'
  };

  /* имя: [стиль кнопки, стиль иконки] */
  var NEW = {
    terminal: ['background:#080600;color:#ffb000;border:1px solid #ffb000;border-radius:0;box-shadow:0 0 10px rgba(255,176,0,.45),inset 0 0 14px rgba(255,176,0,.15);font-family:"Courier New",monospace;font-weight:700;text-shadow:0 0 6px #ffb000;text-transform:uppercase',
      'border:1px solid #ffb000;border-radius:0;filter:sepia(1) saturate(4) hue-rotate(-12deg) contrast(1.1)'],
    cyber: ['background:#0a0a14;color:#00f0ff;border:2px solid #00f0ff;border-radius:0;box-shadow:4px 4px 0 #ff00aa;font-weight:800;letter-spacing:.08em;text-transform:uppercase;text-shadow:0 0 8px #00f0ff',
      'border:2px solid #ff00aa;border-radius:0;box-shadow:3px 3px 0 #00f0ff'],
    candy: ['background:linear-gradient(135deg,#ff5fa2,#ff9a3c);color:#fff;border:3px solid #fff;border-radius:999px;box-shadow:0 6px 0 #c2185b,0 10px 18px rgba(194,24,91,.5);font-weight:900;text-shadow:0 2px 0 #c2185b',
      'border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 3px #ff5fa2'],
    toxic: ['background:#0b0b00;color:#d4ff00;border:3px dotted #d4ff00;border-radius:6px;box-shadow:0 0 18px rgba(212,255,0,.55),inset 0 0 14px rgba(212,255,0,.2);font-weight:900;text-transform:uppercase;letter-spacing:.06em;text-shadow:0 0 8px #d4ff00',
      'border:3px dotted #d4ff00;border-radius:6px;filter:hue-rotate(60deg) saturate(1.8)'],
    lava: ['background:linear-gradient(180deg,#ffd23a,#ff6a00 45%,#b30000);color:#fff;border:2px solid #ffcf33;border-radius:10px;box-shadow:0 0 26px #ff4500,inset 0 0 12px rgba(255,255,255,.35);font-weight:900;text-shadow:0 2px 0 #7a0000',
      'border:2px solid #ffcf33;border-radius:10px;box-shadow:0 0 14px #ff4500;filter:saturate(1.5) contrast(1.1)'],
    ice: ['background:linear-gradient(180deg,#f4fcff,#a9e3ff);color:#013a63;border:2px solid #fff;border-radius:14px;box-shadow:0 0 20px #8fd8ff,inset 0 0 14px #fff;font-weight:800;text-shadow:0 1px 0 #fff',
      'border:2px solid #fff;border-radius:14px;box-shadow:0 0 14px #8fd8ff;filter:hue-rotate(160deg) saturate(.8) brightness(1.1)'],
    sticker: ['background:#fff;color:#000;border:3px solid #000;border-radius:8px;box-shadow:5px 5px 0 #ff2d95;font-weight:900;text-transform:uppercase;text-shadow:none;rotate:1.5deg',
      'border:3px solid #000;border-radius:8px;box-shadow:3px 3px 0 #ff2d95'],
    newspaper: ['background:#f1ead7;color:#111;border:4px double #111;border-radius:0;box-shadow:none;font-family:Georgia,"Times New Roman",serif;font-variant:small-caps;font-weight:700;text-shadow:none',
      'border:2px solid #111;border-radius:0;filter:grayscale(1) contrast(1.2)'],
    cardboard: ['background:#b88a54;color:#2b1a08;border:2px dashed #6b4a22;border-radius:4px;box-shadow:3px 3px 0 #6b4a22;font-family:"Courier New",monospace;font-weight:900;text-shadow:none',
      'border:2px dashed #6b4a22;border-radius:4px;filter:sepia(.8)'],
    receipt: ['background:#fffef8;color:#111;border:0;border-top:2px dashed #111;border-bottom:2px dashed #111;border-radius:0;box-shadow:0 0 0 1px #ddd;font-family:"Courier New",monospace;font-weight:700;text-shadow:none',
      'border:0;border-radius:0;filter:grayscale(1) contrast(1.4)'],
    rainbow: ['border:4px solid transparent;background:linear-gradient(#fff,#fff) padding-box,linear-gradient(90deg,#f00,#ff8c00,#ee0,#0c0,#0cf,#00f,#f0f) border-box;color:#111;border-radius:14px;box-shadow:0 0 18px rgba(255,0,255,.35);font-weight:900;text-shadow:none',
      'border:3px solid #f0f;border-radius:14px;box-shadow:0 0 0 3px #0cf'],
    sakura: ['background:#ffd6e8;color:#b0003a;border:2px solid #ff8fb8;border-radius:999px;box-shadow:0 4px 0 #ff8fb8;font-weight:800;text-shadow:none',
      'border:2px solid #ff8fb8;border-radius:50%;filter:saturate(.9) brightness(1.08)'],
    blood: ['background:#3a0000;color:#ff1a1a;border:2px solid #7a0000;border-radius:2px;box-shadow:inset 0 0 18px #000,0 0 14px rgba(190,0,0,.7);font-family:Georgia,serif;font-style:italic;font-weight:900;text-shadow:0 0 8px #f00',
      'border:2px solid #7a0000;border-radius:2px;filter:sepia(1) saturate(5) hue-rotate(-30deg) brightness(.8)'],
    military: ['background:#3b4a2a;color:#d8e2b8;border:3px solid #1f2a14;border-radius:2px;box-shadow:inset 0 0 0 2px #5f7040;font-family:Impact,"Arial Black",sans-serif;letter-spacing:.12em;text-transform:uppercase;text-shadow:1px 1px 0 #1f2a14',
      'border:3px solid #1f2a14;border-radius:2px;filter:grayscale(.6) sepia(.5) hue-rotate(40deg)'],
    barbie: ['background:#ff1493;color:#fff;border:3px solid #fff;border-radius:16px;box-shadow:0 0 0 3px #ff1493,0 8px 18px rgba(255,20,147,.6);font-weight:900;text-shadow:0 2px 0 rgba(0,0,0,.25)',
      'border:3px solid #fff;border-radius:16px;box-shadow:0 0 0 3px #ff1493'],
    police: ['background:linear-gradient(90deg,#d00 0 50%,#00c 50%);color:#fff;border:2px solid #fff;border-radius:6px;box-shadow:0 0 18px rgba(255,255,255,.4);font-weight:900;text-transform:uppercase;letter-spacing:.06em;text-shadow:0 0 3px #000,0 0 3px #000',
      'border:3px solid #fff;border-radius:6px;box-shadow:-4px 0 0 #d00,4px 0 0 #00c'],
    rust: ['background:radial-gradient(circle at 20% 30%,#a8522b 0 8%,transparent 9%),radial-gradient(circle at 75% 65%,#5a2a12 0 10%,transparent 11%),#7a3b1d;color:#ffd9b0;border:3px solid #3d1c0a;border-radius:3px;box-shadow:inset 0 0 14px rgba(0,0,0,.5);font-family:Impact,"Arial Black",sans-serif;letter-spacing:.05em;text-shadow:1px 1px 0 #3d1c0a',
      'border:3px solid #3d1c0a;border-radius:3px;filter:sepia(.9) contrast(1.1)'],
    grass: ['background:linear-gradient(180deg,#4cc24c,#2e8b2e);color:#fff;border:3px solid #1b5e20;border-radius:14px;box-shadow:0 5px 0 #1b5e20;font-weight:900;text-shadow:0 2px 0 #1b5e20',
      'border:3px solid #1b5e20;border-radius:14px;filter:hue-rotate(60deg) saturate(1.2)'],
    ocean: ['background:linear-gradient(135deg,#006994,#00bcd4);color:#fff;border:2px solid #b2ebf2;border-radius:30px 8px 30px 8px;box-shadow:0 0 18px #00bcd4;font-weight:800;text-shadow:0 1px 0 #003c5a',
      'border:2px solid #b2ebf2;border-radius:30px 8px 30px 8px;filter:hue-rotate(150deg)'],
    galaxy: ['background:radial-gradient(circle at 20% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 70%,#fff 0 1px,transparent 2px),radial-gradient(circle at 45% 15%,#fff 0 1px,transparent 2px),linear-gradient(135deg,#0f0c29,#302b63,#24243e);color:#fff;border:2px solid #b388ff;border-radius:12px;box-shadow:0 0 20px #7c4dff;font-weight:800;text-shadow:0 0 8px #b388ff',
      'border:2px solid #b388ff;border-radius:50%;box-shadow:0 0 14px #7c4dff;filter:hue-rotate(220deg)'],
    wood: ['background:repeating-linear-gradient(90deg,rgba(0,0,0,.12) 0 2px,transparent 2px 9px),linear-gradient(180deg,#a56a32,#7a4a1c);color:#ffe9c7;border:3px solid #4a2c0f;border-radius:6px;box-shadow:0 4px 0 #3b220b;font-family:Georgia,serif;font-weight:900;text-shadow:0 2px 0 #3b220b',
      'border:3px solid #4a2c0f;border-radius:6px;filter:sepia(.7)'],
    mint: ['background:#c8ffe6;color:#004d33;border:2px solid #004d33;border-radius:999px;box-shadow:4px 4px 0 #004d33;font-weight:800;text-shadow:none',
      'border:2px solid #004d33;border-radius:50%;box-shadow:3px 3px 0 #004d33'],
    orange: ['background:#ff8800;color:#fff;border:3px solid #fff;border-radius:10px;box-shadow:0 0 0 3px #ff8800,0 8px 16px rgba(255,136,0,.5);font-weight:900;text-transform:uppercase;text-shadow:0 2px 0 #b35f00;rotate:-1deg',
      'border:3px solid #fff;border-radius:10px;box-shadow:0 0 0 3px #ff8800'],
    checker: ['background:conic-gradient(#000 25%,#fff 0 50%,#000 0 75%,#fff 0) 0 0/20px 20px;color:#fff;border:3px solid #000;border-radius:0;box-shadow:none;font-family:Impact,"Arial Black",sans-serif;text-transform:uppercase;text-shadow:-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,2px 2px 0 #000,0 0 6px #000',
      'border:3px solid #000;border-radius:0;box-shadow:0 0 0 3px #fff'],
    holo: ['background:linear-gradient(135deg,#a8edea,#fed6e3,#d4b3ff,#a8edea);color:#2a1a4a;border:2px solid #fff;border-radius:14px;box-shadow:0 0 22px #d4b3ff;font-weight:900;text-shadow:0 1px 0 rgba(255,255,255,.7)',
      'border:2px solid #fff;border-radius:14px;box-shadow:0 0 16px #d4b3ff;filter:saturate(1.3) brightness(1.1)'],
    norton: ['background:#00aaaa;color:#000;border:2px solid #000;border-radius:0;box-shadow:4px 4px 0 #000;font-family:"Lucida Console","Courier New",monospace;font-weight:700;text-shadow:none',
      'border:2px solid #000;border-radius:0;box-shadow:3px 3px 0 #000;filter:grayscale(.5) hue-rotate(150deg)'],
    gameboy: ['background:#9bbc0f;color:#0f380f;border:4px solid #306230;border-radius:6px;box-shadow:inset 0 0 0 2px #8bac0f;font-family:"Courier New",monospace;font-weight:900;text-transform:uppercase;text-shadow:none',
      'border:3px solid #306230;border-radius:4px;image-rendering:pixelated;filter:grayscale(1) sepia(1) hue-rotate(40deg) saturate(2.2)'],
    vhs: ['background:repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 1px,transparent 1px 3px),#111;color:#fff;border:1px solid #888;border-radius:0;box-shadow:none;font-family:"Courier New",monospace;font-weight:700;text-transform:uppercase;text-shadow:2px 0 #f0f,-2px 0 #0ff',
      'border:1px solid #888;border-radius:0;filter:contrast(1.2) saturate(1.5);box-shadow:3px 0 0 rgba(255,0,255,.5),-3px 0 0 rgba(0,255,255,.5)'],
    sunburst: ['background:repeating-conic-gradient(#ffd400 0 10deg,#ff9a00 0 20deg);color:#3a1500;border:3px solid #3a1500;border-radius:999px;box-shadow:0 4px 0 #3a1500;font-weight:900;text-shadow:0 1px 0 rgba(255,255,255,.6)',
      'border:3px solid #3a1500;border-radius:50%;box-shadow:0 0 0 3px #ffd400'],
    ghost: ['background:rgba(255,255,255,.04);color:#fff;border:2px dashed rgba(255,255,255,.75);border-radius:12px;box-shadow:0 0 22px rgba(255,255,255,.3);font-weight:700;text-shadow:0 0 12px #fff',
      'border:2px dashed rgba(255,255,255,.75);border-radius:12px;opacity:.85;filter:grayscale(.6) brightness(1.3)'],
    geocities: ['background:#000080;color:#ff0;border:4px outset #0ff;border-radius:0;box-shadow:none;font-family:"Times New Roman",serif;font-weight:700;text-decoration:underline;text-shadow:none',
      'border:4px outset #0ff;border-radius:0'],
    emo: ['background:#000;color:#ff2d95;border:2px solid #ff2d95;border-radius:0;box-shadow:3px 3px 0 #fff;font-weight:900;letter-spacing:.14em;text-transform:uppercase;text-shadow:none',
      'border:2px solid #ff2d95;border-radius:0;box-shadow:3px 3px 0 #fff;filter:grayscale(.7) contrast(1.3)'],
    banana: ['background:#ffe135;color:#5a3e00;border:3px solid #5a3e00;border-radius:999px 999px 999px 4px;box-shadow:0 4px 0 #b38f00;font-weight:900;text-shadow:none',
      'border:3px solid #5a3e00;border-radius:50% 50% 50% 6px'],
    tape: ['background:repeating-linear-gradient(135deg,#9aa0a6 0 6px,#b7bcc2 6px 12px);color:#111;border:2px solid #6b7075;border-radius:3px;box-shadow:0 3px 6px rgba(0,0,0,.5);font-weight:900;text-transform:uppercase;text-shadow:none',
      'border:2px solid #6b7075;border-radius:3px;filter:grayscale(.8) contrast(1.1)'],
    blueprint: ['background:linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px) 0 0/16px 16px,linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px) 0 0/16px 16px,#0b3d91;color:#fff;border:2px dashed #fff;border-radius:0;box-shadow:none;font-family:"Courier New",monospace;font-weight:700;text-shadow:none',
      'border:2px dashed #fff;border-radius:0;filter:grayscale(1) brightness(1.4) contrast(1.3)'],
    chalk: ['background:#1f3a2f;color:#f5f5f5;border:6px solid #8d6e43;border-radius:4px;box-shadow:inset 0 0 14px rgba(0,0,0,.6);font-family:"Comic Sans MS","Comic Sans",cursive;font-style:italic;font-weight:700;text-shadow:0 0 3px rgba(255,255,255,.6)',
      'border:3px solid #f5f5f5;border-radius:4px;filter:grayscale(1) contrast(1.4)'],
    lavender: ['background:#e6d9ff;color:#4a2c8a;border:2px solid #b79cff;border-radius:18px;box-shadow:0 4px 0 #b79cff;font-weight:800;text-shadow:none',
      'border:2px solid #b79cff;border-radius:18px;filter:hue-rotate(40deg) saturate(.9)'],
    tiger: ['background:repeating-linear-gradient(60deg,#ff8c00 0 14px,#111 14px 20px);color:#fff;border:3px solid #111;border-radius:10px;box-shadow:0 4px 0 #111;font-weight:900;text-transform:uppercase;text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 0 4px #000',
      'border:3px solid #111;border-radius:10px;box-shadow:0 0 0 3px #ff8c00'],
    denim: ['background:#1e4d8c;color:#fff;border:3px dashed #f4c542;border-radius:8px;box-shadow:0 0 0 3px #1e4d8c,inset 0 0 14px rgba(0,0,0,.4);font-weight:800;text-shadow:0 1px 0 #0b2447',
      'border:3px dashed #f4c542;border-radius:8px;filter:hue-rotate(200deg) saturate(.9)'],
    slime: ['background:linear-gradient(180deg,#a8ff3c,#5fe000);color:#0a3300;border:3px solid #3b9900;border-radius:20px 20px 45% 45%;box-shadow:inset 0 -6px 0 rgba(0,0,0,.18),0 0 16px #7cff00;font-weight:900;text-shadow:0 1px 0 rgba(255,255,255,.5)',
      'border:3px solid #3b9900;border-radius:20px 20px 45% 45%;filter:hue-rotate(70deg) saturate(1.4)'],
    crt: ['background:#001a08;color:#9fffa8;border:6px ridge #555;border-radius:20px / 14px;box-shadow:inset 0 0 26px rgba(120,255,140,.45);font-family:"Courier New",monospace;font-weight:700;text-shadow:0 0 6px #6fff80',
      'border:3px solid #555;border-radius:14px;filter:grayscale(1) sepia(1) hue-rotate(60deg) saturate(2.5)'],
    royal: ['background:#3b0764;color:#ffd700;border:3px double #ffd700;border-radius:4px;box-shadow:0 0 18px rgba(255,215,0,.35),inset 0 0 14px rgba(0,0,0,.5);font-family:Georgia,serif;font-weight:900;text-shadow:0 2px 0 #1a0233',
      'border:3px double #ffd700;border-radius:4px;box-shadow:0 0 12px rgba(255,215,0,.4)'],
    pizza: ['background:radial-gradient(circle at 20% 40%,#c62828 0 6px,transparent 7px),radial-gradient(circle at 55% 70%,#c62828 0 6px,transparent 7px),radial-gradient(circle at 85% 35%,#c62828 0 6px,transparent 7px),#ffcf4a;color:#4a1a00;border:4px solid #c98a2b;border-radius:999px;box-shadow:0 4px 0 #8a5a12;font-weight:900;text-shadow:0 1px 0 rgba(255,255,255,.6)',
      'border:4px solid #c98a2b;border-radius:50%'],
    glass: ['background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.55);border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.4)',
      'border:1px solid rgba(255,255,255,.6);border-radius:18px;box-shadow:0 4px 14px rgba(0,0,0,.35)'],
    neumorph: ['background:#e0e5ec;color:#3a4254;border:0;border-radius:16px;box-shadow:8px 8px 16px #a3b1c6,-8px -8px 16px #fff;font-weight:800;text-shadow:none',
      'border:0;border-radius:14px;box-shadow:4px 4px 8px #a3b1c6,-4px -4px 8px #fff']
  };

  /* ---------- стили ---------- */
  var css = [];
  OLD.forEach(function (n) {
    css.push('.menu-btn.loud-' + n + '.loud-' + n + '.loud-' + n + ' img{' + OLD_IMG[n] + '}');
  });
  Object.keys(NEW).forEach(function (n) {
    var sel = '.loud-' + n + '.loud-' + n + '.loud-' + n;
    css.push(sel + '{' + NEW[n][0] + '}');
    css.push('.menu-btn' + sel + ' img{' + NEW[n][1] + '}');
  });
  /* подпись в меню не должна оставаться серой на цветных кнопках */
  css.push('.menu-btn[class*="loud-"] small{color:inherit;opacity:.85}');
  var st = document.createElement('style');
  st.id = 'bmLoudCss';
  st.textContent = css.join('\n');
  document.head.appendChild(st);

  /* ---------- колода: пока не выданы все стили, повторов нет ---------- */
  var ALL = OLD.concat(Object.keys(NEW));
  var deck = [], last = '';
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function next() {
    if (!deck.length) {
      deck = shuffle(ALL.slice());
      if (deck[deck.length - 1] === last && deck.length > 1) deck.unshift(deck.pop());
    }
    last = deck.pop();
    return last;
  }

  window.LOUD_STYLES = ALL;
  window.loudNext = next;
  function paint(el) {
    var classes = [].slice.call(el.classList).filter(function (name) { return name.indexOf('loud-') === 0; });
    var active = document.body.classList.contains('adhd') &&
      !document.documentElement.matches('.serious,.fx-muted');
    if (active && !classes.length) el.classList.add('loud-' + next());
    else if (!active && classes.length) classes.forEach(function (name) { el.classList.remove(name); });
  }
  window.loudBtn = function (el) {
    if (!el || document.documentElement.classList.contains('serious')) return;
    el.setAttribute('data-bm-loud', '');
    paint(el);
  };
  function refresh() {
    document.querySelectorAll('[data-bm-loud]').forEach(paint);
  }
  addEventListener('bm:adhd-change', refresh);
  addEventListener('bm:fx-change', refresh);
})();
