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

  /* ---- the blue page marker ----
     Separate pages mean a CSS transition cannot span the navigation, so the
     marker is positioned by script instead of drawn on the current link: it is
     put where the PREVIOUS page's item sits, then moved to this page's item on
     the next frame, which reads as one dot sliding along the bar. The CSS
     ::after dot stays as the no-script fallback and is hidden once this runs. */
  var mark = header.querySelector('[aria-current="page"]');
  if (mark) {
    header.classList.add("has-js-dot");
    var dot = document.createElement("span");
    dot.className = "nav-dot";
    dot.setAttribute("aria-hidden", "true");
    header.appendChild(dot);

    /* Which page an item points at, or null if it points nowhere. The null
       matters: a placeholder href="#" must not reduce to the empty string and
       then fall through to the home-page default, or it would answer to the
       name of whatever page you came from. */
    var page = function (el) {
      var href = el && el.getAttribute("href");
      if (!href || href.charAt(0) === "#") return null;
      href = href.split("#")[0].split("?")[0].split("/").pop();
      return href || "index.html";
    };
    var here = location.pathname.split("/").pop() || "index.html";
    var was = null;
    try { was = window.sessionStorage.getItem("reef.nav"); } catch (e) {}

    var from = null;
    if (was && was !== here) {
      for (var j = 0; j < items.length; j++) {     // first match wins
        if (page(items[j]) === was) { from = items[j]; break; }
      }
    }

    var putDot = function (el, slide) {
      var hb = header.getBoundingClientRect(), rb = el.getBoundingClientRect();
      if (!slide) dot.style.transition = "none";
      dot.style.left = (rb.left - hb.left + rb.width / 2) + "px";
      if (!slide) { void dot.offsetWidth; dot.style.transition = ""; }
    };

    putDot(from || mark, false);
    dot.style.opacity = "1";
    if (from) {
      requestAnimationFrame(function () { putDot(mark, true); });
    }
    try { window.sessionStorage.setItem("reef.nav", here); } catch (e) {}
    window.addEventListener("resize", function () { putDot(mark, false); });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (current) place(current, false);
    });
  }
})();
