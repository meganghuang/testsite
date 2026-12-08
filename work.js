/* The primary-experiences panel.

   Three things live here: the slide carousel, the top bar's change of colour
   while the blue panel is behind it, and the drawing that is traced over the
   micrograph.

   The drawing is one flattened illustration cut into four parts - the T cell,
   the receptor, the arm with its gun, and the cancer cell - each revealed by a
   growing clip region on a canvas, so a raster can be "drawn" rather than just
   faded in. Round shapes are swept out by angle from their own centre, long
   ones are wiped along their length.

   Everything re-binds through reefWork(), because nav.js swaps <main> in place
   and the panel arrives as fresh elements. */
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

  /* ---------- the drawing ----------
     Coordinates are in the illustration's own frame; the canvas is scaled to
     whatever size the figure happens to be. */

  var FRAME = { w: 1155, h: 420 };
  var ART = [
    { key: "cell",     x: 0,   y: 16,  w: 321, h: 312, sweep: [160, 172, 230] },
    { key: "receptor", x: 313, y: 138, w: 219, h: 129 },
    { key: "gun",      x: 103, y: 287, w: 566, h: 133 },
    { key: "cancer",   x: 530, y: 0,   w: 625, h: 404 }
  ];
  var ORDER = ["cell", "receptor", "gun", "cancer"];

  // how much of each part is showing, 0 to 1
  var shown = { cell: 0, receptor: 0, gun: 0, cancer: 0 };
  var images = {}, loaded = 0;

  ORDER.forEach(function (k) {
    var im = new Image();
    im.onload = function () { loaded++; paint(); };
    im.src = "art-" + k + ".png?v=2";
    images[k] = im;
  });

  var cv = null, cx = null, inner = null, slot = null, photo = null,
      cursor = null, slides = null, dragging = false;

  function layout() {
    if (!cv || !slot) return null;
    var ib = inner.getBoundingClientRect(), fb = slot.getBoundingClientRect();
    var s = fb.width / 279;                       // the design's figure width

    if (photo && !dragging) {                     // the photo sits over its spacer
      photo.style.left = (fb.left - ib.left) + "px";
      photo.style.top = (fb.top - ib.top) + "px";
      photo.style.width = fb.width + "px";
    }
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
    var k = (box.w / FRAME.w) * dpr;              // frame units -> device pixels
    cx.setTransform(k, 0, 0, k, 0, 0);
    return box;
  }

  function paint() {
    if (!cv || !cx) return;
    cx.clearRect(0, 0, FRAME.w, FRAME.h);
    for (var i = 0; i < ART.length; i++) {
      var p = ART[i], v = shown[p.key], im = images[p.key];
      if (v <= 0 || !im || !im.complete) continue;
      cx.save();
      if (v < 1) {
        cx.beginPath();
        if (p.sweep) {                            // sweep round, as if drawing the curve
          var a0 = -Math.PI / 2;
          cx.moveTo(p.sweep[0], p.sweep[1]);
          cx.arc(p.sweep[0], p.sweep[1], p.sweep[2], a0, a0 + Math.PI * 2 * v);
          cx.closePath();
        } else {                                  // wipe along its length
          cx.rect(p.x, p.y, p.w * v, p.h);
        }
        cx.clip();
      }
      cx.drawImage(im, p.x, p.y, p.w, p.h);
      cx.restore();
    }
  }

  /* ---------- small tween helper ---------- */

  var busy = false;

  function tween(ms, step) {
    return new Promise(function (done) {
      if (reduce || ms <= 0) { step(1); done(); return; }
      var t0 = null;
      function frame(now) {
        if (t0 === null) t0 = now;
        var u = Math.min(1, (now - t0) / ms);
        step(u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);   // ease in out
        if (u < 1) window.requestAnimationFrame(frame);
        else done();
      }
      window.requestAnimationFrame(frame);
    });
  }
  function wait(ms) {
    return new Promise(function (d) { window.setTimeout(d, reduce ? 0 : ms); });
  }
  function draw(key, ms) {
    return tween(ms, function (u) { shown[key] = u; paint(); });
  }
  function erase(key, ms) {
    return tween(ms, function (u) { shown[key] = 1 - u; paint(); });
  }

  /* ---------- the photo, and the pointer that drags it ---------- */

  /* The pointer takes hold of the photo and throws it away down and to the
     right: rightwards at a steady rate while the fall accelerates, which is
     the arc a thrown thing makes. p is 0 at rest and 1 once it has gone. */
  function placePhoto(p) {
    if (!photo || !slot) return;
    var ib = inner.getBoundingClientRect(), sb = slot.getBoundingClientRect();
    var span = ib.width - (sb.left - ib.left) + 120;
    var drop = ib.height - (sb.top - ib.top) + 100;
    photo.style.transform = "translate(" + (span * p) + "px," + (drop * p * p) +
                            "px) rotate(" + (16 * p * p) + "deg)";
    photo.style.opacity = String(Math.max(0, Math.min(1, (1 - p) * 3)));
  }

  function dragPhoto(out) {
    if (!photo) return Promise.resolve();
    dragging = true;
    if (reduce) {
      placePhoto(out ? 1 : 0);
      dragging = false;
      return Promise.resolve();
    }
    cursor.style.opacity = "1";
    return tween(820, function (u) {
      placePhoto(out ? u : 1 - u);
      var fb = photo.getBoundingClientRect(), ib = inner.getBoundingClientRect();
      cursor.style.left = (fb.left - ib.left + fb.width * 0.82) + "px";
      cursor.style.top = (fb.top - ib.top + fb.height * 0.86) + "px";
    }).then(function () {
      return wait(120);
    }).then(function () {
      cursor.style.opacity = "0";
      dragging = false;
    });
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
    var total = lines.join("").length, at = 0;
    return tween(Math.max(600, total * 17), function (u) {
      var want = Math.round(u * total);
      if (want === at) return;
      at = want;
      var left = at;
      spans.forEach(function (s) {
        var take = Math.max(0, Math.min(s.text.length, left));
        s.node.textContent = s.text.slice(0, take);
        left -= take;
      });
    }).then(function () { el.classList.remove("is-typing"); });
  }

  function swapText(from, to, dir) {
    var out = slides[from], into = slides[to];
    out.classList.add(dir > 0 ? "go-left" : "go-right");
    return wait(reduce ? 0 : 260).then(function () {
      out.classList.remove("is-on", "go-left", "go-right");
      into.classList.add("is-on", dir > 0 ? "from-right" : "from-left");
      // force a frame so the entry transition actually runs
      void into.offsetWidth;
      into.classList.remove("from-right", "from-left");
      return typeMeta(into.querySelector(".slide__meta"));
    });
  }

  /* ---------- the sequence ---------- */

  var at = 0, traced = false;

  function toState(from, n, dir) {
    // n is the slide index, and which parts of the drawing are on show
    var steps = [];
    function cellFirst() {
      if (shown.cell < 1) steps.push(function () { return draw("cell", 1000); });
    }
    if (from === 0 && n === 1) {
      cellFirst();
      steps.push(function () { return draw("receptor", 700); });
      steps.push(function () { return dragPhoto(true); });
    } else if (from === 1 && n === 2) {
      steps.push(function () { return draw("cancer", 820); });
      steps.push(function () { return draw("gun", 640); });
    } else if (from === 2 && n === 0) {
      // back to the start means the bare photo again, so the cell goes too
      steps.push(function () { return erase("gun", 420); });
      steps.push(function () { return erase("cancer", 520); });
      steps.push(function () { return erase("receptor", 420); });
      steps.push(function () { return erase("cell", 560); });
      steps.push(function () { return dragPhoto(false); });
    } else if (from === 1 && n === 0) {
      steps.push(function () { return dragPhoto(false); });
      steps.push(function () { return erase("receptor", 460); });
      steps.push(function () { return erase("cell", 560); });
    } else if (from === 2 && n === 1) {
      steps.push(function () { return erase("gun", 420); });
      steps.push(function () { return erase("cancer", 520); });
    } else if (from === 0 && n === 2) {
      cellFirst();
      steps.push(function () { return draw("receptor", 560); });
      steps.push(function () { return dragPhoto(true); });
      steps.push(function () { return draw("cancer", 620); });
      steps.push(function () { return draw("gun", 480); });
    }
    var chain = swapText(from, n, dir);
    steps.forEach(function (fn) { chain = chain.then(fn); });
    return chain;
  }

  /* Clicks are never turned away: each one is remembered and the sequence
     plays them out in order, so holding down the arrows runs the whole
     animation through rather than dropping the steps that arrive mid-stride. */
  var queue = [], QMAX = 4;

  function pump() {
    if (busy || !queue.length || !slides) return;
    busy = true;
    var dir = queue.shift();
    var was = at;
    var n = (at + dir + slides.length) % slides.length;
    at = n;
    toState(was, n, dir).then(function () {
      busy = false;
      pump();
    }, function () {
      at = was; busy = false; pump();
    });
  }

  function go(dir) {
    if (!slides) return;
    if (queue.length >= QMAX) return;        // a sensible ceiling on the backlog
    queue.push(dir);
    pump();
  }

  /* ---------- wiring ---------- */

  var io = null, keys = null;

  function init() {
    panel = document.querySelector(".work");
    measure();
    if (io) { io.disconnect(); io = null; }
    if (!panel) return;

    inner = panel.querySelector(".work__inner");
    slides = panel.querySelectorAll(".slide");
    cv = panel.querySelector(".work__art");
    cursor = panel.querySelector(".work__cursor");
    var prev = panel.querySelector(".work__arrow--prev");
    var next = panel.querySelector(".work__arrow--next");
    if (!inner || !cv || slides.length < 2) return;
    cx = cv.getContext("2d");

    at = 0; busy = false; traced = false; dragging = false; queue = [];
    shown = { cell: 0, receptor: 0, gun: 0, cancer: 0 };
    slot = slides[0].querySelector(".slide__figure");
    photo = panel.querySelector(".work__photo");
    if (photo) { photo.style.transform = ""; photo.style.opacity = "1"; }
    if (slot && photo) placePhoto(0);
    layout();
    paint();

    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });
    // left/right or A/D, from anywhere on the page, while the panel is in view
    if (keys) document.removeEventListener("keydown", keys);
    keys = function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var el = ev.target, tag = el && el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
          (el && el.isContentEditable)) return;
      var k = ev.key;
      var back = (k === "ArrowLeft" || k === "a" || k === "A");
      var fwd = (k === "ArrowRight" || k === "d" || k === "D");
      if (!back && !fwd) return;
      if (!panel) return;
      var r = panel.getBoundingClientRect();
      if (r.bottom < 60 || r.top > (window.innerHeight || 0) - 60) return;
      ev.preventDefault();
      go(back ? -1 : 1);
    };
    document.addEventListener("keydown", keys);

    window.addEventListener("resize", function () { layout(); paint(); });

    // the first trace starts when the panel has properly come into view
    if (!window.IntersectionObserver) { shown.cell = 1; paint(); return; }
    io = new window.IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting && !traced) {
          traced = true;
          io.disconnect(); io = null;
          draw("cell", 1500);
          return;
        }
      }
    }, { threshold: 0.35 });
    io.observe(panel);
  }

  window.reefWork = init;
  init();
})();
