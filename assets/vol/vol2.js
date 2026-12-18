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

  /* ---------- vraies vidéos d'aviation, lues image par image au défilement ---------- */
  const small = Math.min(screen.width, W.innerWidth) * (W.devicePixelRatio || 1) < 1100 || W.innerWidth < 760;
  const SET = (W.innerWidth / W.innerHeight < 0.9) ? 'm' : 'd', VB = 'assets/vol/v/';
  // [plan, début, fin, zoom départ, zoom fin, repère affiché]
  // [plan, début, fin, nb d'images, zoom départ, zoom fin, repère] : chaque plan occupe une part du défilement proportionnelle à sa durée réelle → vitesse constante
  const CLIPS = [
    ['hero', -0.02, 0.1335, 210, 1.0, 1.04, 'DÉCOLLAGE · PISTE 21 · 46°N'],
    ['mandat', 0.1335, 0.2323, 135, 1.02, 1.07, 'MANDAT EXCLUSIF · 90 JOURS'],
    ['acheteur', 0.2323, 0.331, 1, 1.01, 1.1, 'FAMILY OFFICE · GENÈVE · 46°12′N 6°09′E'],
    ['stairs', 0.331, 0.4297, 135, 1.02, 1.07, 'VISITE DE L’AVION · J+12'],
    ['loi', 0.4297, 0.5394, 150, 1.02, 1.06, 'LOI · 17,2 M$ · ESCROW 500 000 $'],
    ['apa', 0.5394, 0.649, 150, 1.02, 1.06, 'APA · VERSION 14 · SIGNÉ'],
    ['ppi1', 0.649, 0.7587, 150, 1.01, 1.07, 'PPI · MOTEURS · CELLULE · AVIONIQUE'],
    ['hublot', 0.7587, 0.8684, 1, 1.01, 1.11, 'CLOSING · FL450'],
    ['ciel', 0.8684, 1.0, 180, 1.01, 1.07, 'COMMISSION VERSÉE · J+71'],
  ].map(([n, a, b, nf, z0, z1, geo]) => ({ n, a, b, nf, z0, z1, geo, f: new Array(nf) }));
  const geoEl = sec.querySelector('[data-geo]');
  function ld(c, i) { if (c.f[i]) return; const im = new Image(); im.decoding = 'async'; im.src = `${VB}${c.n}-${SET}/${String(i + 1).padStart(3, '0')}.webp`; im.onload = () => { im.ok = 1; need = 1; }; c.f[i] = im; }
  CLIPS.forEach((c) => ld(c, 0));
  const queue = []; for (const st of [24, 8, 4, 2, 1]) CLIPS.forEach((c) => { for (let i = 0; i < c.nf; i += st) queue.push([c, i]); });
  let qi = 0; (function pump() { let n = 0; while (qi < queue.length && n < 8) { const [c, i] = queue[qi++]; if (!c.f[i]) { ld(c, i); n++; } } if (qi < queue.length) setTimeout(pump, 90); })();
  const near = (c, i) => { for (let k = 0; k < c.nf; k++) { const x = c.f[i - k], y = c.f[i + k]; if (x && x.ok) return x; if (y && y.ok) return y; } return null; };
  W.__volReady = () => CLIPS.every((c) => c.f.every((im) => im && im.ok));
  function cover(im, z, fx, fy, sx, sy) {
    const iw = im.naturalWidth, ih = im.naturalHeight, sc = Math.max(vw / iw, vh / ih) * z, w = iw * sc, h = ih * sc;
    let x = sx - fx * w, y = sy - fy * h;
    x = Math.min(0, Math.max(vw - w, x)); y = Math.min(0, Math.max(vh - h, y));
    return [x, y, w, h];
  }
  function giantText(txt, y, alpha, size, color) {
    cx.save(); cx.globalAlpha = alpha; cx.font = `500 ${size}px "Inter Tight", "Inter", system-ui, sans-serif`;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    if ('letterSpacing' in cx) cx.letterSpacing = `${-0.04 * size}px`;
    const mw = cx.measureText(txt).width * ('letterSpacing' in cx ? 1 : 0.95); if (mw > vw * 0.9) { size *= (vw * 0.9) / mw; cx.font = `500 ${size}px "Inter Tight", "Inter", system-ui, sans-serif`; if ('letterSpacing' in cx) cx.letterSpacing = `${-0.04 * size}px`; }
    cx.shadowColor = 'rgba(14,22,34,.38)'; cx.shadowBlur = size * 0.18; cx.shadowOffsetY = size * 0.02;
    cx.fillStyle = color; cx.fillText(txt, vw / 2, y); cx.restore();
  }

  /* ---------- géométrie de dessin ---------- */
  // iPhone : plan large. L'image entière en largeur, posée sur un fond flouté de la même image, bords fondus.
  const hc = d.createElement('canvas'), hx = hc.getContext('2d'), bc = d.createElement('canvas'), bx = bc.getContext('2d'), fc = d.createElement('canvas'), fx = fc.getContext('2d');
  function wide(im, z) {
    const iw = im.naturalWidth, ih = im.naturalHeight;
    if (!(vw / vh < 0.9 && iw / ih > (vw / vh) * 1.3)) return false;
    // fond flou stable : réduction par paliers (moyenne de toute l'image, sans scintillement)
    const bw = 16, bh = Math.round(16 * vh / vw); if (bc.width !== bw || bc.height !== bh) { bc.width = bw; bc.height = bh; }
    let sw = 256, sh = Math.round(256 * vh / vw); if (hc.width !== sw || hc.height !== sh) { hc.width = sw; hc.height = sh; }
    const k = Math.max(sw / iw, sh / ih); hx.imageSmoothingQuality = 'high'; hx.drawImage(im, (sw - iw * k) / 2, (sh - ih * k) / 2, iw * k, ih * k);
    while (sw > bw * 2) { const nw = sw >> 1, nh = Math.max(bh, sh >> 1); hx.drawImage(hc, 0, 0, sw, sh, 0, 0, nw, nh); sw = nw; sh = nh; }
    bx.clearRect(0, 0, bw, bh); bx.drawImage(hc, 0, 0, sw, sh, 0, 0, bw, bh);
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; cx.drawImage(bc, -vw * 0.08, -vh * 0.08, vw * 1.16, vh * 1.16);
    const fh = Math.round(vw * ih / iw), W2 = Math.round(vw * dpr), H2 = Math.round(fh * dpr);
    if (fc.width !== W2 || fc.height !== H2) { fc.width = W2; fc.height = H2; }
    fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W2, H2);
    const w = W2 * z, h = H2 * z; fx.drawImage(im, (W2 - w) / 2, (H2 - h) / 2, w, h);
    const g = fx.createLinearGradient(0, 0, 0, H2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.1, '#000'); g.addColorStop(0.9, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    fx.globalCompositeOperation = 'destination-in'; fx.fillStyle = g; fx.fillRect(0, 0, W2, H2);
    cx.drawImage(fc, 0, Math.max(50, (vh - fh) * 0.16), vw, fh);
    return true;
  }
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
    p = RM || FILM ? (FILM && W.__pt != null ? W.__pt : pt) : lerp(p, pt, 0.14);
    if (Math.abs(p - pt) < 0.0003) p = pt;
    if (p === last && !need) return;
    last = p; need = 0;

    // ciel → blanc
    const white = 1;
    if (sky) { sky.style.opacity = (1 - white).toFixed(3); sky.style.transform = `translate3d(${(-p * 6).toFixed(2)}%, ${(p * 4).toFixed(2)}%, 0) scale(${(1.12 + p * 0.25).toFixed(4)})`; }
    stage.style.setProperty('--veil', (1 - ramp(p, 0, 0.1)).toFixed(3));
    if (giant) { const k = ramp(p, 0, 0.1); giant.style.opacity = (1 - k).toFixed(3); giant.style.transform = `translate3d(0,${(k * 8).toFixed(2)}vh,0) scale(${(1 + k * 0.12).toFixed(3)})`; }
    d.body.classList.toggle('vol-top', p < 0.085);

    // images
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh);
    // plans vidéo, avec un « whip » (flou de filé) entre deux plans
    const XW = 0.014;
    CLIPS.forEach((c, ci) => {
      if (p < c.a - XW || p > c.b + XW) return;
      // tz continue pendant les fondus : la caméra ne s'arrête jamais
      const tz = (p - c.a) / (c.b - c.a), t = clamp(tz), fi = t * (c.nf - 1), i0 = Math.floor(fi), fr = fi - i0;
      const im = near(c, i0); if (!im) return;
      const im1 = fr > 0.02 && i0 + 1 < c.nf ? c.f[i0 + 1] : null;
      const al = ci === 0 ? 1 : ease(clamp((p - (c.a - XW)) / (2 * XW)));
      const z = c.z0 + (c.z1 - c.z0) * tz, r = cover(im, z, 0.5, 0.5, vw / 2, vh / 2);
      cx.globalAlpha = al; if (!wide(im, z)) cx.drawImage(im, r[0], r[1], r[2], r[3]);
      // image intermédiaire : fondu entre deux images voisines, pour un mouvement continu
      if (im1 && im1.ok) { cx.globalAlpha = al * fr; if (!wide(im1, z)) cx.drawImage(im1, r[0], r[1], r[2], r[3]); }
      cx.globalAlpha = al;
      if (ci === 0) giantText('JETBROKER', vh * (vw / vh < 0.9 ? 0.75 : 0.68), al * 0.9 * (1 - ramp(p, 0.09, 0.125)), Math.min(vw * 0.2, 320), '#fff');
    });
    cx.globalAlpha = 1;

    // chapitres
    chapters.forEach((c) => {
      const [a, b, cc, e] = c.dataset.ch.split(',').map(Number);
      const o = win(p, a, b, cc, e);
      c.style.opacity = o.toFixed(3); c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      c.style.transform = `translate3d(0,${((1 - o) * (p < (a + e) / 2 ? 30 : -30)).toFixed(1)}px,0)`;
    });
    // suivi du dossier
    const steps = [0.137, 0.235, 0.432, 0.542, 0.652, 0.82];
    let si = -1; steps.forEach((s, i) => { if (p >= s) si = i; });
    hudSteps.forEach((li, i) => { li.classList.toggle('on', i === si); li.classList.toggle('done', i < si); });
    if (hud) { const o = win(p, 0.07, 0.1, 1.5, 1.6); hud.style.opacity = o.toFixed(3); hud.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }
    const com = 256200 * ramp(p, 0.85, 0.95);
    if (hudCom) hudCom.textContent = com > 0 ? fmt(com) + ' $' : '0 $';
    if (comBig) comBig.textContent = fmt(com) + ' $';
    // signature de la LOI
    if (sig) { const L = sig.getTotalLength ? sig.getTotalLength() : 600; sig.style.strokeDasharray = L; sig.style.strokeDashoffset = (L * (1 - ramp(p, 0.455, 0.52))).toFixed(1); }
    if (apaV) apaV.textContent = String(1 + Math.round(13 * ramp(p, 0.56, 0.635)));
    // PPI
    const deduct = ramp(p, 0.72, 0.75) * 120000;
    if (price) price.textContent = (fmt(17200000 - deduct)) + ' $';
    // palettes
    if (!flapped && p > 0.25 && p < 0.4) { flapped = true; flaps.forEach((f) => flap(f, f.dataset.flap)); }
    if (p < 0.2 || p > 0.36) flapped = false;
  }
  function loop() { if (raf) return; const tick = () => { raf = 0; frame(); if (visible) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }
  size(); W.addEventListener('resize', size); frame(); loop();
  if (FILM) W.__frame = () => { need = 1; frame(); };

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
