/* JetBroker Academy · « Le vol » : votre première vente, en vraies vidéos.
   Les vidéos sont lues par le navigateur (fluides, même si l'on fait défiler vite).
   Le défilement choisit la scène ; les fondus et les mouvements de caméra suivent le temps. */
(function () {
  const d = document, W = window;
  const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FILM = /[?&]film\b/.test(location.search);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const ramp = (p, a, b) => ease(clamp((p - a) / (b - a)));
  const win = (p, a, b, c, e) => clamp((p - a) / (b - a)) * (1 - clamp((p - c) / (e - c)));
  const progress = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, el.offsetHeight - W.innerHeight)); };
  const fmt = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');

  const sec = d.getElementById('vol'); if (!sec) return;
  const stage = sec.querySelector('.vol-stage');
  const chapters = [...sec.querySelectorAll('[data-ch]')];
  const hud = sec.querySelector('.hud'), hudSteps = hud ? [...hud.querySelectorAll('li')] : [], hudCom = sec.querySelector('[data-com]');
  const sig = sec.querySelector('.sig path'), apaV = sec.querySelector('[data-apa]'), price = sec.querySelector('[data-price]');
  const comBig = sec.querySelector('[data-combig]'), jb = sec.querySelector('.jb');
  const flaps = [...sec.querySelectorAll('[data-flap]')];

  /* ---------- les scènes ---------- */
  // [nom, vidéo ou photo, début, fin (part du défilement)]
  const SHOTS = [
    ['decollage', 'v', -1, 0.174], ['cabine', 'p', 0.174, 0.29], ['acheteur', 'v', 0.29, 0.406], ['offre', 'p', 0.406, 0.522],
    ['contrat', 'v', 0.522, 0.629], ['inspection', 'p', 0.629, 0.745], ['vente', 'v', 0.745, 0.861], ['ciel', 'v', 0.861, 2],
  ];
  const port = () => W.innerWidth / W.innerHeight < 0.9;
  const SET = port() ? 'm' : 'd', B = 'assets/vol/c/';
  const first = stage.querySelector('.ch');
  const shots = SHOTS.map(([n, k, a, b]) => {
    const el = d.createElement('div'); el.className = 'shot'; el.dataset.n = n;
    const fl = d.createElement('img'); fl.className = 'flou'; fl.alt = ''; fl.decoding = 'async'; fl.dataset.src = B + n + '-flou.jpg';
    let fg;
    if (k === 'v') { fg = d.createElement('video'); fg.muted = true; fg.defaultMuted = true; fg.playsInline = true; fg.setAttribute('playsinline', ''); fg.setAttribute('muted', ''); fg.preload = 'auto'; fg.poster = B + n + '-' + SET + '.jpg'; fg.dataset.src = B + n + '-' + SET + '.mp4'; }
    else { fg = d.createElement('img'); fg.alt = ''; fg.decoding = 'async'; fg.dataset.src = B + n + '-' + SET + '.jpg'; }
    fg.className = 'fg'; el.append(fl, fg); stage.insertBefore(el, first);
    return { n, k, a, b, el, fg, fl, loaded: false };
  });
  function load(s) { if (!s || s.loaded) return; s.loaded = true; s.fl.src = s.fl.dataset.src; s.fg.src = s.fg.dataset.src; if (s.k === 'v') s.fg.load(); }
  load(shots[0]); load(shots[1]);
  let cur = -1;
  function show(i) {
    if (i === cur) return;
    const prev = shots[cur], s = shots[i]; cur = i;
    load(s); load(shots[i + 1]); load(shots[i + 2]);
    shots.forEach((x) => x.el.classList.remove('top'));
    if (prev) { prev.el.classList.add('out'); setTimeout(() => { if (shots[cur] !== prev) { prev.el.classList.remove('on', 'out', 'go'); if (prev.k === 'v') prev.fg.pause(); } }, 1300); }
    s.el.classList.remove('out', 'go'); void s.el.offsetWidth; s.el.classList.add('on', 'go', 'top');
    if (s.k === 'v' && !FILM) { try { s.fg.currentTime = 0; } catch (e) {} const pr = s.fg.play(); if (pr && pr.catch) pr.catch(() => {}); }
  }

  /* ---------- tableau à palettes ---------- */
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÃÈÉ ';
  function flap(el, txt) {
    const n = +el.dataset.len || txt.length; txt = txt.padEnd(n, ' ');
    if (el.children.length !== n) { el.innerHTML = ''; for (let i = 0; i < n; i++) el.appendChild(d.createElement('i')); }
    [...el.children].forEach((c, i) => { let k = RM || FILM ? 0 : 5 + i * 2; const st = () => { if (k-- <= 0) { c.textContent = txt[i]; c.className = ''; return; } c.textContent = AL[(Math.random() * AL.length) | 0]; c.className = 'f'; setTimeout(st, 40); }; st(); });
  }
  let flapped = false;

  /* ---------- boucle ---------- */
  let p = 0, last = -1, visible = true, raf = 0, need = 1;
  const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) loop(); }, { rootMargin: '300px' });
  io.observe(sec);
  function frame() {
    const pt = FILM && W.__pt != null ? W.__pt : progress(sec);
    p = RM || FILM ? pt : p + (pt - p) * 0.18;
    if (Math.abs(p - pt) < 0.0002) p = pt;
    if (p === last && !need) return;
    last = p; need = 0;
    let si = 0; shots.forEach((s, i) => { if (p >= s.a) si = i; }); show(si);
    d.body.classList.toggle('vol-top', p < 0.1);
    if (jb) { const k = ramp(p, 0.11, 0.16); jb.style.opacity = (1 - k).toFixed(3); jb.style.transform = `translate3d(-50%,${(k * -4).toFixed(2)}vh,0)`; }
    chapters.forEach((c) => {
      const [a, b, cc, e] = c.dataset.ch.split(',').map(Number);
      const o = win(p, a, b, cc, e);
      c.style.opacity = o.toFixed(3); c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      c.style.transform = `translate3d(0,${((1 - o) * (p < (a + e) / 2 ? 24 : -24)).toFixed(1)}px,0)`;
    });
    const steps = [0.18, 0.295, 0.41, 0.525, 0.633, 0.75];
    let st = -1; steps.forEach((s, i) => { if (p >= s) st = i; });
    hudSteps.forEach((li, i) => { li.classList.toggle('on', i === st); li.classList.toggle('done', i < st); });
    if (hud) { const o = win(p, 0.1, 0.13, 1.5, 1.6); hud.style.opacity = o.toFixed(3); hud.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }
    const com = 256200 * ramp(p, 0.88, 0.96);
    if (hudCom) hudCom.textContent = com > 0 ? fmt(com) + ' $' : '0 $';
    if (comBig) comBig.textContent = fmt(com) + ' $';
    if (sig) { const L = sig.getTotalLength ? sig.getTotalLength() : 600; sig.style.strokeDasharray = L; sig.style.strokeDashoffset = (L * (1 - ramp(p, 0.43, 0.5))).toFixed(1); }
    if (apaV) apaV.textContent = String(1 + Math.round(13 * ramp(p, 0.545, 0.61)));
    if (price) price.textContent = fmt(17200000 - ramp(p, 0.68, 0.71) * 120000) + ' $';
    if (!flapped && p > 0.3 && p < 0.405) { flapped = true; flaps.forEach((f) => flap(f, f.dataset.flap)); }
    if (p < 0.28 || p > 0.42) flapped = false;
  }
  function loop() { if (raf) return; const tick = () => { raf = 0; frame(); if (visible) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }
  frame(); loop();
  // iOS : relancer la vidéo en cours au premier contact si la lecture auto a été bloquée
  const kick = () => { const s = shots[cur]; if (s && s.k === 'v' && s.fg.paused && !FILM) s.fg.play().catch(() => {}); };
  W.addEventListener('touchstart', kick, { passive: true, once: true });
  if (FILM) { d.documentElement.classList.add('film'); W.__frame = () => { need = 1; frame(); }; W.__volReady = () => true; W.__shots = () => SHOTS; }

  /* ---------- apparitions et photos qui respirent (reste de la page) ---------- */
  const echo = d.querySelector('.echo'), zooms = [...d.querySelectorAll('.zoom img')];
  function deco() {
    const h = W.innerHeight;
    if (echo) { const r = echo.getBoundingClientRect(); echo.style.setProperty('--s', (RM ? 0.5 : clamp(1 - (r.top + r.height / 2) / (h * 1.1))).toFixed(3)); }
    zooms.forEach((im) => { const r = im.parentNode.getBoundingClientRect(); if (r.bottom < 0 || r.top > h) return; im.style.transform = `scale(${(1.18 - clamp(1 - (r.top + r.height) / (h + r.height)) * 0.18).toFixed(4)})`; });
  }
  if (!RM) W.addEventListener('scroll', deco, { passive: true });
  W.addEventListener('resize', deco); deco();
  const rv = [...d.querySelectorAll('.up-in')];
  if ('IntersectionObserver' in W) { const o2 = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); o2.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' }); rv.forEach((el) => o2.observe(el)); }
  else rv.forEach((el) => el.classList.add('in'));
})();
