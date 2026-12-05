/* --------------------------------------------------------------------------
   Drifting manta rays -- background ambience for the home page.

   The silhouette is a parametric outline, not stored artwork. For each point
   t across the wingspan (-1 .. 1) the leading edge is swept back and the
   trailing edge follows it at a tapering chord, which gives the delta body
   and raked wingtips. The wingbeat foreshortens the span and lets the tips
   lag behind the disc. Approach follows the per-animal samplers in
   Ascii-Animals-extension by Pawan-webdeveloper (MIT).

   No dependencies. Honours prefers-reduced-motion; pauses when tab hidden.
   -------------------------------------------------------------------------- */
(function () {
  "use strict";

  var canvas = document.getElementById("mantas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");

  var INK = "120,140,175";   // silhouette tint, laid over the page background
  var NEAR_ALPHA = 0.17;     // foreground rays
  var FAR_ALPHA = 0.07;      // background rays
  var reduce = window.matchMedia &&
               window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var W = 0, H = 0, dpr = 1, rays = [], last = 0, running = false;

  function rand(a, b) { return a + Math.random() * (b - a); }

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

  /* ---------- population ---------- */

  function makeRay() {
    var z = Math.pow(Math.random(), 0.8);       // 0 far, 1 near
    return {
      z: z,
      span: rand(150, 230) * (0.55 + 0.75 * z),
      x: rand(-0.1, 1.1) * W,
      y: rand(0.02, 0.98) * H,
      heading: rand(0, Math.PI * 2),
      target: 0,
      speed: rand(7, 15) * (0.5 + 0.7 * z),     // px per second
      phase: rand(0, Math.PI * 2),
      beat: rand(0.16, 0.26),                   // wingbeats per second
      wobble: rand(0.5, 1.4),
      retarget: 0
    };
  }

  function populate() {
    var n = Math.round(Math.min(7, Math.max(3, (W * H) / 260000))), i;
    rays = [];
    for (i = 0; i < n; i++) rays.push(makeRay());
    rays.sort(function (p, q) { return p.z - q.z; });   // far ones drawn first
    for (i = 0; i < rays.length; i++) rays[i].target = rays[i].heading;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    populate();
    if (reduce) render();
  }

  /* ---------- loop ---------- */

  function step(r, dt, t) {
    if (t > r.retarget) {                       // choose a new drift direction
      r.target = r.heading + rand(-0.7, 0.7);
      r.retarget = t + rand(6, 14);
    }
    var d = r.target - r.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    r.heading += d * Math.min(1, dt * 0.25);
    r.heading += 0.045 * Math.sin(t * 0.21 * r.wobble + r.z * 9) * dt;

    r.x += Math.cos(r.heading) * r.speed * dt;
    r.y += Math.sin(r.heading) * r.speed * dt * 0.55;   // flatter than it is wide
    r.phase += r.beat * Math.PI * 2 * dt;

    var m = r.span;                             // wrap around the viewport
    if (r.x < -m) r.x = W + m; else if (r.x > W + m) r.x = -m;
    if (r.y < -m) r.y = H + m; else if (r.y > H + m) r.y = -m;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < rays.length; i++) {
      var r = rays[i];
      var alpha = FAR_ALPHA + (NEAR_ALPHA - FAR_ALPHA) * r.z;
      var s = Math.sin(r.phase);
      var f = (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 0.75);  // dwell at full stroke
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.heading);
      ctx.scale(r.span / 2, r.span / 2);
      ctx.fillStyle = "rgba(" + INK + "," + alpha + ")";
      mantaPath(f);
      ctx.restore();
    }
  }

  function frame(now) {
    if (!running) return;
    var t = now / 1000;
    var dt = Math.min(0.05, last ? t - last : 0.016);
    last = t;
    for (var i = 0; i < rays.length; i++) step(rays[i], dt, t);
    render();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce) return;
    running = true;
    last = 0;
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
