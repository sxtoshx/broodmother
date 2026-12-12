/* A short-lived layer driven by the same reversible clock as the menu. */
(function () {
  'use strict';
  function clamp(value) { return Math.min(1, Math.max(0, value)); }
  function mix(a, b, t) { return a + (b - a) * t; }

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

  window.menuSilk = function (run, color, chaos) {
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
    var anchors = [[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]];

    function paint() {
      var t = clamp(clock.currentTime / run.duration);
      var alpha = clamp(t / .09) * clamp((.81 - t) / .23);
      ctx.clearRect(0, 0, w, h);
      if (alpha > 0) {
        var box = run.button.getBoundingClientRect();
        var r = Math.min(22, box.height / 4) * clamp(1 - t);
        var burst = clamp((t - .05) / .45);
        var reach = 1 - Math.pow(1 - clamp((t - .02) / .19), 3);
        var points = anchors.map(function (p) {
          var inset = p[0] !== .5 && p[1] !== .5 ? r * .3 : 0;
          var x = box.left + inset + p[0] * (box.width - 2 * inset);
          var y = box.top + inset + p[1] * (box.height - 2 * inset);
          return { x:x, y:y, dx:(w * p[0] - x) * reach, dy:(h * p[1] - y) * reach };
        });

        // Each strand stretches between the moving rim and a fixed screen edge.
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha * .85;
        ctx.beginPath();
        points.forEach(function (p, i) {
          ctx.moveTo(p.x, p.y);
          var bow = .085 * Math.sin(i * 3 + t * 11) * (1 - burst);
          ctx.quadraticCurveTo(p.x + p.dx * .5 - p.dy * bow, p.y + p.dy * .5 + p.dx * bow,
            p.x + p.dx, p.y + p.dy);
        });
        ctx.stroke();
        ctx.lineWidth = .85;
        ctx.globalAlpha = alpha * reach * .48;
        ctx.strokeStyle = '#e5f7ff';
        ctx.beginPath();
        [.23, .53, .84].forEach(function (depth) {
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
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.width, box.height, r);
        ctx.stroke();
        var perimeter = (box.width + box.height) * 2;
        ctx.setLineDash([perimeter * .09, perimeter * .41]);
        ctx.lineDashOffset = -perimeter * t * 1.3;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);

        points.forEach(function (p, i) {
          var x = p.x + p.dx * (1 - burst), y = p.y + p.dy * (1 - burst);
          var glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
          glow.addColorStop(0, color);
          glow.addColorStop(1, color + '00');
          ctx.globalAlpha = alpha * .72;
          ctx.fillStyle = glow;
          ctx.fillRect(p.x - 46, p.y - 46, 92, 92);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(x, y, 2.3, 0, Math.PI * 2);
          ctx.fill();
          for (var j = 0; j < 5; j++) {
            var a = i * 2.1 + j * 2.4;
            var d = burst * (24 + j * 24);
            ctx.globalAlpha = alpha * (1 - burst);
            ctx.fillStyle = j % 2 ? color : '#fff';
            ctx.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 3, 3);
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
          if (!(i % 2)) spider(ctx, p.x + p.dx * burst, p.y + p.dy * burst, t * 10 + i, 1.3);
        });
        if (chaos) {
          var split = Math.sin(t * 37) * 9;
          ctx.globalAlpha = alpha * .85;
          ctx.lineWidth = 4;
          [-1, 1].forEach(function (sign) {
            ctx.strokeStyle = sign > 0 ? '#ff255e' : '#2cffff';
            ctx.beginPath();
            ctx.roundRect(box.x + split * sign, box.y, box.width, box.height, r);
            ctx.stroke();
          });
        }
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
