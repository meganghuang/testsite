/* The primary-experiences panel.

   Three things live here: the slide carousel, the top bar's change of colour
   while the blue panel is behind it, and the illustration that is drawn over
   the micrograph when you click it.

   The drawing is the author's artwork cut into four parts - the T cell, the
   receptor, the cancer cell and the arm with its gun - each revealed by a
   growing clip region on a canvas, so a raster can be "drawn" rather than
   merely faded in. Round shapes are swept out by angle from their own centre;
   long ones are wiped along their length.

   Everything re-binds through reefWork(), because nav.js swaps <main> in place
   and the panel arrives as fresh elements. A generation counter retires any
   sequence still running against the old elements. */
(function () {
  "use strict";

  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- the bar over the blue panel ---------- */

  var header = document.querySelector("header");
  var onBlue = false, scrolled = false, ticking = false, panel = null;

  function measure() {
    ticking = false;
    if (!header) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var want = y > 4;
    if (want !== scrolled) { scrolled = want; header.classList.toggle("is-scrolled", scrolled); }
    var over = false;
    if (panel) {
      var r = panel.getBoundingClientRect();
      over = r.top <= header.offsetHeight && r.bottom >= 0;
    }
    if (over !== onBlue) { onBlue = over; header.classList.toggle("on-blue", onBlue); }
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(measure);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  /* ---------- timing helpers ---------- */

  var EASE = {
    both:   function (u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; },
    grab:   function (u) { return u * u * u; },              // hangs, then is flung
    settle: function (u) { return 1 - Math.pow(1 - u, 3); }  // arrives and eases in
  };

  function tween(ms, step, ease) {
    ease = ease || EASE.both;
    return new Promise(function (done) {
      if (reduce || ms <= 0) { step(1); done(); return; }
      var t0 = null;
      function frame(now) {
        if (t0 === null) t0 = now;
        var u = Math.min(1, (now - t0) / ms);
        step(ease(u));
        if (u < 1) window.requestAnimationFrame(frame);
        else done();
      }
      window.requestAnimationFrame(frame);
    });
  }
  function wait(ms) {
    return new Promise(function (d) { window.setTimeout(d, reduce ? 0 : ms); });
  }

  /* ---------- the drawing ----------
     Coordinates are the illustration's own; the canvas is scaled to whatever
     size the figure happens to be. */

  var FRAME = { w: 1155, h: 420 };
  var ART = [
    { key: "cell",     x: 0,   y: 16,  w: 321, h: 312, sweep: [160, 172, 230] },
    { key: "receptor", x: 313, y: 138, w: 219, h: 129 },
    { key: "cancer",   x: 530, y: 0,   w: 625, h: 404 },
    { key: "gun",      x: 103, y: 287, w: 566, h: 133 }
  ];
  var ORDER = ["cell", "receptor", "cancer", "gun"];

  var shown = { cell: 0, receptor: 0, cancer: 0, gun: 0 };
  var wipe = null;                      // frame x: everything right of this is gone
  var images = {};

  ORDER.forEach(function (k) {
    var im = new Image();
    im.onload = function () { paint(); };
    im.src = "art-" + k + ".png?v=2";
    images[k] = im;
  });

  var cv = null, cx = null, inner = null, slot = null, photo = null,
      cursor = null, slides = null, scale = 1;

  function layout() {
    if (!cv || !slot || !inner) return;
    var ib = inner.getBoundingClientRect(), fb = slot.getBoundingClientRect();
    var s = fb.width / 279;                       // the design's figure width
    scale = s;
    photo.style.left = (fb.left - ib.left) + "px";
    photo.style.top = (fb.top - ib.top) + "px";
    photo.style.width = fb.width + "px";
    photo.style.height = fb.height + "px";

    var box = {
      left: fb.left - ib.left + 44 * s,           // offsets measured off the design
      top: fb.top - ib.top + 38 * s,
      w: 660 * s,
      h: 240 * s
    };
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.left = box.left + "px";
    cv.style.top = box.top + "px";
    cv.style.width = box.w + "px";
    cv.style.height = box.h + "px";
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    var k = (box.w / FRAME.w) * dpr;
    cx.setTransform(k, 0, 0, k, 0, 0);
  }

  function paint() {
    if (!cv || !cx) return;
    cx.clearRect(0, 0, FRAME.w, FRAME.h);
    cx.save();
    if (wipe !== null) {                          // the returning photo clears as it passes
      cx.beginPath();
      cx.rect(0, 0, Math.max(0, wipe), FRAME.h);
      cx.clip();
    }
    for (var i = 0; i < ART.length; i++) {
      var p = ART[i], v = shown[p.key], im = images[p.key];
      if (v <= 0 || !im || !im.complete) continue;
      cx.save();
      if (v < 1) {
        cx.beginPath();
        if (p.sweep) {                            // swept round, as if drawn
          var a0 = -Math.PI / 2;
          cx.moveTo(p.sweep[0], p.sweep[1]);
          cx.arc(p.sweep[0], p.sweep[1], p.sweep[2], a0, a0 + Math.PI * 2 * v);
          cx.closePath();
        } else {                                  // wiped along its length
          cx.rect(p.x, p.y, p.w * v, p.h);
        }
        cx.clip();
      }
      cx.drawImage(im, p.x, p.y, p.w, p.h);
      cx.restore();
    }
    cx.restore();
  }

  function draw(key, ms) {
    return tween(ms, function (u) { shown[key] = u; paint(); });
  }

  /* ---------- the photo, and the pointer that throws it ---------- */

  function offRight() {                           // how far to clear the panel
    var ib = inner.getBoundingClientRect(), sb = slot.getBoundingClientRect();
    return ib.width - (sb.left - ib.left) + 140;
  }

  function placePhoto(p) {
    // p is 0 at rest and 1 once gone: rightwards steadily, the fall gathering
    var ib = inner.getBoundingClientRect(), sb = slot.getBoundingClientRect();
    var span = offRight();
    var drop = ib.height - (sb.top - ib.top) + 110;
    photo.style.transform = "translate(" + (span * p) + "px," + (drop * p * p) +
                            "px) rotate(" + (18 * p * p) + "deg)";
    photo.style.opacity = String(Math.max(0, Math.min(1, (1 - p) * 3.4)));
  }

  function followCursor() {
    var fb = photo.getBoundingClientRect(), ib = inner.getBoundingClientRect();
    cursor.style.left = (fb.left - ib.left + fb.width * 0.82) + "px";
    cursor.style.top = (fb.top - ib.top + fb.height * 0.86) + "px";
  }

  function throwPhoto() {
    if (reduce) { placePhoto(1); return Promise.resolve(); }
    followCursor();
    cursor.style.opacity = "1";
    return wait(420).then(function () {           // the pointer arrives and takes hold
      return tween(1700, function (u) {
        placePhoto(u);
        followCursor();
      }, EASE.grab);
    }).then(function () {
      cursor.style.opacity = "0";
    });
  }

  /* The photo comes back along its own row from off the right and sweeps the
     drawing away: anything the photo has already passed is clipped off. */
  function slideBackAndWipe() {
    var span = offRight();
    photo.style.opacity = "1";
    photo.style.transform = "translate(" + span + "px,0) rotate(0deg)";
    wipe = FRAME.w + 40;
    paint();
    if (reduce) {
      photo.style.transform = "";
      shown = { cell: 0, receptor: 0, cancer: 0, gun: 0 };
      wipe = null; paint();
      return Promise.resolve();
    }
    var k = (660 * scale) / FRAME.w;              // frame units -> css pixels
    return tween(1600, function (u) {
      var x = span * (1 - u);
      photo.style.transform = "translate(" + x + "px,0) rotate(0deg)";
      wipe = (x - 44 * scale) / k;                // the photo's left edge, in frame units
      paint();
    }, EASE.settle).then(function () {
      photo.style.transform = "";
      shown = { cell: 0, receptor: 0, cancer: 0, gun: 0 };
      wipe = null;
      paint();
    });
  }

  /* ---------- the sequence ---------- */

  var gen = 0, playing = false, HOLD = 15000, PAUSE = 750;

  function ready(on) {
    if (!photo) return;
    photo.classList.toggle("is-ready", !!on);
    photo.disabled = !on;
  }

  function play() {
    if (playing || !photo) return;
    playing = true;
    ready(false);
    var g = gen;
    var steps = [
      function () { return draw("cell", 1600); },
      function () { return wait(PAUSE); },
      function () { return draw("receptor", 950); },
      function () { return wait(PAUSE); },
      function () { return throwPhoto(); },
      function () { return wait(PAUSE); },
      function () { return draw("cancer", 1200); },
      function () { return wait(PAUSE); },
      function () { return draw("gun", 850); },
      function () { return wait(HOLD); },
      function () { return slideBackAndWipe(); }
    ];
    var chain = Promise.resolve();
    steps.forEach(function (fn) {
      chain = chain.then(function () {
        if (g !== gen) return Promise.reject(new Error("retired"));
        return fn();
      });
    });
    chain.then(function () {
      if (g !== gen) return;
      playing = false; ready(true);
    }, function () { /* retired by a re-init */ });
  }

  /* ---------- the words ---------- */

  function typeMeta(el) {
    var lines = (el.getAttribute("data-lines") || "").split("|");
    el.innerHTML = "";
    el.classList.add("is-typing");
    var spans = lines.map(function (txt, i) {
      if (i) el.appendChild(document.createElement("br"));
      var s = document.createElement("span");
      el.appendChild(s);
      return { node: s, text: txt };
    });
    if (reduce) {
      spans.forEach(function (s) { s.node.textContent = s.text; });
      el.classList.remove("is-typing");
      return Promise.resolve();
    }
    var total = lines.join("").length, done = 0;
    return tween(Math.max(600, total * 17), function (u) {
      var want = Math.round(u * total);
      if (want === done) return;
      done = want;
      var left = done;
      spans.forEach(function (s) {
        var take = Math.max(0, Math.min(s.text.length, left));
        s.node.textContent = s.text.slice(0, take);
        left -= take;
      });
    }, function (u) { return u; }).then(function () {
      el.classList.remove("is-typing");
    });
  }

  /* ---------- the carousel ----------
     The slides only carry words now; the drawing runs on its own. */

  var at = 0, queue = [], QMAX = 4, swapping = false;

  function swapText(from, to, dir) {
    var out = slides[from], into = slides[to];
    out.classList.add(dir > 0 ? "go-left" : "go-right");
    return wait(reduce ? 0 : 260).then(function () {
      out.classList.remove("is-on", "go-left", "go-right");
      into.classList.add("is-on", dir > 0 ? "from-right" : "from-left");
      void into.offsetWidth;                      // force a frame so the entry runs
      into.classList.remove("from-right", "from-left");
      layout();
      return typeMeta(into.querySelector(".slide__meta"));
    });
  }

  function pump() {
    if (swapping || !queue.length || !slides) return;
    swapping = true;
    var g = gen;
    var dir = queue.shift();
    var was = at;
    at = (at + dir + slides.length) % slides.length;
    swapText(was, at, dir).then(function () {
      swapping = false;
      if (g === gen) pump();
    }, function () { swapping = false; });
  }

  function go(dir) {
    if (!slides || queue.length >= QMAX) return;
    queue.push(dir);
    pump();
  }

  /* ---------- wiring ---------- */

  var keys = null;

  function init() {
    gen++;
    panel = document.querySelector(".work");
    measure();
    if (keys) { document.removeEventListener("keydown", keys); keys = null; }
    if (!panel) return;

    inner = panel.querySelector(".work__inner");
    slides = panel.querySelectorAll(".slide");
    cv = panel.querySelector(".work__art");
    cursor = panel.querySelector(".work__cursor");
    photo = panel.querySelector(".work__photo");
    var prev = panel.querySelector(".work__arrow--prev");
    var next = panel.querySelector(".work__arrow--next");
    if (!inner || !cv || !photo || slides.length < 2) return;
    cx = cv.getContext("2d");

    at = 0; queue = []; swapping = false; playing = false;
    shown = { cell: 0, receptor: 0, cancer: 0, gun: 0 };
    wipe = null;
    slot = slides[0].querySelector(".slide__figure");
    photo.style.transform = "";
    photo.style.opacity = "1";
    layout();
    paint();
    ready(true);

    photo.addEventListener("click", play);
    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });

    // left/right or A/D, from anywhere on the page, while the panel is in view
    keys = function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var el = ev.target, tag = el && el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
          (el && el.isContentEditable)) return;
      var k = ev.key;
      var back = (k === "ArrowLeft" || k === "a" || k === "A");
      var fwd = (k === "ArrowRight" || k === "d" || k === "D");
      if ((!back && !fwd) || !panel) return;
      var r = panel.getBoundingClientRect();
      if (r.bottom < 60 || r.top > (window.innerHeight || 0) - 60) return;
      ev.preventDefault();
      go(back ? -1 : 1);
    };
    document.addEventListener("keydown", keys);

    window.addEventListener("resize", function () { layout(); paint(); });
  }

  window.reefWork = init;
  init();
})();
