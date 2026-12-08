/* Top-bar behaviour: a sliding hover highlight, the blue page marker, and
   in-site navigation that swaps only the page content.

   The background canvases are siblings of <main>, so replacing <main> alone
   leaves the drifting rays and their fish untouched - the foreground changes
   and the scene underneath simply carries on. Everything here degrades: with
   no scripting the links are ordinary links and the marker is a CSS dot. */
(function () {
  "use strict";

  var header = document.querySelector("header");
  if (!header) return;

  var items = header.querySelectorAll(".brand, nav a");
  if (!items.length) return;

  /* ---------- sliding hover highlight ---------- */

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
    if (!slide) pill.style.transition = "none";
    pill.style.left = (rb.left - hb.left - PAD) + "px";
    pill.style.width = (rb.width + PAD * 2) + "px";
    if (!slide) {
      void pill.offsetWidth;         // flush, so the next move animates
      pill.style.transition = "";
    }
    current = el;
  }

  function show(el) { place(el, visible); pill.style.opacity = "1"; visible = true; }
  function hide() { pill.style.opacity = "0"; visible = false; current = null; }

  Array.prototype.forEach.call(items, function (el) {
    el.addEventListener("mouseenter", function () { show(el); });
    el.addEventListener("focus", function () { show(el); });
    el.addEventListener("blur", hide);
  });
  header.addEventListener("mouseleave", hide);

  /* ---------- the blue page marker ----------
     Positioned by script rather than drawn on the current link, so it can
     travel between items. On a full page load it starts where the previous
     page's item sat; when the router swaps pages the element never leaves the
     document, so the move is simply a CSS transition. */

  var dot = document.createElement("span");
  dot.className = "nav-dot";
  dot.setAttribute("aria-hidden", "true");
  header.appendChild(dot);
  header.classList.add("has-js-dot");

  /* Which page an item points at, or null if it points nowhere. The null
     matters: a placeholder href="#" must not reduce to the empty string and
     then fall through to the home-page default, or it would answer to the
     name of whatever page you came from. */
  function page(el) {
    var href = el && el.getAttribute("href");
    if (!href || href.charAt(0) === "#") return null;
    href = href.split("#")[0].split("?")[0].split("/").pop();
    return href || "index.html";
  }

  function name(url) {
    return url.split("#")[0].split("?")[0].split("/").pop() || "index.html";
  }

  function putDot(el, slide) {
    var hb = header.getBoundingClientRect(), rb = el.getBoundingClientRect();
    if (!slide) dot.style.transition = "none";
    dot.style.left = (rb.left - hb.left + rb.width / 2) + "px";
    if (!slide) { void dot.offsetWidth; dot.style.transition = ""; }
  }

  function syncDot(slide) {
    var mark = header.querySelector('[aria-current="page"]');
    if (!mark) { dot.style.opacity = "0"; return; }
    putDot(mark, slide);
    dot.style.opacity = "1";
  }

  var here = name(location.pathname);
  var was = null;
  try { was = window.sessionStorage.getItem("reef.nav"); } catch (e) {}

  var from = null;
  if (was && was !== here) {
    for (var j = 0; j < items.length; j++) {     // first match wins
      if (page(items[j]) === was) { from = items[j]; break; }
    }
  }
  if (from) {
    putDot(from, false);
    dot.style.opacity = "1";
    requestAnimationFrame(function () { syncDot(true); });
  } else {
    syncDot(false);
  }
  try { window.sessionStorage.setItem("reef.nav", here); } catch (e) {}

  window.addEventListener("resize", function () {
    if (current) place(current, false);
    syncDot(false);
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (current) place(current, false);
      syncDot(false);
    });
  }

  /* ---------- in-site navigation ---------- */

  if (!window.fetch || !window.DOMParser || !window.history || !history.pushState) return;

  var KNOWN = {};
  Array.prototype.forEach.call(items, function (el) {
    var p = page(el);
    if (p) KNOWN[p] = true;
  });

  function swap(url, push) {
    return fetch(url, { credentials: "same-origin" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    }).then(function (text) {
      var doc = new DOMParser().parseFromString(text, "text/html");
      var next = doc.querySelector("main");
      var mine = document.querySelector("main");
      if (!next || !mine) throw new Error("no main element");

      // Each page carries its own inline stylesheet; the shared rules are the
      // same in all of them, so only the content rules actually change.
      var nextCss = doc.querySelector("head style");
      var myCss = document.querySelector("head style");
      if (nextCss && myCss) myCss.textContent = nextCss.textContent;

      mine.parentNode.replaceChild(document.importNode(next, true), mine);
      document.title = doc.title;

      var target = name(url);
      Array.prototype.forEach.call(items, function (el) {
        if (page(el) === target) el.setAttribute("aria-current", "page");
        else el.removeAttribute("aria-current");
      });
      try { window.sessionStorage.setItem("reef.nav", target); } catch (e) {}

      if (push) history.pushState({ reef: 1 }, "", url);
      window.scrollTo(0, 0);
      syncDot(true);
      // the swapped-in content may carry the experiences panel
      if (window.reefWork) window.reefWork();
    });
  }

  header.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 ||
        ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;

    var a = ev.target;
    while (a && a !== header && a.tagName !== "A") a = a.parentNode;
    if (!a || a.tagName !== "A") return;
    if (a.target || a.hasAttribute("download")) return;

    var href = a.getAttribute("href");
    var p = page(a);
    if (!p || !KNOWN[p] || p === name(location.pathname)) return;

    ev.preventDefault();
    swap(href, true)["catch"](function () { window.location.href = href; });
  });

  window.addEventListener("popstate", function () {
    swap(location.pathname + location.search, false)["catch"](function () {
      window.location.reload();
    });
  });
})();
