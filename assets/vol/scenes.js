/* JetBroker Academy · « Le vol » en scènes plein écran.
   Aucun écouteur de défilement : le navigateur prévient seulement quand une scène arrive
   (IntersectionObserver). Les mouvements sont dans scenes.css. */
(function () {
  const d = document, W = window;
  const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
  const sec = d.getElementById('vol');
  const up = [...d.querySelectorAll('.up-in')];
  const once = (els, fn, opt) => {
    if (!('IntersectionObserver' in W)) { els.forEach(fn); return; }
    const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { fn(e.target); o.unobserve(e.target); } }), opt);
    els.forEach((el) => o.observe(el));
  };
  once(up, (el) => el.classList.add('in'), { rootMargin: '0px 0px -12% 0px' });
  if (!sec) return;

  // vidéo du décollage : choisie selon l'écran, lancée quand l'ouverture est visible
  const hv = sec.querySelector('.hero-v');
  if (hv && !RM && !document.documentElement.classList.contains('run')) {
    const pick = () => { const src = W.innerWidth / W.innerHeight < 0.9 ? hv.dataset.m : hv.dataset.d; if (!hv.src.endsWith(src)) { hv.poster = src.replace('.mp4', '-v.jpg'); hv.src = src; hv.load(); } };
    pick(); W.addEventListener('orientationchange', () => setTimeout(pick, 300));
    hv.addEventListener('playing', () => hv.classList.add('on'));
    const play = () => { const p = hv.play(); if (p && p.catch) p.catch(() => {}); };
    play(); W.addEventListener('touchstart', play, { passive: true, once: true });
    if ('IntersectionObserver' in W) new IntersectionObserver((e) => { e[0].isIntersecting ? play() : hv.pause(); }).observe(hv.parentNode);
  }

  const scenes = [...sec.querySelectorAll('.sc')];
  const hud = sec.querySelector('.st-hud'), steps = hud ? [...hud.querySelectorAll('li')] : [], hudCom = hud && hud.querySelector('[data-com]');
  const comBig = sec.querySelector('[data-combig]'), apa = sec.querySelector('[data-apa]'), price = sec.querySelector('[data-price]');
  const sig = sec.querySelector('.sig path');
  if (sig) { const L = sig.getTotalLength ? sig.getTotalLength() : 600; sig.style.strokeDasharray = L; sig.style.strokeDashoffset = L; sig.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.4,0,.2,1) .3s'; }

  // petit compteur dans le temps (et non au défilement)
  function count(el, from, to, ms, out) {
    if (!el) return; if (RM) { el.textContent = out(to); return; }
    const t0 = performance.now();
    const st = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = out(from + (to - from) * e); if (k < 1) requestAnimationFrame(st); };
    requestAnimationFrame(st);
  }
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ';
  function flap(el) {
    const txt = el.dataset.flap, n = +el.dataset.len || txt.length, t = txt.padEnd(n, ' ');
    el.innerHTML = ''; for (let i = 0; i < n; i++) el.appendChild(d.createElement('i'));
    [...el.children].forEach((c, i) => { let k = RM ? 0 : 6 + i * 2; const s = () => { if (k-- <= 0) { c.textContent = t[i]; return; } c.textContent = AL[(Math.random() * AL.length) | 0]; setTimeout(s, 45); }; s(); });
  }

  // ce qui se passe à l'arrivée de chaque scène (une seule fois)
  const arrive = {
    1: (sc) => sc.querySelectorAll('[data-flap]').forEach(flap),
    2: () => { if (sig) sig.style.strokeDashoffset = 0; },
    3: () => count(apa, 1, 14, 1800, (v) => String(Math.round(v))),
    4: () => count(price, 17200000, 17080000, 1400, (v) => fmt(v) + ' $'),
    6: () => { count(comBig, 0, 256200, 2200, (v) => fmt(v) + ' $'); count(hudCom, 0, 256200, 2200, (v) => fmt(v) + ' $'); },
  };
  scenes.forEach((sc) => sc.querySelectorAll('[data-flap]').forEach((el) => { const n = +el.dataset.len || el.dataset.flap.length; el.innerHTML = '<i></i>'.repeat(n); }));

  if (!('IntersectionObserver' in W)) { scenes.forEach((sc) => sc.classList.add('in')); return; }
  let cur = -2;
  function setStep(s) {
    if (s === cur) return; cur = s;
    d.body.classList.toggle('vol-top', s === -1);
    steps.forEach((li, i) => { li.classList.toggle('on', i === s); li.classList.toggle('done', i < s || s === 6); });
  }
  // la scène qui occupe le milieu de l'écran est la scène en cours
  const mid = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const sc = e.target, s = +sc.dataset.s;
    setStep(s);
    if (!sc.classList.contains('in')) { sc.classList.add('in'); if (arrive[s]) arrive[s](sc); }
  }), { rootMargin: '-45% 0px -45% 0px' });
  scenes.forEach((sc) => mid.observe(sc));
  // la barre d'avancement n'apparaît qu'entre la première étape et l'arrivée
  if (hud) {
    const first = scenes[1], vis = new Set();
    const o = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? vis.add(e.target) : vis.delete(e.target)); hud.classList.toggle('on', vis.size > 0); }, { threshold: 0.35 });
    scenes.slice(1).forEach((sc) => o.observe(sc));
    void first;
  }
  if (d.body && scrollY < 50) d.body.classList.add('vol-top');
})();
