/* JetBroker Academy · Espace élèves (déchiffrement dans le navigateur) */
(function () {
  "use strict";
  var d = document, C = window.JBA_CATALOG, ITER = window.JBA_ITER;
  var $ = function (id) { return d.getElementById(id); };
  var KEY = "jba_acces", VU = "jba_vu";
  var DATA = null, blobs = {};
  var TIER_NAME = { 1: "Kit", 2: "Essentiel", 3: "Pro", 4: "Signature" };
  var TOTAL = C.modules.reduce(function (a, m) { return a + m.lessons.length; }, 0);

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function b64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function mmss(s) { return s >= 60 ? Math.floor(s / 60) + " min " + ("0" + (s % 60)).slice(-2) : s + " s"; }
  function seen() { try { return JSON.parse(localStorage.getItem(VU) || "[]"); } catch (e) { return []; } }
  function markSeen(id) { var v = seen(); if (v.indexOf(id) < 0) { v.push(id); localStorage.setItem(VU, JSON.stringify(v)); } progress(); }
  function stored() { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY); }

  /* ---------- déverrouillage ---------- */
  function unlock(code) {
    var n = norm(code), subtle = crypto.subtle, enc = new TextEncoder();
    if (n.length < 10) return Promise.reject("format");
    return subtle.digest("SHA-256", enc.encode("jba-acces:" + n)).then(function (h) {
      return fetch("k/" + hex(h).slice(0, 24) + ".json", { cache: "no-store" });
    }).then(function (r) {
      if (!r.ok) throw "inconnu";
      return r.json();
    }).then(function (box) {
      return subtle.importKey("raw", enc.encode(n), "PBKDF2", false, ["deriveKey"]).then(function (base) {
        return subtle.deriveKey({ name: "PBKDF2", salt: b64(box.s), iterations: ITER, hash: "SHA-256" }, base,
          { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      }).then(function (k) {
        return subtle.decrypt({ name: "AES-GCM", iv: b64(box.i) }, k, b64(box.c));
      }).then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
    });
  }

  function start() {
    $("loading").hidden = true;
    $("login").hidden = true; $("app").hidden = false;
    $("t-offre").textContent = "Espace élèves · Offre " + DATA.nom;
    progress(); route();
  }

  function showLogin(msg) {
    $("loading").hidden = true; $("app").hidden = true; $("login").hidden = false;
    $("msg").textContent = msg || "";
  }

  $("f-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("code").value, btn = $("b-login");
    btn.disabled = true; btn.textContent = "Vérification…"; $("msg").textContent = "";
    unlock(code).then(function (p) {
      DATA = p;
      localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
      ($("remember").checked ? localStorage : sessionStorage).setItem(KEY, norm(code));
      start(); window.scrollTo(0, 0);
    }).catch(function () {
      $("msg").textContent = "Ce code n'est pas reconnu. Vérifiez-le (lettres et chiffres, les tirets sont facultatifs) ou écrivez-nous.";
    }).then(function () { btn.disabled = false; btn.textContent = "Entrer"; });
  });

  $("b-out").addEventListener("click", function () {
    localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
    DATA = null; $("code").value = ""; location.hash = ""; showLogin("Vous êtes déconnecté.");
    window.scrollTo(0, 0);
  });

  function progress() {
    var v = seen().length, own = 0;
    C.modules.forEach(function (m) { if (DATA && DATA.modules[m.n]) own += m.lessons.length; });
    var tot = own || TOTAL; v = Math.min(v, tot);
    $("t-prog").textContent = v + " / " + tot + " leçons vues";
    $("t-bar").style.width = (100 * v / tot) + "%";
  }

  /* ---------- vues ---------- */
  var V = $("view");
  function lock(req) {
    return '<span class="ax-lock">Inclus dans ' + TIER_NAME[req] + ' · <a class="u" href="../formation.html#offres">Passer à ' + TIER_NAME[req] + '</a></span>';
  }
  function tabs(name) {
    Array.prototype.forEach.call(d.querySelectorAll(".ax-tabs a"), function (a) {
      if (a.getAttribute("data-tab") === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  function findLesson(id) {
    for (var i = 0; i < C.modules.length; i++) for (var j = 0; j < C.modules[i].lessons.length; j++)
      if (C.modules[i].lessons[j].id === id) return { m: C.modules[i], l: C.modules[i].lessons[j] };
    return null;
  }
  function flat() { var a = []; C.modules.forEach(function (m) { if (DATA.modules[m.n]) m.lessons.forEach(function (l) { a.push(l.id); }); }); return a; }

  function viewLessons() {
    tabs("lecons");
    var v = seen(), h = "";
    C.modules.forEach(function (m) {
      var own = DATA.modules[m.n];
      h += '<article class="ax-mod' + (own ? "" : " off") + '"><div class="ax-mimg"><img src="../assets/img/' + m.img + '-m.jpg" alt="" loading="lazy" decoding="async"></div><div class="ax-mtx">' +
        '<span class="up mute">Module ' + ("0" + m.n).slice(-2) + '</span><h2>' + esc(m.t) + '</h2>' +
        (own ? '<div class="ax-intro">' + own.intro + '</div>' : lock(m.req)) + '<ol class="ax-ls">';
      m.lessons.forEach(function (l) {
        var ok = v.indexOf(l.id) >= 0;
        h += '<li' + (ok ? ' class="vu"' : "") + '>' + (own ? '<a href="#l/' + l.id + '">' : "<span>") +
          '<b>' + l.id.replace("-", ".") + '</b><span class="t">' + esc(l.t) + '</span><span class="d">' + (ok ? "Vue" : mmss(l.d)) + '</span>' +
          (own ? "</a>" : "</span>") + '</li>';
      });
      if (own && own.quiz) h += '<li class="q"><a href="#quiz/' + m.n + '"><b>Quiz</b><span class="t">' + (m.n === 8 ? "Quiz et examen final" : "Quiz du module") + '</span><span class="d"></span></a></li>';
      h += "</ol></div></article>";
    });
    V.innerHTML = '<div class="ax-in">' + h + "</div>";
  }

  function viewLesson(id) {
    var f = findLesson(id);
    if (!f || !DATA.modules[f.m.n]) return viewLessons();
    tabs("lecons");
    var L = DATA.modules[f.m.n].lessons[id], all = flat(), i = all.indexOf(id);
    var prev = all[i - 1], next = all[i + 1];
    V.innerHTML = '<div class="ax-in ax-les">' +
      '<a class="lnk" href="#lecons">Toutes les leçons</a>' +
      '<span class="up mute ax-kick">Module ' + ("0" + f.m.n).slice(-2) + ' · ' + esc(f.m.t) + '</span>' +
      '<h2 class="ax-h">' + id.replace("-", ".") + ' · ' + esc(f.l.t) + '</h2>' +
      '<div class="ax-vid" id="vid"><img src="../assets/img/' + f.m.img + '.jpg" alt="" decoding="async">' +
      '<button type="button" class="ax-play" id="b-play"><span class="pl"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span><span class="up">Lire la leçon · ' + mmss(f.l.d) + '</span></button>' +
      '<div class="ax-bar" hidden><i id="vbar"></i></div></div>' +
      '<div class="ax-txt">' + L.html + '</div>' +
      '<div class="ax-nav">' + (prev ? '<a class="btn o" href="#l/' + prev + '">Leçon précédente</a>' : "<span></span>") +
      (next ? '<a class="btn" href="#l/' + next + '">Leçon suivante</a>' : '<a class="btn" href="#quiz/' + f.m.n + '">Quiz du module</a>') + "</div></div>";
    $("b-play").addEventListener("click", function () { play(id, L.v); });
  }

  function play(id, v) {
    var box = $("vid"), bar = box.querySelector(".ax-bar"), btn = $("b-play");
    function mount(url) {
      box.innerHTML = '<video controls playsinline autoplay src="' + url + '"></video>';
      var el = box.querySelector("video");
      el.addEventListener("timeupdate", function () { if (el.duration && el.currentTime / el.duration > 0.8) markSeen(id); });
      var p = el.play(); if (p && p.catch) p.catch(function () {});
    }
    if (blobs[id]) return mount(blobs[id]);
    btn.disabled = true; btn.querySelector(".up").textContent = "Chargement…"; bar.hidden = false;
    fetch("m/" + v.f + ".bin").then(function (r) {
      if (!r.ok) throw new Error("http");
      var total = +r.headers.get("Content-Length") || 0;
      if (!r.body || !r.body.getReader || !total) return r.arrayBuffer();
      var rd = r.body.getReader(), got = 0, parts = [];
      return (function pump() {
        return rd.read().then(function (x) {
          if (x.done) { var u = new Uint8Array(got), o = 0; parts.forEach(function (p) { u.set(p, o); o += p.length; }); return u.buffer; }
          parts.push(x.value); got += x.value.length; $("vbar").style.width = Math.min(100, 100 * got / total) + "%";
          return pump();
        });
      })();
    }).then(function (buf) {
      return crypto.subtle.importKey("raw", b64(v.k), "AES-GCM", false, ["decrypt"]).then(function (k) {
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(buf, 0, 12) }, k, new Uint8Array(buf, 12));
      });
    }).then(function (pt) {
      blobs[id] = URL.createObjectURL(new Blob([pt], { type: "video/mp4" }));
      mount(blobs[id]);
    }).catch(function () {
      btn.disabled = false; bar.hidden = true;
      btn.querySelector(".up").textContent = "Connexion interrompue · Réessayer";
    });
  }

  function viewQuiz(n) {
    var m = C.modules.filter(function (x) { return String(x.n) === String(n); })[0];
    if (!m || !DATA.modules[m.n]) return viewLessons();
    tabs("lecons");
    V.innerHTML = '<div class="ax-in ax-les"><a class="lnk" href="#lecons">Toutes les leçons</a>' +
      '<span class="up mute ax-kick">Module ' + ("0" + m.n).slice(-2) + ' · ' + esc(m.t) + '</span><h2 class="ax-h">' + (m.n === 8 ? "Quiz et examen final" : "Quiz du module") + '</h2>' +
      '<div class="ax-txt">' + DATA.modules[m.n].quiz + '</div></div>';
  }

  function viewModels() {
    tabs("modeles");
    var h = '<div class="ax-in"><div class="ax-head"><span class="up mute">Bibliothèque</span><h2 class="ax-h">Les modèles</h2><p class="mute">Les documents de travail de Martin, anonymisés. À adapter à chaque deal et à faire relire par votre avocat avant usage.</p></div><ol class="ax-ls ax-mods">';
    C.modeles.forEach(function (m) {
      var own = DATA.modeles[m.n];
      h += "<li" + (own ? "" : ' class="off"') + ">" + (own ? '<a href="#m/' + m.n + '">' : "<span>") + "<b>" + m.n + '</b><span class="t">' + esc(m.t) + '</span><span class="d">' + (own ? "Ouvrir" : "Inclus dans " + TIER_NAME[m.req]) + "</span>" + (own ? "</a>" : "</span>") + "</li>";
    });
    V.innerHTML = h + "</ol></div>";
  }

  function viewModel(n) {
    var m = C.modeles.filter(function (x) { return x.n === n; })[0], own = m && DATA.modeles[n];
    if (!own) return viewModels();
    tabs("modeles");
    V.innerHTML = '<div class="ax-in ax-les"><a class="lnk" href="#modeles">Tous les modèles</a><span class="up mute ax-kick">Modèle ' + n + '</span><h2 class="ax-h">' + esc(m.t) + '</h2>' +
      '<div class="ax-acts"><button type="button" class="btn o" id="b-copy">Copier le texte</button><button type="button" class="btn o" id="b-word">Télécharger pour Word</button><button type="button" class="btn o" id="b-print">Imprimer</button></div>' +
      '<div class="ax-txt ax-doc" id="doc">' + own.html + "</div></div>";
    $("b-copy").addEventListener("click", function () {
      var b = this, txt = $("doc").innerText;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { b.textContent = "Copié"; }, function () { b.textContent = "Sélectionnez le texte"; });
      setTimeout(function () { b.textContent = "Copier le texte"; }, 2500);
    });
    $("b-word").addEventListener("click", function () {
      var html = '<html><head><meta charset="utf-8"><title>' + esc(m.t) + '</title></head><body style="font-family:Calibri,Arial;font-size:11pt"><h1>' + esc(m.t) + "</h1>" + own.html + "</body></html>";
      var a = d.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + html], { type: "application/msword" }));
      a.download = "JBA-modele-" + n + ".doc"; d.body.appendChild(a); a.click(); a.remove();
    });
    $("b-print").addEventListener("click", function () { window.print(); });
  }

  var OFFRE = {
    1: ["La masterclass : trois deals réels, de l'achat au constructeur à la vente d'un avion difficile (module 9).",
        "Cinq modèles prêts à l'emploi : LOI, mandat de vente exclusif, NCNDA, checklist de closing, fiche de qualification acheteur."],
    2: ["Les 9 modules et les 37 leçons, avec le texte, les exercices et les quiz.",
        "Dix modèles de la bibliothèque juridique.",
        "L'étude de cas complète et l'examen final.",
        "Un accès à vie, mises à jour comprises."],
    3: ["Tout Essentiel, plus les modèles Plan 90 jours, Charte du Réseau et Accord de partage de deal.",
        "Les lives mensuels en groupe : l'invitation arrive par e-mail avant chaque session.",
        "La revue de votre premier deal : envoyez votre dossier depuis la page contact, sujet « Espace élèves ».",
        "Six mois de Réseau, à partir de votre certification."],
    4: ["Tout Pro, en cohorte de 12 semaines : le calendrier des sessions arrive par e-mail.",
        "Six séances individuelles de 45 minutes avec Martin, à réserver depuis la page contact.",
        "Le co-courtage de votre premier deal, selon l'accord écrit.",
        "Trois jours avec Martin sur un salon d'aviation d'affaires, et douze mois de Réseau."]
  };
  function viewOffer() {
    tabs("offre");
    var h = '<div class="ax-in ax-les"><span class="up mute ax-kick">Votre offre</span><h2 class="ax-h">' + esc(DATA.nom) + "</h2><ul class=\"ax-inc\">";
    var rows = DATA.lvl === 1 ? OFFRE[1] : [].concat(OFFRE[2], DATA.lvl >= 3 ? OFFRE[3] : [], DATA.lvl >= 4 ? OFFRE[4] : []);
    rows.forEach(function (x) { h += "<li>" + esc(x) + "</li>"; });
    h += '</ul><p class="mute">Une question sur la formation, un document à faire relire ? <a class="u" href="../contact.html?sujet=eleve">Écrivez à Martin</a>.</p>';
    if (DATA.lvl < 4) h += '<p class="mute">Envie d\'aller plus loin ? <a class="u" href="../formation.html#offres">Voir les offres supérieures</a>.</p>';
    V.innerHTML = h + "</div>";
  }

  function route() {
    if (!DATA) return;
    var h = location.hash.replace(/^#/, ""), p = h.split("/");
    if (p[0] === "l" && p[1]) viewLesson(p[1]);
    else if (p[0] === "quiz") viewQuiz(p[1]);
    else if (p[0] === "modeles") viewModels();
    else if (p[0] === "m" && p[1]) viewModel(p[1]);
    else if (p[0] === "offre") viewOffer();
    else viewLessons();
    if (h) { var top = $("view").getBoundingClientRect().top + window.scrollY - 90; window.scrollTo(0, Math.max(0, top)); }
  }
  window.addEventListener("hashchange", route);

  /* ---------- démarrage ---------- */
  if (!window.crypto || !crypto.subtle) { showLogin("Votre navigateur est trop ancien pour ouvrir l'espace élèves. Utilisez Safari, Chrome ou Firefox à jour."); return; }
  var c = stored();
  if (c) unlock(c).then(function (p) { DATA = p; start(); }).catch(function () {
    localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
    showLogin("Votre code n'est plus actif. Écrivez-nous si vous pensez que c'est une erreur.");
  });
  else showLogin();
})();
