/*!
 * Spectra UI micro-interaction kit — ui.js (vanilla, no dependencies)
 * Auto-inits on DOMContentLoaded. Opt out with <html data-ui-manual> and call SpectraUI.init().
 * Public API: SpectraUI.init(root?), SpectraUI.toast(message, opts?), SpectraUI.reducedMotion
 *
 * Attributes
 *   data-ui-cursor="View" | "download" | "hide"   cursor context on any element (desktop fine pointer only)
 *   data-ui-theme="dark"                            section with dark background (cursor + focus invert)
 *   data-ui-magnetic="0.35"                         magnetic pull strength (0..1); child .ui-btn__label moves more
 *   data-ui-distort="next-image.webp"               card image: displacement-wave transition to a second image
 *   data-ui-reveal="next-image.webp"                card image: second image revealed through a pointer spotlight
 *   data-ui-tilt="8"                                3D tilt, max degrees; add data-ui-tilt-glare for highlight
 *   data-ui-header                                  sticky header, hides on scroll down, returns on scroll up
 *   data-ui-menu-toggle / data-ui-menu (id)         full-screen menu (toggle has aria-controls="<menu id>")
 *   data-ui-filter / data-ui-filter-btn / data-ui-filter-item / data-ui-filter-status
 *   data-ui-download                                on <a href="file.pdf" download>; same-origin = real streamed progress,
 *                                                   cross-origin = opens natively in a new tab + short confirm animation;
 *                                                   data-ui-download="fetch" forces streaming for CORS-enabled hosts
 *   data-ui-form="https://endpoint"                 on <form>; live validation; POST to endpoint (empty = demo)
 *   data-ui-totop                                   back-to-top button with scroll progress ring
 *   data-ui-toast="Message"                         any button: shows a toast on click (+ data-ui-copy="text" copies first)
 *   data-ui-toast-done="OWA catalog {state}"         on a download link: toast when finished
 */
