/* --------------------------------------------------------------------------
   Two manta rays gliding along the paths drawn on the design mockup.

   The silhouette is a parametric outline, not stored artwork: for each point
   t across the wingspan (-1 .. 1) the leading edge is swept back and the
   trailing edge follows at a tapering chord, giving the delta body and raked
   wingtips. The wingbeat foreshortens the span and lets the tips lag behind
   the disc. Shape approach follows the per-animal samplers in
   Ascii-Animals-extension by Pawan-webdeveloper (MIT).

   PATHS are the two arrows from the mockup, traced from the drawing and
   stored as viewport fractions, so they rescale with the window. Both run
   from off-screen to off-screen, so the loop never shows a jump.

   No dependencies. Honours prefers-reduced-motion; pauses when tab hidden.
   -------------------------------------------------------------------------- */
(function () {
  "use strict";

  var canvas = document.getElementById("mantas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");

  var INK = "120,140,175";          // silhouette tint over the page background

  var PATHS = [
    { // enters lower right, sweeps up across the page, exits past the nav
      knots: [
      [1.1274, 0.8299],
      [0.9989, 0.4435],
      [0.9690, 0.3534],
      [0.9298, 0.2894],
      [0.8837, 0.2454],
      [0.8333, 0.2151],
      [0.7811, 0.1924],
      [0.7294, 0.1710],
      [0.6808, 0.1448],
      [0.6378, 0.1076],
      [0.4107, -0.0883]
      ],
      span: 0.155, alpha: 0.13, speed: 24, beat: 0.20, start: 0.14
    },
    { // enters at the top, curves down behind the portrait, exits bottom right
      knots: [
      [0.8055, -0.3981],
      [0.7032, 0.0122],
      [0.6742, 0.1282],
      [0.6566, 0.1878],
      [0.6414, 0.3318],
      [0.6450, 0.4793],
      [0.6675, 0.6155],
      [0.7045, 0.7405],
      [0.7508, 0.8560],
      [0.8012, 0.9637],
      [0.9626, 1.3088]
      ],
      span: 0.172, alpha: 0.17, speed: 21, beat: 0.17, start: 0.55
    }
  ];

  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W = 0, H = 0, dpr = 1, rays = [], last = 0, running = false;

  /* ---------- shape, in units of half a wingspan ---------- */

  function leadEdge(t) {                        // front edge, swept back
    var s = Math.max(0, (Math.abs(t) - 0.16) / 0.84);
    return 0.45 - Math.pow(s, 1.15);
  }
  function chord(t) {                           // front-to-back depth of the wing
    return 0.87 * Math.pow(1 - Math.abs(t), 1.30);
  }

  function mantaPath(f) {
    var N = 44, a = Math.abs(f), i, t, y, sweep;
    ctx.beginPath();
    for (i = 0; i <= N; i++) {                  // leading edge, tip to tip
      t = -1 + (2 * i) / N;
      y = t * (1 - 0.26 * a * t * t);
      sweep = -0.17 * a * t * t;
      if (i === 0) ctx.moveTo(leadEdge(t) + sweep, y);
      else ctx.lineTo(leadEdge(t) + sweep, y);
    }
    for (i = N; i >= 0; i--) {                  // trailing edge, back again
      t = -1 + (2 * i) / N;
      y = t * (1 - 0.26 * a * t * t);
      sweep = -0.17 * a * t * t;
      ctx.lineTo(leadEdge(t) - chord(t) + sweep, y);
    }
    ctx.closePath();
    ctx.fill();

    for (i = -1; i <= 1; i += 2) {              // the two cephalic fins
      var by = i * 0.16 * (1 - 0.0067 * a);
      ctx.beginPath();
      ctx.moveTo(0.44, by - i * 0.02);
      ctx.quadraticCurveTo(0.64, i * 0.185, 0.70, i * 0.23);
      ctx.quadraticCurveTo(0.58, i * 0.225, 0.42, i * 0.205);
      ctx.closePath();
      ctx.fill();
    }

    var bend = 0.12 * f;                        // whip tail, trails the beat
    ctx.beginPath();
    ctx.moveTo(-0.42, -0.05);
    ctx.quadraticCurveTo(-0.95, bend * 0.45, -1.45, bend);
    ctx.quadraticCurveTo(-0.95, bend * 0.45 + 0.018, -0.42, 0.05);
    ctx.closePath();
    ctx.fill();
  }

  /* ---------- path sampling ---------- */

  // Catmull-Rom through the knots, resampled to a polyline with arc lengths.
  function buildPolyline(knots) {
    var pts = [], i, j, u, p0, p1, p2, p3, u2, u3, STEPS = 24;
    for (i = 0; i < knots.length - 1; i++) {
      p0 = knots[Math.max(0, i - 1)];
      p1 = knots[i];
      p2 = knots[i + 1];
      p3 = knots[Math.min(knots.length - 1, i + 2)];
      for (j = 0; j < STEPS; j++) {
        u = j / STEPS; u2 = u * u; u3 = u2 * u;
        pts.push([
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * u +
                 (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 +
                 (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u +
                 (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
                 (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3)
        ]);
      }
    }
    pts.push(knots[knots.length - 1].slice());

    var cum = [0], total = 0;
    for (i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(total);
    }
    return { pts: pts, cum: cum, total: total };
  }

  function at(poly, s) {                        // position + heading at arc length s
    var c = poly.cum, lo = 0, hi = c.length - 1, mid;
    s = ((s % poly.total) + poly.total) % poly.total;
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (c[mid] <= s) lo = mid; else hi = mid; }
    var a = poly.pts[lo], b = poly.pts[hi];
    var seg = c[hi] - c[lo] || 1;
    var k = (s - c[lo]) / seg;
    return {
      x: a[0] + (b[0] - a[0]) * k,
      y: a[1] + (b[1] - a[1]) * k,
      heading: Math.atan2(b[1] - a[1], b[0] - a[0])
    };
  }

  /* ---------- setup ---------- */

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    rays = PATHS.map(function (P, i) {
      var knots = P.knots.map(function (k) { return [k[0] * W, k[1] * H]; });
      var poly = buildPolyline(knots);
      return {
        poly: poly,
        s: (rays[i] ? rays[i].sFrac : P.start) * poly.total,
        sFrac: rays[i] ? rays[i].sFrac : P.start,
        phase: rays[i] ? rays[i].phase : i * 2.1,
        span: Math.max(110, Math.min(280, P.span * W)),
        alpha: P.alpha, speed: P.speed, beat: P.beat
      };
    });
    render();
  }

  /* ---------- loop ---------- */

  function render() {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < rays.length; i++) {
      var r = rays[i];
      var p = at(r.poly, r.s);
      var sn = Math.sin(r.phase);
      var f = (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), 0.75);  // dwell at full stroke
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.heading);
      ctx.scale(r.span / 2, r.span / 2);
      ctx.fillStyle = "rgba(" + INK + "," + r.alpha + ")";
      mantaPath(f);
      ctx.restore();
    }
  }

  function frame(now) {
    if (!running) return;
    var t = now / 1000;
    var dt = Math.min(0.05, last ? t - last : 0.016);
    last = t;
    for (var i = 0; i < rays.length; i++) {
      var r = rays[i];
      r.s = (r.s + r.speed * dt) % r.poly.total;
      r.sFrac = r.s / r.poly.total;
      r.phase += r.beat * Math.PI * 2 * dt;
    }
    render();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce) return;
    running = true; last = 0;
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop(); else start();
  });

  resize();
  start();
})();
