(function () {
  "use strict";
  var d = document, C = window.JBA || {};
  d.documentElement.classList.remove("no-js"); d.documentElement.classList.add("js");
  function each(sel, fn) { Array.prototype.forEach.call(d.querySelectorAll(sel), fn); }

  /* ---------- réglages (assets/config.js) ---------- */
  if (C.email) each("[data-cfg-email]", function (a) { a.textContent = C.email; a.href = "mailto:" + C.email; });
  each("[data-need]", function (el) { if (C[el.getAttribute("data-need")]) el.hidden = false; });
  each("[data-cfg]", function (el) { var v = C[el.getAttribute("data-cfg")]; if (v) el.textContent = v; });
  var anySocial = false;
  each("[data-social]", function (a) { var v = C[a.getAttribute("data-social")]; if (v) { a.href = v; a.hidden = false; a.target = "_blank"; a.rel = "noopener"; anySocial = true; } else { var li = a.closest("li"); if (li) li.hidden = true; else a.hidden = true; } });
  each("[data-social-none]", function (el) { el.hidden = anySocial; });
  if (C.photo) each("[data-cfg-photo]", function (el) { el.style.backgroundImage = "url('" + C.photo + "')"; el.classList.add("has-photo"); el.setAttribute("role", "img"); el.setAttribute("aria-label", "Martin Giraud"); });
  var P = C.paiement || {}, dlg = d.getElementById("checkout");
  function co(k) { return dlg ? dlg.querySelector('[data-co="' + k + '"]') : null; }
  function setT(k, v) { var el = co(k); if (el) el.textContent = v || ""; }
  each("[data-offer]", function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var key = btn.getAttribute("data-offer"), url = P[key];
      if (key === "signature" || !dlg || typeof dlg.showModal !== "function") {
        window.location.href = url || "contact.html?sujet=" + (key === "signature" ? "signature" : "formation"); return;
      }
      var name = btn.getAttribute("data-name") || key, amount = btn.getAttribute("data-amount") || "";
      setT("name", name); setT("amount", amount); setT("amount2", amount); setT("note", btn.getAttribute("data-note"));
      var card = co("card"); card.hidden = !url; if (url) card.href = url;
      var hasBank = !!C.iban; co("bank").hidden = !hasBank; co("none").hidden = !!(url || hasBank);
      if (hasBank) {
        setT("titulaire", C.titulaire || "Martin Giraud - Aviation, Unipessoal Lda");
        setT("iban", C.iban); setT("bic", C.bic); co("bicrow").hidden = !C.bic;
        setT("ref", "JBA-" + key.toUpperCase() + "-" + String(Date.now()).slice(-5));
      }
      var wlf = co("none"); if (wlf) { var of = wlf.querySelector("input[name=offre]"); if (of) of.value = name; }
      var cf = co("confirm"); cf.hidden = !hasBank && !url;
      cf.textContent = hasBank ? "J'ai fait le virement : prévenir Martin" : "Être prévenu à l'ouverture";
      cf.href = "contact.html?sujet=" + (hasBank ? "paiement" : "formation") + "&offre=" + encodeURIComponent(name) + (hasBank ? "&ref=" + encodeURIComponent(co("ref").textContent) : "");
      dlg.showModal();
    });
  });
  each("[data-copy]", function (b) {
    b.addEventListener("click", function () {
      var v = co(b.getAttribute("data-copy")).textContent.replace(/\s+/g, b.getAttribute("data-copy") === "iban" ? "" : " ");
      var done = function () { var t = b.textContent; b.textContent = "Copié"; setTimeout(function () { b.textContent = t; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, function () {}); 
    });
  });
  if (dlg) dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });

  /* ---------- header + mobile bar ---------- */
  var hd = d.querySelector(".hd"), mbar = d.querySelector(".mbar");
  function onScroll() {
    var y = window.scrollY;
    if (hd) hd.classList.toggle("on", y > 40);
    if (mbar) mbar.classList.toggle("on", y > window.innerHeight * 0.6);
  }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  var burger = d.querySelector(".burger");
  if (burger) burger.addEventListener("click", function () {
    var open = d.body.classList.toggle("menu-open");
    burger.setAttribute("aria-expanded", open ? "true" : "false");
  });
  each(".sheet a", function (a) { a.addEventListener("click", function () { d.body.classList.remove("menu-open"); }); });
  d.addEventListener("keydown", function (e) { if (e.key === "Escape") d.body.classList.remove("menu-open"); });

  /* ---------- reveal ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    each(".rv", function (el) { io.observe(el); });
  } else each(".rv", function (el) { el.classList.add("in"); });

  /* ---------- count-up ---------- */
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !reduce) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, to = +el.getAttribute("data-count"), t0 = null; cio.unobserve(el);
        function step(t) { if (!t0) t0 = t; var k = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }
        requestAnimationFrame(step);
      });
    }, { threshold: 0.4 });
    each("[data-count]", function (el) { el.textContent = "0"; cio.observe(el); });
  }

  /* ---------- traversée des nuages : l'avion entre dans les nuages au scroll ---------- */
  var home = d.querySelector(".home");
  if (home && !reduce) {
    var veil = home.querySelector(".veil"), hbg = home.querySelector(".bg"), htx = home.querySelector(".wrap > div:first-child"), low = home.querySelector(".low"), busy = false;
    function cloud() {
      busy = false;
      var k = Math.max(0, Math.min(1, window.scrollY / (window.innerHeight * 0.9)));
      veil.style.opacity = Math.min(1, k * 1.6);
      veil.style.transform = "translate3d(0," + ((1 - k) * 35) + "%,0) scale(" + (1 + k * 0.15) + ")";
      hbg.style.transform = "translate3d(0," + (k * 18) + "%,0)";
      htx.style.transform = "translate3d(0," + (-k * 120) + "px,0)"; htx.style.opacity = 1 - k * 1.3;
      if (low) low.style.opacity = Math.max(0, 1 - k * 3.2);
    }
    window.addEventListener("scroll", function () { if (!busy) { busy = true; requestAnimationFrame(cloud); } }, { passive: true }); cloud();
  }

  /* ---------- plan de vol : l'avion suit l'arc au scroll ---------- */
  var fp = d.querySelector("[data-fp]");
  if (fp) {
    var path = fp.querySelector(".arc .base"), trail = fp.querySelector(".arc .trail"), jet = fp.querySelector(".jet"), box = fp.querySelector(".arcbox");
    var wpts = fp.querySelectorAll(".wpt"), legs = fp.querySelectorAll(".leg"), L = path.getTotalLength(), stops = [0.02, 0.35, 0.66, 0.98];
    function place() {
      var W = box.clientWidth, H = box.clientHeight;
      var sx = W / 1000, sy = H / 200;
      Array.prototype.forEach.call(wpts, function (w, i) { var p = path.getPointAtLength(L * stops[i]); w.style.left = (p.x * sx) + "px"; w.style.top = (p.y * sy) + "px"; });
      return [sx, sy];
    }
    var sc = place();
    window.addEventListener("resize", function () { sc = place(); tick(); });
    var SL = [], N = 240;
    function measure() { SL = [0]; var a = path.getPointAtLength(0); for (var i = 1; i <= N; i++) { var b = path.getPointAtLength(L * i / N); SL.push(SL[i - 1] + Math.hypot((b.x - a.x) * sc[0], (b.y - a.y) * sc[1])); a = b; } trail.style.strokeDasharray = SL[N] + " " + SL[N]; }
    measure(); window.addEventListener("resize", measure);
    function tick() {
      var r = fp.getBoundingClientRect(), vh = window.innerHeight;
      var k = (vh * 0.85 - r.top) / (r.height * 0.75); k = Math.max(0, Math.min(1, k));
      if (reduce) k = 1;
      var t = 0.02 + k * 0.96, p = path.getPointAtLength(L * t), q = path.getPointAtLength(Math.min(L, L * t + 2));
      var ang = Math.atan2((q.y - p.y) * sc[1], (q.x - p.x) * sc[0]) * 180 / Math.PI;
      jet.style.transform = "translate(" + (p.x * sc[0]) + "px," + (p.y * sc[1]) + "px) rotate(" + (ang + 90) + "deg)";
      var tot = SL[N], at = SL[Math.round(t * N)]; trail.style.strokeDashoffset = tot - at;
      for (var i = 0; i < wpts.length; i++) { var on = t >= stops[i] - 0.01; wpts[i].classList.toggle("on", on); if (legs[i]) legs[i].classList.toggle("lit", on); }
    }
    window.addEventListener("scroll", tick, { passive: true }); tick();
  }

  /* ---------- manifeste : les mots s'allument ---------- */
  var mf = d.querySelector("[data-words]");
  if (mf) {
    var ws = mf.querySelectorAll(".w");
    function lit() {
      var r = mf.getBoundingClientRect(), vh = window.innerHeight, k = (vh * 0.8 - r.top) / (r.height + vh * 0.25);
      if (reduce) k = 1;
      var n = Math.round(Math.max(0, Math.min(1, k)) * ws.length);
      for (var i = 0; i < ws.length; i++) ws[i].classList.toggle("lit", i < n);
    }
    window.addEventListener("scroll", lit, { passive: true }); lit();
  }

  /* ---------- films : lecteur plein écran ---------- */
  var pl = d.getElementById("player");
  if (pl) {
    var pv = pl.querySelector("video");
    each("[data-film]", function (f) {
      f.addEventListener("click", function (e) {
        e.preventDefault();
        pl.classList.toggle("v", f.hasAttribute("data-v"));
        pv.src = f.getAttribute("data-film"); pv.poster = f.getAttribute("data-poster") || "";
        if (typeof pl.showModal === "function") pl.showModal(); else { window.location.href = pv.src; return; }
        var p = pv.play(); if (p && p.catch) p.catch(function () {});
      });
    });
    function stop() { pv.pause(); pv.removeAttribute("src"); pv.load(); }
    pl.addEventListener("close", stop);
    pl.addEventListener("click", function (e) { if (e.target === pl) pl.close(); });
    pl.querySelector(".x").addEventListener("click", function () { pl.close(); });
  }

  /* ---------- contact (GitHub Pages) : envoi via FormSubmit vers l'e-mail de config.js ---------- */
  var form = d.querySelector("form.form[name=contact]");
  if (form) {
    form.removeAttribute("data-netlify"); form.removeAttribute("netlify-honeypot");
    var hp = form.querySelector("input[name=bot]"); if (hp) hp.name = "_honey";
    var fn = form.querySelector("input[name=form-name]"); if (fn) fn.remove();
    var dest = C.formulaire ? atob(C.formulaire) : C.email;
    if (dest) {
      form.action = "https://formsubmit.co/" + (C.formulaire ? dest : encodeURIComponent(dest));
      [["_next", new URL("merci.html", location.href).href], ["_subject", "JetBroker Academy · nouveau message"], ["_template", "table"], ["_captcha", "false"]].forEach(function (kv) {
        var i = d.createElement("input"); i.type = "hidden"; i.name = kv[0]; i.value = kv[1]; form.appendChild(i);
      });
    } else {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var m = form.querySelector(".form-note") || d.createElement("p");
        m.className = "form-note"; m.setAttribute("role", "status");
        m.textContent = "L'envoi en ligne ouvre très bientôt. Merci de revenir dans quelques jours.";
        form.appendChild(m);
      });
    }
  }
  /* sujet pré-rempli : contact.html?sujet=signature */
  var sel = d.querySelector("select[name=sujet]"), q = /[?&]sujet=([^&]+)/.exec(location.search);
  var mo = /[?&]offre=([^&]+)/.exec(location.search), mr = /[?&]ref=([^&]+)/.exec(location.search), ta = d.querySelector("textarea[name=message]");
  if (ta && mo) ta.value = "Offre : " + decodeURIComponent(mo[1]) + (mr ? "\nRéférence du virement : " + decodeURIComponent(mr[1]) : "") + "\n";
  if (sel && q) { var want = decodeURIComponent(q[1]).toLowerCase(); Array.prototype.forEach.call(sel.options, function (o) { if (o.value.toLowerCase().indexOf(want) > -1) sel.value = o.value; }); }
})();

