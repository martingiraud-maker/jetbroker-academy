/* JetBroker Academy · « Le vol » : séquence cinéma pilotée par le défilement
   Images rendues en 3D (Blender Cycles), lues image par image dans un canvas. */
(function () {
  const d = document, W = window;
  const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FILM = /[?&]film\b/.test(location.search);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const ramp = (p, a, b) => ease(clamp((p - a) / (b - a)));
  const win = (p, a, b, c, e) => clamp((p - a) / (b - a)) * (1 - clamp((p - c) / (e - c)));
  const progress = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, el.offsetHeight - W.innerHeight)); };
  const fmt = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');

  const sec = d.getElementById('vol'); if (!sec) return;
  const stage = sec.querySelector('.vol-stage'), cv = sec.querySelector('canvas'), cx = cv.getContext('2d');
  const sky = sec.querySelector('.vol-sky'), giant = sec.querySelector('.giant');
  const chapters = [...sec.querySelectorAll('[data-ch]')];
  const hud = sec.querySelector('.hud'), hudSteps = hud ? [...hud.querySelectorAll('li')] : [], hudCom = sec.querySelector('[data-com]');
  const sig = sec.querySelector('.sig path'), apaV = sec.querySelector('[data-apa]'), price = sec.querySelector('[data-price]');
  const labels = [...sec.querySelectorAll('.ppi-l')], comBig = sec.querySelector('[data-combig]');
  const flaps = [...sec.querySelectorAll('[data-flap]')];

  /* ---------- images ---------- */
  const NA = 120, NB = 120, BASE = sec.dataset.frames || 'assets/vol/';
  const small = Math.min(screen.width, W.innerWidth) * (W.devicePixelRatio || 1) < 1100 || W.innerWidth < 760;
  const dir = small ? 'm' : 'd';
  const A = new Array(NA), B = new Array(NB);
  const src = (set, i) => `${BASE}${set}-${dir}/${String(i).padStart(4, '0')}.webp`;
  function load(set, arr, i) { if (arr[i]) return; const im = new Image(); im.decoding = 'async'; im.src = src(set, i); im.onload = () => { im.ok = 1; need = 1; }; arr[i] = im; }
  // ordre progressif : premières images, puis une sur huit, puis tout
  load('a', A, 0); load('b', B, 0);
  const order = [];
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < 120; i += step) { order.push(['a', A, i]); if (i % 2 === 0) order.push(['b', B, i]); }  // plan B : une image sur deux
  let oi = 0;
  (function pump() { let n = 0; while (oi < order.length && n < 6) { const [s, a, i] = order[oi++]; if (!a[i]) { load(s, a, i); n++; } } if (oi < order.length) setTimeout(pump, 120); })();
  const nearest = (arr, i) => { for (let k = 0; k < 120; k++) { const a = arr[i - k], b = arr[i + k]; if (a && a.ok) return a; if (b && b.ok) return b; } return null; };

  /* ---------- ancres PPI (projetées depuis Blender) ---------- */
  let ANC = null;
  fetch(BASE + 'ancres-b.json').then((r) => r.json()).then((j) => { ANC = j; need = 1; }).catch(() => {});

  /* ---------- géométrie de dessin ---------- */
  let vw = 0, vh = 0, dpr = 1;
  function size() {
    dpr = Math.min(W.devicePixelRatio || 1, 2); vw = stage.clientWidth; vh = stage.clientHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); cv.style.width = vw + 'px'; cv.style.height = vh + 'px'; need = 1;
  }
  // renvoie [x, y, w, h] du cadre 16:10 à l'écran
  function rect(kind, zoom, dy = 0) {
    const fw = 1600, fh = 1000, port = vw / vh < 0.9;
    let s, cxp = 0.5, cyp = 0.5;
    if (port) { s = (vw * (kind === 'a' ? 1.45 : 1.6)) / fw; cyp = kind === 'a' ? 0.47 : 0.36; }
    else { s = Math.max(vw / fw, vh / fh); cyp = 0.5 + dy; if (kind === 'b') { s *= 0.78; cxp = 0.63; cyp = 0.6; } }
    s *= zoom;
    const w = fw * s, h = fh * s;
    return [vw * cxp - w / 2, vh * cyp - h / 2, w, h];
  }

  /* ---------- tableau à palettes ---------- */
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÃÈÉ ';
  function flap(el, txt) {
    const n = +el.dataset.len || txt.length; txt = txt.padEnd(n, ' ');
    if (el.children.length !== n) { el.innerHTML = ''; for (let i = 0; i < n; i++) el.appendChild(d.createElement('i')); }
    [...el.children].forEach((c, i) => { let k = RM ? 0 : 5 + i * 2; const st = () => { if (k-- <= 0) { c.textContent = txt[i]; c.className = ''; return; } c.textContent = AL[(Math.random() * AL.length) | 0]; c.className = 'f'; setTimeout(st, 40); }; st(); });
  }
  let flapped = false;

  /* ---------- boucle ---------- */
  let p = 0, need = 1, last = -1, visible = true, raf = 0;
  const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) loop(); }, { rootMargin: '300px' });
  io.observe(sec);
  function frame() {
    const pt = progress(sec);
    p = RM || FILM ? pt : lerp(p, pt, 0.14);
    if (Math.abs(p - pt) < 0.0003) p = pt;
    if (p === last && !need) return;
    last = p; need = 0;

    // ciel → blanc
    const white = ramp(p, 0.39, 0.45);
    if (sky) { sky.style.opacity = (1 - white).toFixed(3); sky.style.transform = `translate3d(${(-p * 6).toFixed(2)}%, ${(p * 4).toFixed(2)}%, 0) scale(${(1.12 + p * 0.25).toFixed(4)})`; }
    stage.style.setProperty('--veil', (1 - ramp(p, 0, 0.1)).toFixed(3));
    if (giant) { const k = ramp(p, 0, 0.1); giant.style.opacity = (1 - k).toFixed(3); giant.style.transform = `translate3d(0,${(k * 8).toFixed(2)}vh,0) scale(${(1 + k * 0.12).toFixed(3)})`; }
    d.body.classList.toggle('vol-top', p < 0.06);

    // images
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh);
    const ka = clamp(p / 0.4) * (NA - 1), kb = clamp((p - 0.42) / 0.38) * (NB - 1);
    const xa = 1 - ramp(p, 0.4, 0.44);
    const zoomEnd = 1 + ramp(p, 0.82, 1) * 0.06;
    if (xa > 0.001) { const im = nearest(A, Math.round(ka)); if (im) { const k2 = ramp(p, 0.16, 0.38), r = rect('a', 1 - 0.2 * k2, 0.1 * k2); cx.globalAlpha = xa; cx.drawImage(im, r[0], r[1], r[2], r[3]); } }
    if (p > 0.39) { const im = nearest(B, Math.round(kb)); if (im) { const r = rect('b', zoomEnd); cx.globalAlpha = (1 - xa) * (1 - 0.88 * ramp(p, 0.81, 0.86)); cx.drawImage(im, r[0], r[1], r[2], r[3]); } }
    cx.globalAlpha = 1;

    // chapitres
    chapters.forEach((c) => {
      const [a, b, cc, e] = c.dataset.ch.split(',').map(Number);
      const o = win(p, a, b, cc, e);
      c.style.opacity = o.toFixed(3); c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      c.style.transform = `translate3d(0,${((1 - o) * (p < (a + e) / 2 ? 30 : -30)).toFixed(1)}px,0)`;
    });
    // suivi du dossier
    const steps = [0.09, 0.22, 0.33, 0.45, 0.6, 0.82];
    let si = -1; steps.forEach((s, i) => { if (p >= s) si = i; });
    hudSteps.forEach((li, i) => { li.classList.toggle('on', i === si); li.classList.toggle('done', i < si); });
    if (hud) { const o = win(p, 0.07, 0.1, 1.5, 1.6); hud.style.opacity = o.toFixed(3); hud.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }
    const com = 256200 * ramp(p, 0.85, 0.95);
    if (hudCom) hudCom.textContent = com > 0 ? fmt(com) + ' $' : '0 $';
    if (comBig) comBig.textContent = fmt(com) + ' $';
    // signature de la LOI
    if (sig) { const L = sig.getTotalLength ? sig.getTotalLength() : 600; sig.style.strokeDasharray = L; sig.style.strokeDashoffset = (L * (1 - ramp(p, 0.35, 0.405))).toFixed(1); }
    if (apaV) apaV.textContent = String(1 + Math.round(13 * ramp(p, 0.47, 0.545)));
    // PPI
    const deduct = ramp(p, 0.7, 0.73) * 120000;
    if (price) price.textContent = (fmt(17200000 - deduct)) + ' $';
    if (ANC) {
      const f = ANC[Math.round(clamp(kb, 0, NB - 1))], r = rect('b', zoomEnd);
      labels.forEach((el, i) => {
        const a = f[el.dataset.a]; if (!a) return;
        const x = r[0] + a[0] * r[2], y = r[1] + a[1] * r[3];
        const o = clamp((p - (0.655 + i * 0.022)) / 0.02) * (1 - ramp(p, 0.79, 0.82));
        el.style.opacity = o.toFixed(3); el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
        el.classList.toggle('ok', p > 0.665 + i * 0.022);
      });
    }
    // palettes
    if (!flapped && p > 0.23 && p < 0.33) { flapped = true; flaps.forEach((f) => flap(f, f.dataset.flap)); }
    if (p < 0.2 || p > 0.36) flapped = false;
  }
  function loop() { if (raf) return; const tick = () => { raf = 0; frame(); if (visible) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }
  size(); W.addEventListener('resize', size); frame(); loop();
  if (FILM) W.__frame = () => { need = 1; frame(); };
  W.__volReady = () => { const all = (arr, st) => arr.every((im, i) => i % st || (im && im.ok)); return A.length && [...Array(120).keys()].every((i) => A[i] && A[i].ok) && [...Array(60).keys()].every((i) => B[i * 2] && B[i * 2].ok); };

  /* =========================================================
     écho final, photos qui respirent, apparitions
     ========================================================= */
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