(function () {
  "use strict";

  var doc = document, root = doc.documentElement, win = window;
  var mqReduce = win.matchMedia("(prefers-reduced-motion: reduce)");
  var mqFine = win.matchMedia("(hover: hover) and (pointer: fine)");
  var done = new WeakSet();
  var SVGNS = "http://www.w3.org/2000/svg";
  var uid = 0;

  function rm() { return mqReduce.matches; }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function once(el, key) { var k = key + "|"; if (!el.__ui) el.__ui = {}; if (el.__ui[k]) return false; el.__ui[k] = 1; return true; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function raf(fn) { return win.requestAnimationFrame(fn); }

  var ICON = {
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v15M5 12l7 7 7-7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  /* ------------------------------------------------------------------ 1. cursor */
  var cursor = null;
  function initCursor() {
    if (cursor || !mqFine.matches || root.hasAttribute("data-ui-no-cursor")) return;
    var el = doc.createElement("div");
    el.className = "ui-cursor is-hidden";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<div class="ui-cursor__ring"><span class="ui-cursor__label"></span><span class="ui-cursor__icon">' + ICON.arrowDown + '</span></div><div class="ui-cursor__dot"></div>';
    doc.body.appendChild(el);
    root.classList.add("ui-has-cursor");
    var ring = el.querySelector(".ui-cursor__ring"), dot = el.querySelector(".ui-cursor__dot"), label = el.querySelector(".ui-cursor__label");
    var x = -100, y = -100, rx = -100, ry = -100, running = false, lastState = "init";
    function loop() {
      var k = rm() ? 1 : 0.2;
      rx = lerp(rx, x, k); ry = lerp(ry, y, k);
      ring.style.transform = "translate3d(" + rx + "px," + ry + "px,0)";
      dot.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      if (Math.abs(rx - x) > 0.1 || Math.abs(ry - y) > 0.1) raf(loop); else running = false;
    }
    function setState(t) {
      var ctx = t && t.closest ? t.closest("[data-ui-cursor],a,button,input,textarea,select,label,[role=button],iframe") : null;
      var state = "", text = "";
      if (ctx) {
        var v = ctx.getAttribute("data-ui-cursor");
        if (v === "hide" || ctx.tagName === "IFRAME") state = "is-hidden";
        else if (v === "download") state = "is-download";
        else if (v) { state = "is-label"; text = v; }
        else if (/^(INPUT|TEXTAREA)$/.test(ctx.tagName) && !/^(checkbox|radio|submit|button)$/.test(ctx.type)) state = "is-text";
        else state = "is-link";
      }
      var dark = t && t.closest && t.closest('[data-ui-theme="dark"]') ? " is-inverse" : "";
      var key = state + dark + text;
      if (key === lastState) return;
      lastState = key;
      el.className = "ui-cursor " + state + dark + (el.classList.contains("is-down") ? " is-down" : "");
      if (text) label.textContent = text;
    }
    doc.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      setState(e.target);
      if (!running) { running = true; raf(loop); }
    }, { passive: true });
    doc.addEventListener("pointerdown", function () { el.classList.add("is-down"); });
    doc.addEventListener("pointerup", function () { el.classList.remove("is-down"); });
    root.addEventListener("mouseleave", function () { el.classList.add("is-hidden"); lastState = "x"; });
    // touch-capable laptops: hide when touch is used, restore on mouse
    doc.addEventListener("pointerdown", function (e) { if (e.pointerType === "touch") el.classList.add("is-hidden"); }, { passive: true });
    cursor = el;
  }

  /* ------------------------------------------------------------------ 2. magnetic */
  function initMagnetic(ctx) {
    $$("[data-ui-magnetic]", ctx).forEach(function (el) {
      if (!once(el, "mag")) return;
      var s = parseFloat(el.getAttribute("data-ui-magnetic")) || 0.35;
      var inner = el.querySelector(".ui-btn__label");
      var tx = 0, ty = 0, cx = 0, cy = 0, active = false, ticking = false;
      function frame() {
        cx = lerp(cx, tx, 0.18); cy = lerp(cy, ty, 0.18);
        el.style.transform = "translate3d(" + cx.toFixed(2) + "px," + cy.toFixed(2) + "px,0)";
        if (inner) inner.style.transform = "translate3d(" + (cx * 0.45).toFixed(2) + "px," + (cy * 0.45).toFixed(2) + "px,0)";
        if (active || Math.abs(cx - tx) > 0.05 || Math.abs(cy - ty) > 0.05) raf(frame); else ticking = false;
      }
      function go() { if (!ticking) { ticking = true; raf(frame); } }
      el.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse" || rm()) return;
        var r = el.getBoundingClientRect();
        tx = (e.clientX - (r.left + r.width / 2)) * s;
        ty = (e.clientY - (r.top + r.height / 2)) * s;
        active = true; go();
      });
      el.addEventListener("pointerleave", function () { tx = 0; ty = 0; active = false; go(); });
    });
  }

  /* ------------------------------------------------------------------ 3a. distortion */
  function initDistort(ctx) {
    $$("[data-ui-distort]", ctx).forEach(function (media) {
      if (!once(media, "dist")) return;
      var img = media.querySelector("img");
      var next = media.getAttribute("data-ui-distort");
      if (!img || !next) return;
      var id = "ui-dist-" + (++uid);
      var svg = doc.createElementNS(SVGNS, "svg");
      svg.setAttribute("class", "ui-distort__svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
      svg.innerHTML =
        '<defs><filter id="' + id + '" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">' +
        '<feTurbulence type="fractalNoise" baseFrequency="0.004 0.035" numOctaves="2" seed="' + (uid % 9 + 1) + '" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter></defs>' +
        '<g filter="url(#' + id + ')"><image class="ui-distort__from" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>' +
        '<image class="ui-distort__to" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/></g>';
      var from = svg.querySelector(".ui-distort__from"), to = svg.querySelector(".ui-distort__to");
      var disp = svg.querySelector("feDisplacementMap"), turb = svg.querySelector("feTurbulence");
      from.setAttribute("href", img.currentSrc || img.src);
      to.setAttribute("href", next);
      // keep the real <img> for SEO/alt + no-JS; hide it visually once the SVG is ready
      img.style.opacity = "0";
      img.setAttribute("data-ui-distorted", "");
      media.appendChild(svg);
      var pre = new Image(); pre.src = next;
      var card = media.closest(".ui-card") || media, anim = null;
      function wave(on) {
        card.classList.toggle("is-distort-on", on);
        if (rm()) return;
        if (anim) win.cancelAnimationFrame(anim);
        var t0 = performance.now(), dur = 900, peak = 70;
        (function step(now) {
          var p = clamp((now - t0) / dur, 0, 1);
          var amt = Math.sin(p * Math.PI) * peak * (1 - p * 0.25);
          disp.setAttribute("scale", amt.toFixed(1));
          turb.setAttribute("baseFrequency", (0.004 + p * 0.003).toFixed(4) + " " + (0.035 - p * 0.01).toFixed(4));
          if (p < 1) anim = raf(step); else disp.setAttribute("scale", "0");
        })(t0);
      }
      card.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") wave(true); });
      card.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") wave(false); });
      card.addEventListener("focusin", function () { wave(true); });
      card.addEventListener("focusout", function () { wave(false); });
    });
  }

  /* ------------------------------------------------------------------ 3b. spotlight reveal */
  function initReveal(ctx) {
    $$("[data-ui-reveal]", ctx).forEach(function (media) {
      if (!once(media, "rev")) return;
      var layer = doc.createElement("img");
      layer.className = "ui-reveal__layer";
      layer.src = media.getAttribute("data-ui-reveal");
      layer.alt = ""; layer.setAttribute("aria-hidden", "true"); layer.decoding = "async"; layer.loading = "lazy";
      media.appendChild(layer);
      var card = media.closest(".ui-card") || media;
      function pos(e) {
        var r = media.getBoundingClientRect();
        media.style.setProperty("--ui-x", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        media.style.setProperty("--ui-y", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
      }
      card.addEventListener("pointerenter", function (e) { if (e.pointerType !== "mouse") return; pos(e); card.classList.add("is-reveal-on"); });
      card.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") pos(e); });
      card.addEventListener("pointerleave", function () { card.classList.remove("is-reveal-on", "is-reveal-full"); });
      card.addEventListener("pointerdown", function (e) { if (e.pointerType === "mouse") card.classList.add("is-reveal-full"); });
      // keyboard + touch: reveal the whole second image
      card.addEventListener("focusin", function () { media.style.setProperty("--ui-x", "50%"); media.style.setProperty("--ui-y", "50%"); card.classList.add("is-reveal-on", "is-reveal-full"); });
      card.addEventListener("focusout", function () { card.classList.remove("is-reveal-on", "is-reveal-full"); });
    });
  }

  /* ------------------------------------------------------------------ 4. tilt */
  function initTilt(ctx) {
    $$("[data-ui-tilt]", ctx).forEach(function (el) {
      if (!once(el, "tilt")) return;
      var max = parseFloat(el.getAttribute("data-ui-tilt")) || 8;
      if (el.hasAttribute("data-ui-tilt-glare") && !el.querySelector(".ui-tilt__glare")) {
        var g = doc.createElement("span"); g.className = "ui-tilt__glare"; g.setAttribute("aria-hidden", "true");
        if (getComputedStyle(el).position === "static") el.style.position = "relative";
        el.appendChild(g);
      }
      var pending = null;
      el.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse" || rm()) return;
        pending = e;
        if (el.__tiltRaf) return;
        el.__tiltRaf = raf(function () {
          el.__tiltRaf = 0;
          var r = el.getBoundingClientRect();
          var px = (pending.clientX - r.left) / r.width, py = (pending.clientY - r.top) / r.height;
          el.classList.add("is-tilting");
          el.style.setProperty("--ui-ry", ((px - 0.5) * 2 * max).toFixed(2) + "deg");
          el.style.setProperty("--ui-rx", ((0.5 - py) * 2 * max).toFixed(2) + "deg");
          el.style.setProperty("--ui-gx", (px * 100).toFixed(1) + "%");
          el.style.setProperty("--ui-gy", (py * 100).toFixed(1) + "%");
        });
      });
      el.addEventListener("pointerleave", function () {
        el.classList.remove("is-tilting");
        el.style.setProperty("--ui-rx", "0deg"); el.style.setProperty("--ui-ry", "0deg");
      });
    });
  }

  /* ------------------------------------------------------------------ 5. header */
  function initHeader(ctx) {
    $$("[data-ui-header]", ctx).forEach(function (h) {
      if (!once(h, "hdr")) return;
      var lastY = win.scrollY, ticking = false, delta = parseInt(h.getAttribute("data-ui-header"), 10) || 8;
      function update() {
        ticking = false;
        var y = Math.max(0, win.scrollY), diff = y - lastY;
        h.classList.toggle("is-scrolled", y > 4);
        var lock = root.classList.contains("ui-menu-open") || h.contains(doc.activeElement) && doc.activeElement !== doc.body;
        if (lock || y < h.offsetHeight * 1.5) h.classList.remove("is-hidden");
        else if (diff > delta) h.classList.add("is-hidden");
        else if (diff < -delta) h.classList.remove("is-hidden");
        if (Math.abs(diff) > delta) lastY = y;
      }
      win.addEventListener("scroll", function () { if (!ticking) { ticking = true; raf(update); } }, { passive: true });
      h.addEventListener("focusin", function () { h.classList.remove("is-hidden"); });
      update();
    });
  }

  /* ------------------------------------------------------------------ 5b. full-screen menu */
  function initMenu(ctx) {
    $$("[data-ui-menu-toggle]", ctx).forEach(function (btn) {
      if (!once(btn, "menu")) return;
      var menu = doc.getElementById(btn.getAttribute("aria-controls"));
      if (!menu) return;
      $$(".ui-menu__list a", menu).forEach(function (a, i) { a.style.setProperty("--ui-i", i); });
      var openLabel = btn.getAttribute("aria-label") || "Open menu";
      var closeLabel = btn.getAttribute("data-ui-close-label") || "Close menu";
      var siblings = [];
      function focusables() { return [btn].concat($$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', menu)); }
      function setOpen(open, returnFocus) {
        btn.setAttribute("aria-expanded", String(open));
        btn.setAttribute("aria-label", open ? closeLabel : openLabel);
        menu.classList.toggle("is-open", open);
        root.classList.toggle("ui-menu-open", open);
        if (open) {
          menu.removeAttribute("aria-hidden");
          // make everything outside header + menu inert for AT and keyboard
          siblings = $$("body > *").filter(function (n) { return !n.contains(menu) && !n.contains(btn) && n !== menu && !n.classList.contains("ui-cursor") && !n.classList.contains("ui-toasts"); });
          siblings.forEach(function (n) { n.inert = true; });
          setTimeout(function () { var f = menu.querySelector("a[href]"); if (f) f.focus({ preventScroll: true }); }, rm() ? 0 : 280);
        } else {
          menu.setAttribute("aria-hidden", "true");
          siblings.forEach(function (n) { n.inert = false; });
          siblings = [];
          if (returnFocus !== false) btn.focus({ preventScroll: true });
        }
      }
      menu.setAttribute("aria-hidden", "true");
      btn.addEventListener("click", function () { setOpen(btn.getAttribute("aria-expanded") !== "true"); });
      menu.addEventListener("click", function (e) { if (e.target.closest("a[href]")) setOpen(false, false); });
      doc.addEventListener("keydown", function (e) {
        if (btn.getAttribute("aria-expanded") !== "true") return;
        if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
        if (e.key === "Tab") {
          var f = focusables(), first = f[0], last = f[f.length - 1];
          if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });
      win.matchMedia("(min-width: 901px)").addEventListener("change", function (m) { if (m.matches && btn.getAttribute("aria-expanded") === "true") setOpen(false, false); });
    });
  }

  /* ------------------------------------------------------------------ 6. filter (FLIP) */
  function initFilter(ctx) {
    $$("[data-ui-filter]", ctx).forEach(function (wrap) {
      if (!once(wrap, "flt")) return;
      var btns = $$("[data-ui-filter-btn]", wrap);
      var items = $$("[data-ui-filter-item]", wrap);
      var status = wrap.querySelector("[data-ui-filter-status]");
      var bar = btns[0] && btns[0].parentElement;
      var plate = null;
      if (bar) { plate = doc.createElement("span"); plate.className = "ui-filter__plate"; plate.setAttribute("aria-hidden", "true"); bar.insertBefore(plate, bar.firstChild); }
      // counts
      btns.forEach(function (b) {
        var key = b.getAttribute("data-ui-filter-btn");
        var n = key === "all" ? items.length : items.filter(function (it) { return (" " + it.getAttribute("data-ui-filter-item") + " ").indexOf(" " + key + " ") > -1; }).length;
        if (!b.querySelector(".ui-filter__count")) { var c = doc.createElement("span"); c.className = "ui-filter__count"; c.textContent = n; c.setAttribute("aria-hidden", "true"); b.appendChild(c); }
        b.setAttribute("data-ui-count", n);
      });
      function movePlate(b, instant) {
        if (!plate || !b) return;
        if (instant) plate.style.transition = "none";
        plate.style.width = b.offsetWidth + "px"; plate.style.height = b.offsetHeight + "px";
        plate.style.transform = "translate(" + b.offsetLeft + "px," + b.offsetTop + "px)";
        if (instant) { plate.offsetWidth; plate.style.transition = ""; }
      }
      function apply(key, b) {
        btns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        movePlate(b);
        var first = new Map();
        items.forEach(function (it) { if (!it.hidden) first.set(it, it.getBoundingClientRect()); });
        var show = items.filter(function (it) { return key === "all" || (" " + it.getAttribute("data-ui-filter-item") + " ").indexOf(" " + key + " ") > -1; });
        var leaving = items.filter(function (it) { return !it.hidden && show.indexOf(it) < 0; });
        var finish = function () {
          items.forEach(function (it) { it.hidden = show.indexOf(it) < 0; });
          if (rm() || !items[0].animate) return;
          show.forEach(function (it, i) {
            var last = it.getBoundingClientRect(), f = first.get(it);
            if (f) {
              var dx = f.left - last.left, dy = f.top - last.top;
              if (dx || dy) it.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(0.16,1,0.3,1)" });
            } else {
              it.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 60 * i, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "backwards" });
            }
          });
        };
        if (leaving.length && !rm() && leaving[0].animate) {
          var anims = leaving.map(function (it) { return it.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.96)" }], { duration: 220, easing: "ease-in", fill: "forwards" }); });
          Promise.all(anims.map(function (a) { return a.finished; })).then(function () { finish(); anims.forEach(function (a) { a.cancel(); }); });
        } else finish();
        if (status) status.textContent = "Showing " + show.length + " of " + items.length + " products" + (key === "all" ? "" : " in " + b.textContent.replace(/\d+$/, "").trim());
      }
      btns.forEach(function (b) {
        b.setAttribute("type", "button");
        if (!b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () { if (b.getAttribute("aria-pressed") !== "true") apply(b.getAttribute("data-ui-filter-btn"), b); });
      });
      var initial = btns.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0] || btns[0];
      if (initial) { initial.setAttribute("aria-pressed", "true"); raf(function () { movePlate(initial, true); }); }
      win.addEventListener("resize", function () { movePlate(btns.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0], true); });
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { movePlate(btns.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0], true); });
    });
  }

  /* ------------------------------------------------------------------ 7. download */
  function initDownload(ctx) {
    $$("a[data-ui-download]", ctx).forEach(function (a) {
      if (!once(a, "dl")) return;
      if (!a.hasAttribute("data-ui-cursor")) a.setAttribute("data-ui-cursor", "download");
      var name = a.querySelector(".ui-dl__name");
      var state = a.querySelector(".ui-dl__state");
      if (!state) { state = doc.createElement("span"); state.className = "ui-dl__state"; state.setAttribute("aria-hidden", "true"); (a.querySelector(".ui-dl__label") || a).appendChild(state); }
      var live = doc.createElement("span"); live.className = "ui-sr-only"; live.setAttribute("aria-live", "polite"); a.appendChild(live);
      var busy = false;
      function set(p) { a.style.setProperty("--ui-p", p.toFixed(3)); state.textContent = Math.round(p * 100) + "%"; }
      function save(blob) {
        var url = URL.createObjectURL(blob), t = doc.createElement("a");
        t.href = url; t.download = a.getAttribute("download") || a.href.split("/").pop().split("?")[0] || "catalog.pdf";
        doc.body.appendChild(t); t.click(); t.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }
      function finish(label) {
        set(1);
        setTimeout(function () {
          a.classList.remove("is-loading"); a.classList.add("is-done");
          state.textContent = label; live.textContent = (name ? name.textContent + ": " : "") + label;
          var tm = a.getAttribute("data-ui-toast-done");
          if (tm) toast(tm.replace("{state}", label.toLowerCase()), { type: "success" });
          setTimeout(function () { a.classList.remove("is-done"); set(0); a.style.setProperty("--ui-p", "0"); busy = false; a.removeAttribute("aria-busy"); }, 3200);
        }, 250);
      }
      var sameOrigin = false;
      try { sameOrigin = new URL(a.href, location.href).origin === location.origin; } catch (err) { /* keep false */ }
      var canFetch = sameOrigin || a.getAttribute("data-ui-download") === "fetch";
      // Cross-origin PDFs (no CORS): let the browser open the link natively in a new tab
      // (synchronous, so popup blockers never fire) and play a short confirm animation.
      if (!canFetch) { a.target = a.target || "_blank"; a.rel = (a.rel ? a.rel + " " : "") + "noopener"; }
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let users open in new tab
        if (busy) { e.preventDefault(); return; }
        if (!canFetch) {
          busy = true; a.setAttribute("aria-busy", "true");
          a.classList.add("is-loading"); set(0); live.textContent = "Opening";
          var t1 = performance.now(), d1 = rm() ? 0 : 700;
          (function step(now) {
            var p = d1 ? clamp((now - t1) / d1, 0, 1) : 1;
            set(1 - Math.pow(1 - p, 3));
            if (p < 1) raf(step); else finish(a.getAttribute("data-ui-opened") || "Opened");
          })(t1);
          return; // default action opens the PDF
        }
        e.preventDefault();
        busy = true; a.setAttribute("aria-busy", "true");
        a.classList.add("is-loading"); set(0); live.textContent = "Downloading";
        var minMs = rm() ? 0 : 1100, t0 = performance.now(), fake = 0, real = 0, gotReal = false;
        // eased progress that never outruns the real number, so the bar always reads honestly
        var timer = setInterval(function () {
          fake = Math.min(0.9, fake + (0.92 - fake) * 0.08);
          set(gotReal ? Math.max(real * 0.98, Math.min(real, fake)) : fake);
        }, 60);
        function wait() { return new Promise(function (r) { setTimeout(r, Math.max(0, minMs - (performance.now() - t0))); }); }
        fetch(a.href, { credentials: "same-origin" }).then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          var total = +res.headers.get("content-length") || 0;
          if (!res.body || !total) return res.blob();
          var reader = res.body.getReader(), chunks = [], got = 0;
          return (function pump() {
            return reader.read().then(function (r) {
              if (r.done) return new Blob(chunks, { type: res.headers.get("content-type") || "application/pdf" });
              chunks.push(r.value); got += r.value.length; gotReal = true; real = got / total;
              return pump();
            });
          })();
        }).then(function (blob) {
          return wait().then(function () { clearInterval(timer); save(blob); finish(a.getAttribute("data-ui-done") || "Downloaded"); });
        }).catch(function () {
          // fetch failed (offline, 404, CORS on a data-ui-download="fetch" link): fall back to plain navigation
          clearInterval(timer);
          a.classList.remove("is-loading"); set(0); busy = false; a.removeAttribute("aria-busy");
          live.textContent = "";
          location.href = a.href;
        });
      });
    });
  }

  /* ------------------------------------------------------------------ 8. form */
  var MSG = {
    valueMissing: function (l, el) { return (el.tagName === "SELECT" ? "Choose a " : "Enter your ") + l.toLowerCase() + "."; },
    typeMismatch: function (l, el) { return el.type === "email" ? "Enter an email address like name@company.com." : "Check the " + l.toLowerCase() + " format."; },
    patternMismatch: function (l, el) { return el.getAttribute("data-ui-pattern-msg") || "Check the " + l.toLowerCase() + " format."; },
    tooShort: function (l, el) { return l + " needs at least " + el.minLength + " characters."; },
    tooLong: function (l, el) { return l + " can be at most " + el.maxLength + " characters."; }
  };
  function initForm(ctx) {
    $$("form[data-ui-form]", ctx).forEach(function (form) {
      if (!once(form, "form")) return;
      form.noValidate = true;
      var wrap = form.closest(".ui-form-wrap") || form.parentElement;
      var summary = form.querySelector(".ui-form__summary");
      var submit = form.querySelector('[type="submit"]');
      var success = wrap.querySelector(".ui-success");
      var fields = $$("input:not([type=hidden]):not(.ui-hp input),textarea,select", form).filter(function (f) { return !f.closest(".ui-hp"); });

      fields.forEach(function (f) {
        var field = f.closest(".ui-field"); if (!field) return;
        var err = field.querySelector(".ui-field__error");
        if (!err) { err = doc.createElement("p"); err.className = "ui-field__error"; field.appendChild(err); }
        if (!err.id) err.id = (f.id || "f" + (++uid)) + "-error";
        var desc = (f.getAttribute("aria-describedby") || "").split(" ").filter(Boolean);
        if (desc.indexOf(err.id) < 0) desc.push(err.id);
        f.setAttribute("aria-describedby", desc.join(" "));
        if (!field.querySelector(".ui-field__line")) {
          var line = doc.createElement("span"); line.className = "ui-field__line"; line.setAttribute("aria-hidden", "true");
          f.insertAdjacentElement("afterend", line);
        }
        if (!field.querySelector(".ui-field__ok") && f.tagName !== "SELECT") {
          var ok = doc.createElement("span"); ok.className = "ui-field__ok"; ok.setAttribute("aria-hidden", "true"); ok.innerHTML = ICON.check;
          field.appendChild(ok);
        }
        positionLine(f);
        f.addEventListener("blur", function () { if (f.value || f.__touched) { f.__touched = true; check(f); } });
        f.addEventListener("input", function () { if (f.__touched) check(f); else if (f.validity.valid && f.value) markValid(f); });
        f.addEventListener("change", function () { f.__touched = true; check(f); });
      });
      function positionLine(f) {
        var fd = f.closest(".ui-field"); if (!fd) return;
        var line = fd.querySelector(".ui-field__line"), ok = fd.querySelector(".ui-field__ok");
        if (line) line.style.top = (f.offsetTop + f.offsetHeight - 2) + "px";
        if (ok) ok.style.top = (f.offsetTop + (f.tagName === "TEXTAREA" ? 12 : (f.offsetHeight - 18) / 2)) + "px";
      }
      win.addEventListener("resize", function () { fields.forEach(positionLine); });
      function label(f) {
        var l = form.querySelector('label[for="' + f.id + '"]');
        return (f.getAttribute("data-ui-label") || (l ? l.childNodes[0].textContent : f.name || "field")).trim();
      }
      function markValid(f) { var fd = f.closest(".ui-field"); if (fd) { fd.classList.toggle("is-valid", !!f.value); fd.classList.remove("is-invalid"); } }
      function check(f) {
        var fd = f.closest(".ui-field"), err = fd && fd.querySelector(".ui-field__error");
        var v = f.validity, msg = "";
        if (!v.valid) {
          for (var k in MSG) if (v[k]) { msg = MSG[k](label(f), f); break; }
          if (!msg) msg = f.validationMessage;
        }
        f.setAttribute("aria-invalid", String(!!msg));
        if (fd) { fd.classList.toggle("is-invalid", !!msg); fd.classList.toggle("is-valid", !msg && !!f.value); }
        if (err && err.textContent !== msg) err.textContent = msg;
        return !msg;
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var bad = fields.filter(function (f) { f.__touched = true; return !check(f); });
        if (bad.length) {
          if (summary) {
            summary.hidden = false;
            summary.innerHTML = "<p>Fix " + (bad.length === 1 ? "this field" : "these " + bad.length + " fields") + " to send your message:</p><ul>" +
              bad.map(function (f) { return '<li><a href="#' + f.id + '">' + f.closest(".ui-field").querySelector(".ui-field__error").textContent + "</a></li>"; }).join("") + "</ul>";
            summary.focus();
            $$("a", summary).forEach(function (l) { l.addEventListener("click", function (ev) { ev.preventDefault(); var t = doc.getElementById(l.getAttribute("href").slice(1)); if (t) t.focus(); }); });
          } else bad[0].focus();
          if (!rm()) bad.forEach(function (f) { var fd = f.closest(".ui-field"); fd.animate && fd.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }], { duration: 380, easing: "ease-out" }); });
          return;
        }
        if (summary) { summary.hidden = true; summary.innerHTML = ""; }
        var hp = form.querySelector(".ui-hp input");
        var endpoint = (form.getAttribute("data-ui-form") || form.getAttribute("action") || "").trim();
        var data = new FormData(form);
        submit.setAttribute("aria-busy", "true"); submit.disabled = true;
        var labelEl = submit.querySelector(".ui-btn__text"); var orig = labelEl ? labelEl.textContent : "";
        if (labelEl) labelEl.textContent = submit.getAttribute("data-ui-busy-label") || "Sending";
        var req;
        if (hp && hp.value) req = Promise.resolve(); // bot: pretend success, send nothing
        else if (!endpoint || endpoint === "#" || /PLACEHOLDER/i.test(endpoint)) {
          console.warn("[SpectraUI] form has no endpoint (data-ui-form). Demo mode: nothing was sent.");
          req = new Promise(function (r) { setTimeout(r, 900); });
        } else {
          var asJson = form.getAttribute("data-ui-form-format") === "json";
          req = fetch(endpoint, {
            method: (form.getAttribute("method") || "POST").toUpperCase(),
            headers: asJson ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
            body: asJson ? JSON.stringify(Object.fromEntries(data)) : data
          }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); });
        }
        req.then(function () {
          wrap.classList.add("is-sent");
          if (success) {
            success.setAttribute("tabindex", "-1");
            setTimeout(function () {
              success.focus({ preventScroll: true });
              var r = wrap.getBoundingClientRect();
              if (r.top < 90 || r.top > win.innerHeight * 0.6) win.scrollTo({ top: win.scrollY + r.top - 120, behavior: rm() ? "auto" : "smooth" });
            }, 60);
            wrap.style.minHeight = Math.max(success.scrollHeight, 280) + "px";
          }
          form.reset();
          fields.forEach(function (f) { f.__touched = false; var fd = f.closest(".ui-field"); fd && fd.classList.remove("is-valid", "is-invalid"); f.removeAttribute("aria-invalid"); });
          form.dispatchEvent(new CustomEvent("ui:sent", { bubbles: true }));
        }).catch(function (err) {
          toast(form.getAttribute("data-ui-error") || "Your message didn't send. Check your connection and try again, or email us directly.", { type: "error", duration: 8000 });
          form.dispatchEvent(new CustomEvent("ui:error", { bubbles: true, detail: err }));
        }).then(function () {
          submit.removeAttribute("aria-busy"); submit.disabled = false; if (labelEl) labelEl.textContent = orig;
        });
      });
      // "Send another message"
      $$("[data-ui-form-reset]", wrap).forEach(function (b) {
        b.addEventListener("click", function () { wrap.classList.remove("is-sent"); wrap.style.minHeight = ""; var f = fields[0]; if (f) f.focus(); });
      });
    });
  }

  /* ------------------------------------------------------------------ 9. toast */
  var toastRegion = null;
  function toast(message, opts) {
    opts = opts || {};
    if (!toastRegion) {
      toastRegion = doc.createElement("div");
      toastRegion.className = "ui-toasts";
      toastRegion.setAttribute("role", "region");
      toastRegion.setAttribute("aria-label", "Notifications");
      doc.body.appendChild(toastRegion);
    }
    var type = opts.type || "info", duration = opts.duration == null ? 5000 : opts.duration;
    var t = doc.createElement("div");
    t.className = "ui-toast ui-toast--" + type;
    t.setAttribute("role", type === "error" ? "alert" : "status");
    t.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
    t.innerHTML = '<span class="ui-toast__icon">' + (type === "success" ? ICON.check : ICON.info) + '</span><span class="ui-toast__msg"></span>' +
      '<button type="button" class="ui-toast__close" aria-label="Dismiss notification">' + ICON.close + "</button>" +
      (duration ? '<span class="ui-toast__timer" aria-hidden="true"></span>' : "");
    t.querySelector(".ui-toast__msg").textContent = message;
    var timer = t.querySelector(".ui-toast__timer");
    if (timer) timer.style.animationDuration = duration + "ms";
    var left = duration, started = Date.now(), handle = null, gone = false;
    function close() {
      if (gone) return; gone = true; clearTimeout(handle);
      if (rm()) { t.remove(); return; }
      t.classList.add("is-leaving");
      t.addEventListener("animationend", function () { t.remove(); }, { once: true });
      setTimeout(function () { t.remove(); }, 600);
    }
    function arm() { if (duration) { started = Date.now(); handle = setTimeout(close, left); } }
    function pause() { clearTimeout(handle); left -= Date.now() - started; }
    t.addEventListener("mouseenter", pause); t.addEventListener("focusin", pause);
    t.addEventListener("mouseleave", arm); t.addEventListener("focusout", arm);
    t.querySelector(".ui-toast__close").addEventListener("click", close);
    toastRegion.appendChild(t);
    while (toastRegion.children.length > 3) toastRegion.firstElementChild.remove();
    arm();
    return { close: close, el: t };
  }
  function initToastTriggers(ctx) {
    $$("[data-ui-toast]:not([data-ui-download])", ctx).forEach(function (b) {
      if (!once(b, "toast")) return;
      b.addEventListener("click", function () {
        var msg = b.getAttribute("data-ui-toast"), type = b.getAttribute("data-ui-toast-type") || "info";
        var copy = b.getAttribute("data-ui-copy");
        if (copy == null) { toast(msg, { type: type }); return; }
        var ok = function () { toast(msg, { type: "success" }); };
        var fail = function () { toast("Copy didn't work here. Select the text and copy it instead.", { type: "error" }); };
        if (navigator.clipboard && win.isSecureContext) navigator.clipboard.writeText(copy).then(ok, fail);
        else {
          var ta = doc.createElement("textarea"); ta.value = copy; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
          doc.body.appendChild(ta); ta.select();
          try { doc.execCommand("copy") ? ok() : fail(); } catch (e) { fail(); }
          ta.remove(); b.focus();
        }
      });
    });
  }

  /* ------------------------------------------------------------------ 10. back to top */
  function initToTop(ctx) {
    $$("[data-ui-totop]", ctx).forEach(function (b) {
      if (!once(b, "top")) return;
      if (!b.querySelector(".ui-ring")) {
        b.insertAdjacentHTML("afterbegin", '<svg class="ui-ring" viewBox="0 0 56 56" aria-hidden="true"><circle class="ui-ring__track" cx="28" cy="28" r="25" fill="none" stroke-width="2"/><circle class="ui-ring__fill" cx="28" cy="28" r="25" fill="none" stroke-width="2" stroke-linecap="round"/></svg>');
      }
      var ticking = false;
      function update() {
        ticking = false;
        var max = doc.documentElement.scrollHeight - win.innerHeight;
        var p = max > 0 ? clamp(win.scrollY / max, 0, 1) : 0;
        b.style.setProperty("--ui-scroll", p.toFixed(4));
        b.classList.toggle("is-visible", win.scrollY > win.innerHeight * 0.8);
      }
      win.addEventListener("scroll", function () { if (!ticking) { ticking = true; raf(update); } }, { passive: true });
      win.addEventListener("resize", update);
      b.addEventListener("click", function () {
        win.scrollTo({ top: 0, behavior: rm() ? "auto" : "smooth" });
        var target = doc.getElementById(b.getAttribute("data-ui-totop")) || doc.querySelector("[data-ui-top-target]") || doc.body;
        if (target !== doc.body) { if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
      });
      update();
    });
  }

  /* ------------------------------------------------------------------ init */
  function init(ctx) {
    ctx = ctx || doc;
    initCursor();
    initMagnetic(ctx); initDistort(ctx); initReveal(ctx); initTilt(ctx);
    initHeader(ctx); initMenu(ctx); initFilter(ctx); initDownload(ctx);
    initForm(ctx); initToastTriggers(ctx); initToTop(ctx);
    root.classList.add("ui-ready");
  }

  win.SpectraUI = { init: init, toast: toast, get reducedMotion() { return rm(); } };
  if (!root.hasAttribute("data-ui-manual")) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { init(); });
    else init();
  }
})();