/* v6 · simulateur de commission */
(function () {
  var r = document.getElementById("c-prix"); if (!r) return;
  var out = document.getElementById("c-out"), p = document.getElementById("c-p"), st = { rate: 0.03, share: 0.5 };
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function upd() {
    var v = parseFloat(r.value); p.textContent = (v % 1 ? v.toFixed(1).replace(".", ",") : v) + " M$";
    out.textContent = fmt(v * 1e6 * st.rate * st.share) + " $";
  }
  Array.prototype.forEach.call(document.querySelectorAll(".seg"), function (g) {
    var k = g.getAttribute("data-k");
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      Array.prototype.forEach.call(g.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      st[k] = parseFloat(b.getAttribute("data-v")); upd();
    });
  });
  r.addEventListener("input", upd); upd();
})();

/* gh · barre d'action mobile : apparaît après le premier écran */
(function () {
  var b = document.querySelector(".mcta"); if (!b) return;
  document.body.classList.add("has-mcta");
  function f() { b.classList.toggle("on", window.scrollY > window.innerHeight * 0.8); }
  window.addEventListener("scroll", f, { passive: true }); f();
})();

/* liste prioritaire cohorte 01 : envoi via FormSubmit, retour sur liste.html */
(function () {
  var C = window.JBA || {}, dest = C.formulaire ? atob(C.formulaire) : C.email;
  Array.prototype.forEach.call(document.querySelectorAll("form.wl"), function (f) {
    if (!dest) { f.addEventListener("submit", function (e) { e.preventDefault(); var m = document.createElement("p"); m.className = "form-note"; m.setAttribute("role", "status"); m.textContent = "L'inscription ouvre très bientôt. Merci de revenir dans quelques jours."; f.appendChild(m); }); return; }
    f.action = "https://formsubmit.co/" + (C.formulaire ? dest : encodeURIComponent(dest));
    var pdf = new URL("assets/guide/la-route-d-une-vente.pdf", location.href).href;
    [["_next", new URL("liste.html", location.href).href], ["_subject", "JetBroker Academy · liste cohorte 01"], ["_template", "table"], ["_captcha", "false"],
     ["_autoresponse", "Merci, vous êtes sur la liste prioritaire de la cohorte 01 de JetBroker Academy. Vous serez prévenu avant tout le monde à l'ouverture des inscriptions, au prix fondateurs. Votre fiche « La route d'une vente » : " + pdf]
    ].forEach(function (kv) { var i = document.createElement("input"); i.type = "hidden"; i.name = kv[0]; i.value = kv[1]; f.appendChild(i); });
  });
})();
