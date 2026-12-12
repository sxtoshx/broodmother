/* A short-lived layer driven by the same reversible clock as the menu. */
(function () {
  'use strict';
  function clamp(value) { return Math.min(1, Math.max(0, value)); }
  function mix(a, b, t) { return a + (b - a) * t; }

  // Mirrored facets and four articulated legs on each side of the brood crest.
  var legs = new Path2D(
    'M8 -2 L39 -37 L64 -69 L52 -36 L13 7 Z ' +
    'M12 5 L66 -27 L102 3 L65 -14 L13 14 Z ' +
    'M14 11 L68 5 L86 46 L61 17 L12 19 Z ' +
    'M10 15 L45 31 L37 67 L35 38 L6 21 Z'
  );
  var body = new Path2D('M0 -58 L22 -36 L18 -12 L10 0 L17 13 L11 29 L0 39 L-11 29 L-17 13 L-10 0 L-18 -12 L-22 -36 Z');
  var facets = new Path2D('M0 -45 L11 -30 L0 -10 L-11 -30 Z M-12 10 L-3 15 L-5 20 Z M12 10 L3 15 L5 20 Z');

  function crest(ctx, box, t, color, label) {
    var alpha = clamp((t - .16) / .12) * clamp((.75 - t) / .14);
    if (!alpha) return;
    var size = Math.min(box.width / 335, box.height / 290, 1.65);
    var release = clamp((t - .53) / .22);
    var spread = .66 + .34 * clamp((t - .16) / .22);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(box.x + box.width / 2, box.y + box.height / 2);
    ctx.scale(size, size);
    var light = ctx.createRadialGradient(0, -22, 6, 0, -22, 180);
    light.addColorStop(0, color + 'b0');
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.fillRect(-180, -202, 360, 360);
    ctx.save();
    ctx.translate(0, -29);
    ctx.scale(1 + release * release, 1 + release * release);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffffce';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    for (var side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.scale(side * spread, 1);
      ctx.rotate((1 - spread) * .85);
      ctx.fill(legs);
      ctx.stroke(legs);
      ctx.restore();
    }
    ctx.fill(body);
    ctx.stroke(body);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.fill(facets);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 ' + (label.length > 10 ? 34 : 43) + 'px "Site Display", "Golos UI", sans-serif';
    ctx.fillText(label, 0, 94 + release * 30, 290);
    ctx.restore();
  }

  function spider(ctx, x, y, angle, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    ctx.fillStyle = '#100a21';
    ctx.strokeStyle = '#ffcaff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (var side = -1; side <= 1; side += 2) {
      for (var leg = -3; leg <= 3; leg += 2) {
        ctx.moveTo(0, leg);
        ctx.lineTo(8 * side, leg * 2.8);
        ctx.lineTo(12 * side, leg * 2);
      }
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 7, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  window.menuSilk = function (run, color, chaos, still) {
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    if (!ctx || !ctx.roundRect) return;
    var w = innerWidth, h = innerHeight;
    var resolution = Math.min(devicePixelRatio, 1.5, Math.sqrt(2400000 / (w * h)));
    canvas.width = Math.round(w * resolution);
    canvas.height = Math.round(h * resolution);
    ctx.scale(resolution, resolution);
    canvas.className = 'menu-silk';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    var clock = run.animations[0], frame;
    var sectionLabel = (run.button.querySelector('.node-name') || run.button.querySelector('b')).textContent.trim();
    function caption() {
      return run.closing ? 'АЗАЛИНАПРИСТ' : sectionLabel;
    }
    if (still) {
      // The same signature without scale, camera movement or flashing particles.
      run.drawCaption = function () {
        ctx.fillStyle = '#091726';
        ctx.fillRect(0, 0, w, h);
        crest(ctx, {x:0, y:0, width:w, height:h}, .46, color, caption());
      };
      run.animations.push(canvas.animate([
        {opacity:0}, {opacity:1, offset:.35}, {opacity:1, offset:.55}, {opacity:0}
      ], {duration:run.duration, fill:'both', easing:'ease-in-out'}));
      return function () { canvas.remove(); };
    }
    var glowSize = w < 600 ? 38 : 82;
    var anchors = [[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]];

    function paint() {
      var t = clamp(clock.currentTime / run.duration);
      var alpha = clamp(t / .065) * clamp((.87 - t) / .22);
      ctx.clearRect(0, 0, w, h);
      if (alpha > 0) {
        var box = run.button.getBoundingClientRect();
        var r = Math.min(24, box.height / 4) * clamp((.84 - t) / .32);
        var burst = clamp((t - .06) / .61);
        var reach = 1 - Math.pow(1 - clamp((t - .02) / .19), 3);
        var points = anchors.map(function (p) {
          var inset = p[0] !== .5 && p[1] !== .5 ? r * .3 : 0;
          var x = box.left + inset + p[0] * (box.width - 2 * inset);
          var y = box.top + inset + p[1] * (box.height - 2 * inset);
          return { x:x, y:y, dx:(w * p[0] - x) * reach, dy:(h * p[1] - y) * reach };
        });

        // Each strand stretches between the moving rim and a fixed screen edge.
        ctx.lineWidth = 3;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        points.forEach(function (p, i) {
          ctx.moveTo(p.x, p.y);
          var bow = .085 * Math.sin(i * 3 + t * 11) * (1 - burst);
          ctx.quadraticCurveTo(p.x + p.dx * .5 - p.dy * bow, p.y + p.dy * .5 + p.dx * bow,
            p.x + p.dx, p.y + p.dy);
        });
        ctx.stroke();
        ctx.lineWidth = 1.7;
        ctx.globalAlpha = alpha * reach * .78;
        ctx.strokeStyle = '#e5f7ff';
        ctx.beginPath();
        [.15, .36, .63, .94].forEach(function (depth) {
          points.forEach(function (p, i) {
            var next = points[(i + 1) % points.length];
            ctx.moveTo(p.x + p.dx * depth, p.y + p.dy * depth);
            ctx.quadraticCurveTo((p.x + next.x + (p.dx + next.dx) * depth * .34) / 2,
              (p.y + next.y + (p.dy + next.dy) * depth * .34) / 2,
              next.x + next.dx * depth, next.y + next.dy * depth);
          });
        });
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.width, box.height, r);
        ctx.stroke();
        var perimeter = (box.width + box.height) * 2;
        ctx.setLineDash([perimeter * .09, perimeter * .41]);
        ctx.lineDashOffset = -perimeter * t * 1.3;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.setLineDash([]);

        points.forEach(function (p, i) {
          var x = p.x + p.dx * (1 - burst), y = p.y + p.dy * (1 - burst);
          var glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowSize);
          glow.addColorStop(0, color);
          glow.addColorStop(1, color + '00');
          ctx.globalAlpha = alpha * .72;
          ctx.fillStyle = glow;
          ctx.fillRect(p.x - glowSize, p.y - glowSize, glowSize * 2, glowSize * 2);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
          for (var j = 0; j < 9; j++) {
            var a = i * 2.1 + j * 2.4;
            var d = burst * (24 + j * 24);
            ctx.globalAlpha = alpha * (1 - burst);
            ctx.fillStyle = j % 2 ? color : '#fff';
            ctx.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 4, 4);
          }
          if (!chaos) return;
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = i % 2 ? '#40faff' : '#ff40aa';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          for (var k = 1; k < 13; k++) {
            var jitter = Math.sin(i * 17 + k * 23 + t * 64) * 12 * reach;
            ctx.lineTo(mix(p.x, p.x + p.dx, k / 13) + jitter, mix(p.y, p.y + p.dy, k / 13) - jitter);
          }
          ctx.lineTo(p.x + p.dx, p.y + p.dy);
          ctx.stroke();
          if (!(i % 2)) spider(ctx, p.x + p.dx * burst, p.y + p.dy * burst, t * 10 + i, 2);
        });
        if (chaos) {
          var split = Math.sin(t * 37) * 15;
          ctx.globalAlpha = alpha * .85;
          ctx.lineWidth = 4;
          [-1, 1].forEach(function (sign) {
            ctx.strokeStyle = sign > 0 ? '#ff255e' : '#2cffff';
            ctx.beginPath();
            ctx.roundRect(box.x + split * sign, box.y, box.width, box.height, r);
            ctx.stroke();
          });
        }
        crest(ctx, box, t, color, caption());
      }
      frame = requestAnimationFrame(paint);
    }
    paint();
    return function () {
      cancelAnimationFrame(frame);
      canvas.remove();
    };
  };
})();
