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

  var SILHOUETTE = "#e2e4ea";       // solid light grey, colour-picked from the page

  var PATHS = [
    { // enters lower right, sweeps up across the page, exits past the nav
      knots: [
      [1.1331, 0.8469],
      [0.9989, 0.4435],
      [0.9690, 0.3534],
      [0.9298, 0.2894],
      [0.8837, 0.2454],
      [0.8333, 0.2151],
      [0.7811, 0.1924],
      [0.7294, 0.1710],
      [0.6808, 0.1448],
      [0.6378, 0.1076],
      [0.2294, -0.2448]
      ],
      span: 0.155, speed: 37.4, beat: 0.20, starts: [0.367, 0.867], sizes: [1.00, 0.86]
    },
    { // enters at the top, curves down behind the portrait, exits bottom right
      knots: [
      [0.7685, -0.2496],
      [0.7032, 0.0122],
      [0.6742, 0.1282],
      [0.6566, 0.1878],
      [0.6414, 0.3318],
      [0.6450, 0.4793],
      [0.6675, 0.6155],
      [0.7045, 0.7405],
      [0.7508, 0.8560],
      [0.8012, 0.9637],
      [0.9323, 1.2440]
      ],
      span: 0.172, speed: 31.2, beat: 0.17, starts: [0.697, 0.197], sizes: [1.00, 0.89]
    }
  ];

  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W = 0, H = 0, dpr = 1, rays = [], last = 0, running = false;

  /* ---------- shape, in units of half a wingspan ----------
     Edge profiles are fifth-order fits to a dorsal-view manta outline:
     the leading edge bulges forward at the shoulder then rakes back to a
     blunt tip, the trailing edge sweeps strongly forward, which is what
     gives the wing its crescent. Max residual 0.035 and 0.020 of a
     half-span respectively. -------------------------------------------- */

  function leadEdge(t) {
    var a = Math.abs(t);
    return 0.44714 + a * (1.46602 + a * (-10.73814 + a * (22.99995 + a * (-20.74352 + a * 6.81915))));
  }
  function trailEdge(t) {
    var a = Math.abs(t);
    return -0.49542 + a * (0.39576 + a * (3.01682 + a * (-9.88403 + a * (11.95195 + a * -4.83966))));
  }

  var FIN = [[0.490, 0.200], [0.530, 0.190], [0.575, 0.165], [0.591, 0.140],
             [0.565, 0.112], [0.520, 0.088], [0.480, 0.080]];

  function mantaPath(f) {
    var N = 60, a = Math.abs(f), i, t, y, sweep;

    ctx.beginPath();                            // disc: leading edge out, trailing edge back
    for (i = 0; i <= N; i++) {
      t = -1 + (2 * i) / N;
      y = t * (1 - 0.26 * a * t * t);
      sweep = -0.17 * a * t * t;
      if (i === 0) ctx.moveTo(leadEdge(t) + sweep, y);
      else ctx.lineTo(leadEdge(t) + sweep, y);
    }
    for (i = N; i >= 0; i--) {
      t = -1 + (2 * i) / N;
      y = t * (1 - 0.26 * a * t * t);
      sweep = -0.17 * a * t * t;
      ctx.lineTo(trailEdge(t) + sweep, y);
    }
    ctx.closePath();

    var k = 1 - 0.0104 * a;                     // the two cephalic fins
    for (i = 0; i < FIN.length; i++) {          // +y fin, listed order
      if (i === 0) ctx.moveTo(FIN[i][0], FIN[i][1] * k);
      else ctx.lineTo(FIN[i][0], FIN[i][1] * k);
    }
    ctx.closePath();
    for (i = FIN.length - 1; i >= 0; i--) {     // -y fin, reversed to match winding
      if (i === FIN.length - 1) ctx.moveTo(FIN[i][0], -FIN[i][1] * k);
      else ctx.lineTo(FIN[i][0], -FIN[i][1] * k);
    }
    ctx.closePath();

    var bend = 0.10 * f;                        // whip tail, trails the beat
    ctx.moveTo(-0.46, 0.055);
    ctx.quadraticCurveTo(-0.82, bend * 0.4 + 0.014, -1.165, bend);
    ctx.quadraticCurveTo(-0.82, bend * 0.4, -0.46, -0.055);
    ctx.closePath();

    ctx.fill();                                 // single fill: no seams where parts meet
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

    var prev = rays, out = [], n = 0;
    PATHS.forEach(function (P) {
      var knots = P.knots.map(function (k) { return [k[0] * W, k[1] * H]; });
      var poly = buildPolyline(knots);             // one polyline, shared by its rays
      P.starts.forEach(function (st, j) {
        var old = prev[n];
        out.push({
          poly: poly,
          sFrac: old ? old.sFrac : st,
          s: (old ? old.sFrac : st) * poly.total,
          phase: old ? old.phase : n * 1.7,
          span: Math.max(110, Math.min(280, P.span * W)) * P.sizes[j],
          speed: P.speed,
          beat: P.beat
        });
        n++;
      });
    });
    rays = out;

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
      ctx.fillStyle = SILHOUETTE;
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
