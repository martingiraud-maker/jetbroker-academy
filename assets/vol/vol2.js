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

  /* ---------- vraies photos, montées en plans ---------- */
  const small = Math.min(screen.width, W.innerWidth) * (W.devicePixelRatio || 1) < 1100 || W.innerWidth < 760;
  const IMG = sec.dataset.img || 'assets/img/', VOL = 'assets/vol/', M = small ? '-m' : '';
  const pics = {};
  const pic = (k, url) => { const im = new Image(); im.decoding = 'async'; im.src = url; im.onload = () => { im.ok = 1; need = 1; }; pics[k] = im; return im; };
  ['cuir', 'approche2', 'gulf', 'cabine', 'cabine2', 'brume'].forEach((k) => pic(k, IMG + k + M + '.jpg'));
  pic('jA', VOL + 'jet-approche2' + M + '.webp'); pic('jG', VOL + 'jet-gulf' + M + '.webp');
  // [photo, début, fin, zoom départ, zoom fin, point x, point y, glissement x]
  const SHOTS = [
    ['cabine', 0.34, 0.46, 1.15, 1.35, 0.5, 0.45, 0],
    ['cabine2', 0.44, 0.6, 1.05, 1.25, 0.5, 0.5, 0.04],
    ['brume', 0.84, 1.1, 1.0, 1.2, 0.6, 0.45, 0],
  ].map((x) => ({ im: pics[x[0]], a: x[1], b: x[2], z0: x[3], z1: x[4], fx: x[5], fy: x[6], dx: x[7] }));
  W.__volReady = () => Object.values(pics).every((im) => im.ok);
  // rectangle « cover » d'une image, zoomé, avec le point (fx, fy) de l'image amené en (sx, sy) de l'écran
  function cover(im, z, fx, fy, sx, sy) {
    const iw = im.naturalWidth, ih = im.naturalHeight, sc = Math.max(vw / iw, vh / ih) * z, w = iw * sc, h = ih * sc;
    let x = sx - fx * w, y = sy - fy * h;
    x = Math.min(0, Math.max(vw - w, x)); y = Math.min(0, Math.max(vh - h, y));
    return [x, y, w, h];
  }
  function giantText(txt, y, alpha, size, color, stroke) {
    cx.save(); cx.globalAlpha = alpha; cx.font = `500 ${size}px "Inter Tight", "Inter", system-ui, sans-serif`;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    if ('letterSpacing' in cx) cx.letterSpacing = `${-0.04 * size}px`;
    const mw = cx.measureText(txt).width; if (mw > vw * 0.94) { size *= (vw * 0.94) / mw; cx.font = `500 ${size}px "Inter Tight", "Inter", system-ui, sans-serif`; if ('letterSpacing' in cx) cx.letterSpacing = `${-0.04 * size}px`; }
    if (stroke) { cx.lineWidth = 1.2; cx.strokeStyle = color; cx.strokeText(txt, vw / 2, y); } else { cx.fillStyle = color; cx.fillText(txt, vw / 2, y); }
    cx.restore();
  }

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
    const white = 1;
    if (sky) { sky.style.opacity = (1 - white).toFixed(3); sky.style.transform = `translate3d(${(-p * 6).toFixed(2)}%, ${(p * 4).toFixed(2)}%, 0) scale(${(1.12 + p * 0.25).toFixed(4)})`; }
    stage.style.setProperty('--veil', (1 - ramp(p, 0, 0.1)).toFixed(3));
    if (giant) { const k = ramp(p, 0, 0.1); giant.style.opacity = (1 - k).toFixed(3); giant.style.transform = `translate3d(0,${(k * 8).toFixed(2)}vh,0) scale(${(1 + k * 0.12).toFixed(3)})`; }
    d.body.classList.toggle('vol-top', p < 0.06);

    // images
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh);
    const XF = 0.025, port = vw / vh < 0.9;
    const fade = (a0, b0) => clamp((p - (a0 - XF)) / (2 * XF)) * (1 - clamp((p - (b0 - XF)) / (2 * XF)));
    // passage par un hublot : l'image de base zoome vers le hublot, l'autre image s'ouvre dedans
    function portal(base, WX, WY, RX, RY, inner, p0, p1, zmax, innerZ) {
      const t = ramp(p, p0, p1 - 0.025), z = lerp(1, zmax, t * t);
      const tx = lerp(vw / 2 + (WX - 0.5) * vw * 0.6, vw / 2, t), ty = lerp(vh / 2 + (WY - 0.5) * vh * 0.5, vh / 2, t);
      const r = cover(base, z, WX, WY, tx, ty);
      const ir = cover(inner, innerZ - 0.15 * t, 0.5, 0.5, vw / 2, vh / 2);
      cx.drawImage(base, r[0], r[1], r[2], r[3]);
      const ex = r[0] + WX * r[2], ey = r[1] + WY * r[3];
      const grow = 1 + 9 * ramp(p, lerp(p0, p1, 0.55), p1 - 0.01);
      cx.save(); cx.beginPath(); cx.ellipse(ex, ey, RX * r[2] * grow, RY * r[3] * grow, 0, 0, 6.2832); cx.clip();
      cx.drawImage(inner, ir[0], ir[1], ir[2], ir[3]); cx.restore();
      const k = ramp(p, p1 - 0.03, p1); if (k > 0) { cx.globalAlpha = k; cx.drawImage(inner, ir[0], ir[1], ir[2], ir[3]); cx.globalAlpha = 1; }
    }
    const P = pics;
    // 1 · dehors : le jet arrive vers vous, texte géant derrière lui
    let al = fade(-0.2, 0.105);
    if (al > 0 && P.approche2.ok && P.jA.ok) {
      const t = clamp((p + 0.02) / 0.13), z = lerp(1.0, port ? 1.6 : 1.4, ease(t));
      const r = cover(P.approche2, z, 0.5, 0.52, vw / 2, vh * (port ? 0.55 : 0.58));
      cx.globalAlpha = al; cx.drawImage(P.approche2, r[0], r[1], r[2], r[3]);
      const size = Math.min(vw * (port ? 0.3 : 0.2), 320);
      giantText('JETBROKER', vh * lerp(port ? 0.56 : 0.6, port ? 0.5 : 0.5, t), al * 0.94, size, '#fff');
      const bx = 84 / 2000, by = 614 / 1600, bw = 1801 / 2000, bh = 472 / 1600;
      cx.globalAlpha = al; cx.drawImage(P.jA, r[0] + bx * r[2], r[1] + by * r[3], bw * r[2], bh * r[3]);
    }
    // 2 · page blanche : le jet traverse l'écran, l'écho du mot derrière
    al = fade(0.105, 0.215);
    if (al > 0 && P.jG.ok) {
      const t = clamp((p - 0.08) / 0.15);
      cx.globalAlpha = al; cx.fillStyle = '#f3f4f5'; cx.fillRect(0, 0, vw, vh);
      const size = Math.min(vw * (port ? 0.26 : 0.17), 300), off = lerp(0.25, -0.25, t) * vw;
      for (let i = 0; i < 4; i++) {
        cx.save(); cx.translate(off * (1 + i * 0.25), 0);
        giantText('OFF-MARKET', vh * (port ? 0.2 : 0.74) + i * size * 0.16, al * (i ? 0.25 / i : 0.9), size, '#1c1f23', i > 0);
        cx.restore();
      }
      const jw = vw * (port ? 1.1 : 0.62), jh = jw * P.jG.naturalHeight / P.jG.naturalWidth;
      const jx = lerp(vw * 1.05, port ? -vw * 0.05 : vw * 0.36, ease(clamp(t * 1.25))), jy = vh * (port ? 0.33 : 0.56) - jh / 2;
      cx.save(); cx.globalAlpha = al * 0.18; cx.filter = 'blur(14px)'; cx.drawImage(P.jG, jx + 30, jy + jh * 0.55, jw, jh * 0.45); cx.restore();
      cx.globalAlpha = al; cx.drawImage(P.jG, jx, jy, jw, jh);
    }
    // 3 · au sol, on s'approche d'un hublot… et on entre dans la cabine
    al = fade(0.215, 0.34);
    if (al > 0 && P.gulf.ok && P.cabine.ok) { cx.globalAlpha = al; portal(P.gulf, 0.5675, 0.635, 0.011, 0.02, P.cabine, 0.215, 0.34, 5.5, 1.3); }
    // 4–5 · cabines (plans photo)
    // 6 · PPI dans la cabine, puis sortie par le hublot vers le couchant
    al = fade(0.585, 0.84);
    if (al > 0 && P.cuir.ok && P.brume.ok) { cx.globalAlpha = al; portal(P.cuir, 0.765, 0.45, 0.082, 0.15, P.brume, 0.62, 0.84, 4.2, 1.15); }
    SHOTS.forEach((sh) => {
      if (!sh.im.ok || p < sh.a - XF || p > sh.b + XF) return;
      const a2 = fade(sh.a, sh.b);
      const t = clamp((p - sh.a) / (sh.b - sh.a));
      const z = lerp(sh.z0, sh.z1, ease(t)), r = cover(sh.im, z, sh.fx + sh.dx * (t - 0.5), sh.fy, vw / 2, vh / 2);
      cx.globalAlpha = Math.min(1, a2); cx.drawImage(sh.im, r[0], r[1], r[2], r[3]);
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
    // palettes
    if (!flapped && p > 0.23 && p < 0.33) { flapped = true; flaps.forEach((f) => flap(f, f.dataset.flap)); }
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
