/* Sliding hover highlight for the top bar.
   A single pill element is moved and resized to whichever nav item (or the
   brand) is hovered or keyboard-focused, so it glides left and right. */
(function () {
  "use strict";

  var header = document.querySelector("header");
  if (!header) return;

  var items = header.querySelectorAll(".brand, nav a");
  if (!items.length) return;

  var PAD = 16;                      // horizontal breathing room around the text

  var pill = document.createElement("span");
  pill.className = "nav-pill";
  pill.setAttribute("aria-hidden", "true");
  header.insertBefore(pill, header.firstChild);

  var visible = false;               // false => jump into place, don't slide in
  var current = null;

  function place(el, slide) {
    var hb = header.getBoundingClientRect();
    var rb = el.getBoundingClientRect();
    if (!slide) {
      pill.style.transition = "none";
    }
    pill.style.left = (rb.left - hb.left - PAD) + "px";
    pill.style.width = (rb.width + PAD * 2) + "px";
    if (!slide) {
      void pill.offsetWidth;         // flush, so the next move animates
      pill.style.transition = "";
    }
    current = el;
  }

  function show(el) {
    place(el, visible);
    pill.style.opacity = "1";
    visible = true;
  }

  function hide() {
    pill.style.opacity = "0";
    visible = false;
    current = null;
  }

  Array.prototype.forEach.call(items, function (el) {
    el.addEventListener("mouseenter", function () { show(el); });
    el.addEventListener("focus", function () { show(el); });
    el.addEventListener("blur", hide);
  });

  header.addEventListener("mouseleave", hide);

  window.addEventListener("resize", function () {
    if (current) place(current, false);
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (current) place(current, false);
    });
  }
})();
