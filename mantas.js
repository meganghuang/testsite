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

  /* The fish sit on their own canvas so they can carry a lighter blur than
     the rays, and so they paint over them. */
  var fcanvas = document.getElementById("fish");
  if (!fcanvas) {
    fcanvas = document.createElement("canvas");
    fcanvas.id = "fish";
    fcanvas.setAttribute("aria-hidden", "true");
    fcanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;" +
                            "z-index:0;pointer-events:none;filter:blur(1.5px)";
    canvas.parentNode.insertBefore(fcanvas, canvas.nextSibling);
  }
  var fctx = fcanvas.getContext("2d");

  var SILHOUETTE = "#e2e4ea";       // solid light grey, colour-picked from the page
  var FISHCOL    = "#ffffff";       // the fish read only where they cross a ray
  var SIZE = 1.18;                  // overall silhouette scale

  /* ---------- the fish schools ----------
     Small white fish trailing the rays on the second path, a little to its
     left. They ride the same polyline as those rays at a fixed arc-length lag,
     so they stay behind their manta instead of drifting away from it. */
  var FISH = {
    path:  1,        // index into PATHS
    size:  [0, 0],   // school sizes, drawn once and kept across resizes
    min:   6, max: 12,
    len:   0.0366,   // body length as a fraction of viewport width
    side:  0.030,    // how far left of the path the school swims
    gap:   0.55      // spacing along the path, in body lengths
  };

  /* Dorsal view, to match the rays: the body is symmetric about the midline,
     so only the right-hand side is stored, snout first, and fishPath mirrors
     it. Seen from above there is no dorsal or anal fin to draw - what shows is
     the pair of pectoral fins on the flanks and the caudal fin edge-on. The
     peduncle is kept thick enough that the tail does not read as a detached
     blob once the silhouette is scaled down and blurred. */
  var SIDE = [[0.460, 0.000], [0.425, 0.032], [0.370, 0.060], [0.300, 0.082],
              [0.240, 0.093], [0.215, 0.096],
              [0.125, 0.152], [0.075, 0.128],      // pectoral fin: tip, trailing edge
              [0.060, 0.088],                      // back onto the body
              [-0.020, 0.079], [-0.110, 0.065], [-0.210, 0.050], [-0.300, 0.038],
              [-0.370, 0.032],                     // caudal peduncle
              [-0.440, 0.046], [-0.505, 0.032], [-0.540, 0.000]];

  var PATHS = [
    { // enters lower right, sweeps up across the page, exits past the nav
      knots: [
      [1.1563, 0.9343],
      [1.1301, 0.8525],
      [1.1039, 0.7707],
      [1.0776, 0.6889],
      [1.0514, 0.6071],
      [1.0252, 0.5253],
      [0.9989, 0.4435],
      [0.9728, 0.3619],
      [0.9351, 0.2962],
      [0.8892, 0.2496],
      [0.8393, 0.2181],
      [0.7880, 0.1951],
      [0.7364, 0.1741],
      [0.6855, 0.1479],
      [0.6378, 0.1076],
      [0.5899, 0.0674],
      [0.5420, 0.0271],
      [0.4942, -0.0132],
      [0.4463, -0.0535],
      [0.3985, -0.0938],
      [0.3506, -0.1341],
      [0.3027, -0.1744],
      [0.2549, -0.2147],
      [0.2070, -0.2550]
      ],
      span: 0.155, speed: 39.6, beat: 0.20, starts: [0.389, 0.889], sizes: [1.00, 0.86]
    },
    { // enters at the top, curves down behind the portrait, exits bottom right
      knots: [
      [0.8008, -0.3007],
      [0.7764, -0.2224],
      [0.7520, -0.1442],
      [0.7276, -0.0660],
      [0.7032, 0.0122],
      [0.6788, 0.0903],
      [0.6689, 0.1627],
      [0.6482, 0.2413],
      [0.6415, 0.3299],
      [0.6411, 0.4193],
      [0.6481, 0.5078],
      [0.6625, 0.5934],
      [0.6832, 0.6749],
      [0.7087, 0.7520],
      [0.7375, 0.8252],
      [0.7687, 0.8954],
      [0.8012, 0.9637],
      [0.8337, 1.0320],
      [0.8662, 1.1002],
      [0.8987, 1.1685],
      [0.9312, 1.2368]
      ],
      span: 0.172, speed: 39.0, beat: 0.17, starts: [0.712, 0.212], sizes: [1.00, 0.89]
    }
  ];

  /* The background must look like one continuous scene while you move between
     pages, so nothing here is accumulated frame to frame. Every position is a
     pure function of how long this browsing session has been running and of a
     seed; both live in sessionStorage, so the next page resumes the same scene
     at the same instant instead of restarting it. */
  var store = null;
  try { store = window.sessionStorage; } catch (e) { store = null; }

  function remember(key, make) {
    var v = store ? store.getItem(key) : null;
    if (v === null) {
      v = String(make());
      if (store) { try { store.setItem(key, v); } catch (e2) {} }
    }
    return Number(v);
  }

  var EPOCH = remember("reef.epoch", function () { return Date.now(); });
  var SEED = remember("reef.seed", function () {
    return Math.floor(Math.random() * 4294967296);
  });

  function rng(seed) {                        // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W = 0, H = 0, dpr = 1, rays = [], school = [], clock = 0, running = false;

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

    /* The two cephalic fins. Every sub-path here must wind the SAME way as the
       disc above (signed area positive), or the nonzero fill rule cancels the
       overlap to winding 0 and the fin punches a hole in the head instead of
       merging with it. The disc runs leading edge -y..+y then trailing edge
       back, which is positive; FIN as listed is negative, so the +y fin is
       emitted in reverse. Mirroring y flips the sign again, so the -y fin
       takes the listed order. */
    var k = 1 - 0.0104 * a;
    for (i = FIN.length - 1; i >= 0; i--) {     // +y fin, reversed
      if (i === FIN.length - 1) ctx.moveTo(FIN[i][0], FIN[i][1] * k);
      else ctx.lineTo(FIN[i][0], FIN[i][1] * k);
    }
    ctx.closePath();
    for (i = 0; i < FIN.length; i++) {          // -y fin, listed order
      if (i === 0) ctx.moveTo(FIN[i][0], -FIN[i][1] * k);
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

  /* Body in units of its own length, +x towards the snout. `bend` is the
     amplitude of the swimming stroke and `phase` where in the stroke it is;
     the wave travels from head to tail and the envelope keeps the snout steady
     while the tail sweeps left and right, which is the motion a dorsal view
     shows. The outline is traced down the right flank and back up the mirrored
     left one as a single closed sub-path, so no winding rule is involved. */
  function fishPath(c, bend, phase) {
    var i, x, y, k, m;
    c.beginPath();
    for (i = 0; i < 2 * SIDE.length - 2; i++) {
      // forward down one flank, then back along the mirror of the other
      k = i < SIDE.length ? i : 2 * SIDE.length - 2 - i;
      m = i < SIDE.length ? 1 : -1;
      x = SIDE[k][0];
      y = m * SIDE[k][1] +
          bend * (0.15 + 0.85 * Math.pow((0.46 - x) / 1.0, 1.7)) *
          Math.sin(2 * Math.PI * 0.55 * (0.46 - x) + phase);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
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
    fcanvas.width = canvas.width;
    fcanvas.height = canvas.height;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var out = [], n = 0;
    PATHS.forEach(function (P) {
      var knots = P.knots.map(function (k) { return [k[0] * W, k[1] * H]; });
      var poly = buildPolyline(knots);             // one polyline, shared by its rays
      P.starts.forEach(function (st, j) {
        out.push({
          poly: poly,
          path: PATHS.indexOf(P),
          start: st,                          // where on the loop this ray began
          phase0: n * 1.7,
          s: 0,                               // filled each frame from the clock
          span: Math.max(110, Math.min(280, P.span * W)) * P.sizes[j] * SIZE,
          speed: P.speed,
          beat: P.beat
        });
        n++;
      });
    });
    rays = out;

    /* Drawn from the seeded generator, so every page builds the same school.
       Each fish keeps a fixed lane beside the path - the only sideways motion
       is its own tail stroke - and a slow surge along the path so the school
       loosens and tightens instead of marching in lockstep. */
    var rand = rng(SEED), L = Math.max(26, FISH.len * W), k = 0;
    school = [];
    rays.forEach(function (r) {
      if (r.path !== FISH.path) return;
      if (!FISH.size[k]) {
        FISH.size[k] = FISH.min + Math.floor(rand() * (FISH.max - FISH.min + 1));
      }
      for (var i = 0; i < FISH.size[k]; i++) {
        school.push({
          ray:   r,
          len:   L * (0.78 + rand() * 0.50),
          lag:   r.span * 0.75 + L * (FISH.gap * i + rand() * 1.6),
          side:  FISH.side * W + (rand() - 0.5) * 0.055 * W,
          surge: L * (0.25 + rand() * 0.5),
          drift: 0.30 + rand() * 0.18,         // how quickly that surge cycles
          phase: rand() * Math.PI * 2,
          beat:  2.4 + rand() * 1.0,           // tail strokes per second
          p1:    rand() * Math.PI * 2
        });
      }
      k++;
    });

    render();
  }

  /* ---------- loop ---------- */

  function render() {
    clock = (Date.now() - EPOCH) / 1000;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < rays.length; i++) {
      var r = rays[i];
      r.s = (r.start * r.poly.total + r.speed * clock) % r.poly.total;
      var p = at(r.poly, r.s);
      var sn = Math.sin(r.phase0 + r.beat * Math.PI * 2 * clock);
      var f = (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), 0.75);  // dwell at full stroke
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.heading);
      ctx.scale(r.span / 2, r.span / 2);
      ctx.fillStyle = SILHOUETTE;
      mantaPath(f);
      ctx.restore();
    }

    /* Fish ride the same polyline as their ray, a fixed distance behind it and
       a fixed distance to its left, so each one holds its lane and swims
       straight along the trajectory. */
    fctx.clearRect(0, 0, W, H);
    fctx.fillStyle = FISHCOL;
    for (i = 0; i < school.length; i++) {
      var q = school[i];
      var fp = at(q.ray.poly,
                  q.ray.s - q.lag + q.surge * Math.sin(clock * q.drift + q.p1));
      fctx.save();
      fctx.translate(fp.x - Math.sin(fp.heading) * q.side,
                     fp.y + Math.cos(fp.heading) * q.side);
      fctx.rotate(fp.heading);
      fctx.scale(q.len, q.len);
      fishPath(fctx, 0.085, clock * q.beat * 2 * Math.PI + q.phase);
      fctx.restore();
    }
  }

  function frame() {
    if (!running) return;
    render();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce) return;
    running = true;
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
