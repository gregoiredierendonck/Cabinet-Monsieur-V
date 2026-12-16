// Survol du nom du site : le texte se décompose en pixels qui se dilatent
// vers l'extérieur (explosion), puis se recomposent.
(function () {
  var mark = document.querySelector('.site-header .logo--fx .wordmark');
  if (!mark || !window.matchMedia) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var running = false, PAD = 30, STEP = 1.5, DURATION = 1400;

  function rasterize(dpr) {
    var r = mark.getBoundingClientRect();
    var w = Math.ceil(r.width + PAD * 2), h = Math.ceil(r.height + PAD * 2);
    var off = document.createElement('canvas');
    off.width = w * dpr; off.height = h * dpr;
    var c = off.getContext('2d', { willReadFrequently: true });
    c.scale(dpr, dpr);
    Array.prototype.forEach.call(mark.children, function (line) {
      if (line.tagName === 'CANVAS') return;
      var cs = getComputedStyle(line), lr = line.getBoundingClientRect();
      c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      if ('letterSpacing' in c) c.letterSpacing = cs.letterSpacing;
      c.textBaseline = 'middle';
      c.fillStyle = cs.color; c.strokeStyle = cs.color;
      var x = lr.left - r.left + PAD, y = lr.top - r.top + PAD + lr.height / 2;
      c.fillText(line.textContent, x, y);
      var sw = parseFloat(cs.webkitTextStrokeWidth) || 0;
      if (sw) { c.lineWidth = sw; c.strokeText(line.textContent, x, y); }
    });
    var data = c.getImageData(0, 0, off.width, off.height).data, pts = [];
    var s = Math.round(STEP * dpr);
    for (var y = 0; y < off.height; y += s) {
      for (var x = 0; x < off.width; x += s) {
        if (data[(y * off.width + x) * 4 + 3] > 110) pts.push({ x: x / dpr, y: y / dpr });
      }
    }
    return { w: w, h: h, pts: pts, color: getComputedStyle(mark).color };
  }

  function play() {
    if (running || reduce.matches) return;
    running = true;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var R = rasterize(dpr);
    var cx = R.w / 2, cy = R.h / 2;
    R.pts.forEach(function (p) {
      var dx = p.x - cx, dy = p.y - cy, a = Math.random() * Math.PI * 2;
      p.vx = dx * (0.06 + Math.random() * 0.06) + Math.cos(a) * (1 + Math.random() * 3);
      p.vy = dy * (0.25 + Math.random() * 0.2) + Math.sin(a) * (1 + Math.random() * 3);
      p.d = Math.random() * 0.06;            // léger décalage pour un éclat moins mécanique
    });
    var cv = document.createElement('canvas');
    cv.className = 'fx-canvas'; cv.setAttribute('aria-hidden', 'true');
    cv.width = R.w * dpr; cv.height = R.h * dpr;
    cv.style.width = R.w + 'px'; cv.style.height = R.h + 'px';
    cv.style.left = -PAD + 'px'; cv.style.top = -PAD + 'px';
    mark.appendChild(cv); mark.classList.add('fx-run');
    var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = R.color;
    var t0 = performance.now();
    function frame(now) {
      var t = Math.min((now - t0) / DURATION, 1);
      ctx.clearRect(0, 0, R.w, R.h);
      for (var i = 0; i < R.pts.length; i++) {
        var p = R.pts[i];
        var u = Math.min(Math.max((t - p.d) / (1 - p.d), 0), 1);
        var k = 0.5 - 0.5 * Math.cos(2 * Math.PI * u);           // aller-retour très doux, sans rebond
        var size = STEP * (1 + 0.7 * k);                          // les pixels « gonflent »
        ctx.globalAlpha = 1 - 0.2 * k;
        ctx.fillRect(p.x + p.vx * k - size / 2 + STEP / 2, p.y + p.vy * k - size / 2 + STEP / 2, size, size);
      }
      if (t < 1) requestAnimationFrame(frame);
      else { cv.remove(); mark.classList.remove('fx-run'); running = false; }
    }
    requestAnimationFrame(frame);
  }

  var link = mark.closest('a');
  function start() { (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(play); }
  link.addEventListener('mouseenter', start);
  link.addEventListener('focus', function () { if (link.matches(':focus-visible')) start(); });
})();
