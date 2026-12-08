/* The primary-experiences panel: a carousel of one slide at a time, and the
   top bar's change of colour while that blue panel sits behind it.

   Both are re-bound through reefWork(), because nav.js swaps <main> in place
   when you move between pages and the panel arrives as fresh elements. */
(function () {
  "use strict";

  var header = document.querySelector("header");
  var onBlue = false, scrolled = false, ticking = false, panel = null;

  function measure() {
    if (!header) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var want = y > 4;
    if (want !== scrolled) {
      scrolled = want;
      header.classList.toggle("is-scrolled", scrolled);
    }
    // the bar inverts only while the blue panel is the thing behind it
    var over = false;
    if (panel) {
      var r = panel.getBoundingClientRect();
      over = r.top <= header.offsetHeight && r.bottom >= 0;
    }
    if (over !== onBlue) {
      onBlue = over;
      header.classList.toggle("on-blue", onBlue);
    }
    ticking = false;
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(measure);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  function init() {
    panel = document.querySelector(".work");
    measure();
    if (!panel) return;

    var slides = panel.querySelectorAll(".slide");
    var prev = panel.querySelector(".work__arrow--prev");
    var next = panel.querySelector(".work__arrow--next");
    if (slides.length < 2 || !prev || !next) return;

    var at = 0;
    for (var i = 0; i < slides.length; i++) {
      if (slides[i].classList.contains("is-on")) at = i;
    }

    function go(step) {
      slides[at].classList.remove("is-on");
      at = (at + step + slides.length) % slides.length;   // wraps both ways
      slides[at].classList.add("is-on");
    }

    prev.addEventListener("click", function () { go(-1); });
    next.addEventListener("click", function () { go(1); });

    panel.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowLeft") { go(-1); }
      else if (ev.key === "ArrowRight") { go(1); }
      else return;
      ev.preventDefault();
    });
  }

  window.reefWork = init;
  init();
})();
