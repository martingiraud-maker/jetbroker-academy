/* JetBroker Academy · globe des routes (canvas) et tableau des départs à palettes */
(function () {
  const d = document, W = window;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const sec = d.getElementById('monde');
  if (sec) {
    const cv = sec.querySelector('canvas'), cx = cv.getContext('2d');
    const rEl = sec.querySelector('[data-route]'), rN = sec.querySelector('[data-route-n]'), echo = sec.querySelector('.monde-echo');
    let land = null, vw = 0, vh = 0, dpr = 1, last = -1, raf = 0;
    fetch('assets/vol/land.json').then((r) => r.json()).then((a) => { land = []; for (let i = 0; i < a.length; i += 2) land.push(vec(a[i], a[i + 1])); last = -1; });
    const C = { 'Lisbonne': [-9.1, 38.7], 'Genève': [6.1, 46.2], 'New York': [-74, 40.7], 'Londres': [-0.1, 51.5], 'São Paulo': [-46.6, -23.5], 'Hong Kong': [114.2, 22.3], 'Singapour': [103.8, 1.35] };
    const R = [['Lisbonne', 'Genève', 'L\'acheteur est à Genève'], ['Londres', 'New York', 'L\'acheteur est à New York'], ['Genève', 'São Paulo', 'L\'acheteur est à São Paulo'], ['New York', 'Hong Kong', 'L\'acheteur est à Hong Kong'], ['Lisbonne', 'Singapour', 'Vendu, acheteur à Singapour']];
    function vec(lat, lon) { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]; }
    const cv3 = (c) => vec(c[1], c[0]);
    function slerp(a, b, t) { const dt = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), om = Math.acos(dt), so = Math.sin(om) || 1; const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so; return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2]; }
    function size() { dpr = Math.min(W.devicePixelRatio || 1, 2); vw = cv.clientWidth; vh = cv.clientHeight; cv.width = vw * dpr; cv.height = vh * dpr; last = -1; }
    function prog() { const r = sec.getBoundingClientRect(); return clamp(-r.top / Math.max(1, sec.offsetHeight - W.innerHeight)); }
    function draw() {
      const p = prog(); if (p === last || !land) return; last = p;
      const port = vw / vh < 0.9, Rr = port ? vw * 0.62 : Math.min(vh * 0.44, vw * 0.3);
      const gx = port ? vw * 0.5 : vw * 0.56, gy = port ? vh * 0.64 : vh * 0.54;
      const n0 = R.length, sg = clamp(p * n0 - 0.3, 0, n0 - 1), i0 = Math.floor(sg), f0 = ease(sg - i0), i1 = Math.min(n0 - 1, i0 + 1);
      const mid = (r) => { const m = slerp(cv3(C[r[0]]), cv3(C[r[1]]), 0.5); return [Math.atan2(m[1], m[0]), Math.asin(m[2])]; };
      const m0 = mid(R[i0]), m1 = mid(R[i1]); let dl = m1[0] - m0[0]; if (dl > Math.PI) dl -= 2 * Math.PI; if (dl < -Math.PI) dl += 2 * Math.PI;
      const lon0 = m0[0] + dl * f0 + 0.25, lat0 = Math.max(0.1, (m0[1] + (m1[1] - m0[1]) * f0) * 0.8);
      const cl = Math.cos(lon0), sl = Math.sin(lon0), ct = Math.cos(lat0), st = Math.sin(lat0);
      const proj = (v, h = 1) => { const x = v[0] * cl + v[1] * sl, y = -v[0] * sl + v[1] * cl, z = v[2]; /* rotation en longitude */ const X = y, Y = z * ct - x * st, Z = z * st + x * ct; return [gx + Rr * h * X, gy - Rr * h * Y, Z]; };
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh);
      // halo et disque
      const g = cx.createRadialGradient(gx - Rr * 0.3, gy - Rr * 0.35, Rr * 0.1, gx, gy, Rr * 1.08);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#eceef1'); g.addColorStop(1, 'rgba(220,224,229,0)');
      cx.fillStyle = g; cx.beginPath(); cx.arc(gx, gy, Rr * 1.08, 0, 6.2832); cx.fill();
      cx.strokeStyle = 'rgba(28,31,35,.12)'; cx.lineWidth = 1; cx.beginPath(); cx.arc(gx, gy, Rr, 0, 6.2832); cx.stroke();
      // terres en points
      const ds = Math.max(1.4, Rr / 200);
      for (const v of land) { const q = proj(v); if (q[2] <= 0) continue; cx.globalAlpha = 0.35 + 0.65 * q[2]; cx.fillStyle = '#1c1f23'; cx.fillRect(q[0] - ds / 2, q[1] - ds / 2, ds, ds); }
      cx.globalAlpha = 1;
      // routes
      const n = R.length, seg = p * n, cur = Math.min(n - 1, Math.floor(seg));
      R.forEach((r, i) => {
        const a = cv3(C[r[0]]), b = cv3(C[r[1]]);
        const k = i < cur ? 1 : i === cur ? ease(clamp((seg - i) / 0.6)) : 0; if (k <= 0) return;
        cx.lineWidth = i === cur ? 2 : 1.2; cx.strokeStyle = i === cur ? '#b8862f' : 'rgba(28,31,35,.35)';
        cx.beginPath(); let pen = false, tip = null;
        for (let s = 0; s <= 60 * k; s++) { const t = s / 60, h = 1 + 0.22 * Math.sin(Math.PI * t), q = proj(slerp(a, b, t), h); const vis = q[2] > 0 || Math.hypot(q[0] - gx, q[1] - gy) > Rr; if (vis) { pen ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]); pen = true; tip = q; } else pen = false; }
        cx.stroke();
        [a, b].forEach((v) => { const q = proj(v); if (q[2] > 0) { cx.fillStyle = '#1c1f23'; cx.beginPath(); cx.arc(q[0], q[1], 3, 0, 6.2832); cx.fill(); } });
        if (i === cur && tip && k < 1) { cx.fillStyle = '#b8862f'; cx.beginPath(); cx.arc(tip[0], tip[1], 4.5, 0, 6.2832); cx.fill(); }
      });
      if (rEl) { const r = R[cur], txt = r[0] + ' — ' + r[1]; if (rEl.textContent !== txt) { rEl.textContent = txt; rN.textContent = r[2]; } }
      if (echo) echo.style.transform = `translate3d(${((0.5 - p) * 30).toFixed(2)}vw,0,0)`;
    }
    const tick = () => { raf = 0; draw(); };
    W.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
    W.addEventListener('resize', () => { size(); tick(); });
    size(); const wait = setInterval(() => { if (land) { clearInterval(wait); last = -1; draw(); } }, 100);
    W.__mondeDraw = () => { last = -1; draw(); };
  }
  // tableau des départs
  const board = d.getElementById('departs');
  if (board) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-';
    const cells = [];
    board.querySelectorAll('[data-f]').forEach((sp) => { const t = sp.dataset.f; sp.setAttribute('aria-label', t); [...t].forEach((ch) => { const b = d.createElement('b'); if (ch === ' ') b.className = 'sp'; b.textContent = ch === ' ' ? '' : ch; b.dataset.c = ch; sp.appendChild(b); if (ch !== ' ') cells.push(b); }); });
    let done = false;
    const run = () => {
      if (done) return; done = true;
      cells.forEach((b, i) => { let n = 6 + (i % 7) + Math.floor(i / 12); const it = setInterval(() => { if (--n <= 0) { b.textContent = b.dataset.c; clearInterval(it); } else b.textContent = A[(Math.random() * A.length) | 0]; }, 55); });
    };
    if (/[?&]film\b/.test(location.search)) W.__boardRun = run;
    new IntersectionObserver((e) => { if (e[0].isIntersecting) run(); }, { threshold: 0.35 }).observe(board);
  }
})();
