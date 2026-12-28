/* JetBroker Academy · « Le vol » en relief.
   Chaque photo devient un décor en 3D grâce à sa carte de profondeur (assets/vol/s/<scène>-z.jpg) :
   un maillage déformé par la profondeur, filmé par une caméra qui avance dans la scène au défilement
   et plonge vers la suivante. Tout est dessiné par la carte graphique (WebGL 2).
   Sans WebGL 2, la page garde les photos et les animations CSS de scenes.css. */
(function () {
  const d = document, W = window;
  const sec = d.getElementById('vol'); if (!sec) return;
  const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = d.createElement('canvas'); cv.className = 'relief'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return;
  d.body.prepend(cv);

  const scenes = [...sec.querySelectorAll('.sc')];
  const names = scenes.map((sc) => { const im = sc.querySelector('img'); return im ? im.getAttribute('src').replace(/^.*\/|-d\.jpg$/g, '') : ''; });
  const port = () => W.innerWidth / W.innerHeight < 0.9;
  let SET = port() ? 'm' : 'd';

  /* ---------- shaders ---------- */
  const VS = `#version 300 es
  in vec2 p; uniform sampler2D zt; uniform mat4 M; uniform vec2 sz; uniform float K;
  out vec2 uv; out float zz;
  void main(){ uv = p; float z = texture(zt, p).r; zz = z;
    vec3 q = vec3((p.x - .5) * sz.x, (.5 - p.y) * sz.y, (z - .5) * K);
    gl_Position = M * vec4(q, 1.); }`;
  const FS = `#version 300 es
  precision highp float; in vec2 uv; in float zz; uniform sampler2D ct; uniform float A; out vec4 o;
  void main(){ vec3 c = texture(ct, uv).rgb; vec2 e = uv - .5; c *= 1. - .28 * dot(e, e);
    o = vec4(c, A); }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
  gl.useProgram(pr);
  const U = {}; ['zt', 'ct', 'M', 'sz', 'K', 'A'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
  gl.uniform1i(U.ct, 0); gl.uniform1i(U.zt, 1);

  /* ---------- maillage : une grille fine, déformée par la profondeur ---------- */
  function grid(nx, ny) {
    const v = new Float32Array((nx + 1) * (ny + 1) * 2); let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { v[k++] = i / nx; v[k++] = j / ny; }
    const ix = new Uint32Array(nx * ny * 6); k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; ix.set([a, c, b, b, c, e], k); k += 6; }
    return { v, ix };
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(), ib = gl.createBuffer(); let nIdx = 0;
  function mesh() {
    const g = SET === 'm' ? grid(120, 210) : grid(210, 120);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, g.v, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.ix, gl.STATIC_DRAW); nIdx = g.ix.length;
  }
  mesh();

  /* ---------- images ---------- */
  const tex = {};
  function texOf(src, cb) {
    const t = gl.createTexture(), im = new Image(); im.decoding = 'async';
    const up = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); cb(im); };
    // l'image est décodée hors du fil principal avant d'être envoyée à la carte graphique
    im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(up); };
    im.src = src; return t;
  }
  function load(i) {
    if (i < 0 || i >= names.length) return null;
    const key = names[i] + '-' + SET; if (tex[key]) return tex[key];
    const o = tex[key] = { ok: 0, ar: SET === 'm' ? 9 / 16 : 16 / 9 };
    // la photo de la scène reste affichée tant que son relief n'est pas prêt
    const done = () => { if (++o.ok === 2 && SET === key.slice(-1)) scenes[i].classList.add('r'); need = 1; };
    o.c = texOf(`assets/vol/s/${key}.jpg`, (im) => { o.ar = im.naturalWidth / im.naturalHeight; done(); });
    o.z = texOf(`assets/vol/s/${key}-z.jpg`, done);
    return o;
  }

  /* ---------- ouverture : la vidéo du décollage devient une texture ---------- */
  const hv = sec.querySelector('.hero-v');
  const vt = gl.createTexture(), flat = gl.createTexture();
  [vt, flat].forEach((x) => { gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); });
  gl.bindTexture(gl.TEXTURE_2D, flat); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
  let vNew = true, vOk = false;
  if (hv && hv.requestVideoFrameCallback) { const cb = () => { vNew = true; hv.requestVideoFrameCallback(cb); }; hv.requestVideoFrameCallback(cb); }
  function videoTex() { // envoie l'image courante de la vidéo seulement quand elle a changé
    if (!hv || hv.readyState < 2 || !hv.videoWidth) return vOk;
    if (vNew || !hv.requestVideoFrameCallback) {
      gl.bindTexture(gl.TEXTURE_2D, vt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, hv); vOk = true; } catch (e) { return false; }
      vNew = false;
    }
    return vOk;
  }

  /* ---------- petites maths de caméra ---------- */
  const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; };
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const look = (ex, ey, ez, tx, ty, tz) => { // caméra en (ex,ey,ez) qui regarde (tx,ty,tz)
    let zx = ex - tx, zy = ey - ty, zz = ez - tz; const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
    let xx = zz, xy = 0, xz = -zx; const xl = Math.hypot(xx, xz) || 1; xx /= xl; xz /= xl;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * ex + xy * ey + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1];
  };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const sm = (t) => t * t * (3 - 2 * t);

  /* ---------- taille ---------- */
  let vw = 0, vh = 0, dpr = 1;
  function size() {
    const s = port() ? 'm' : 'd'; if (s !== SET) { SET = s; mesh(); }
    dpr = Math.min(W.devicePixelRatio || 1, 2); vw = cv.clientWidth; vh = cv.clientHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); gl.viewport(0, 0, cv.width, cv.height); need = 1;
  }

  /* ---------- dessin d'une scène ---------- */
  const FOV = 0.62;
  function draw(i, u, a, t) {
    let o;
    if (i === 0) { if (!videoTex()) return false; o = { c: vt, z: flat, ar: hv.videoWidth / hv.videoHeight }; }
    else { o = load(i); if (!o || o.ok < 2) return false; }
    const va = vw / vh, ar = o.ar;
    // plan à distance 1 qui couvre l'écran, avec une marge pour bouger la caméra
    const hh = 2 * Math.tan(FOV / 2) * 1.0, cov = Math.max(1, (va * hh) / (ar * hh));
    const sy = hh * cov * 1.12, sx = sy * ar;
    // trajet de la caméra : elle arrive, glisse sur le côté, puis plonge vers la scène suivante
    const k = clamp((u + 0.75) / 1.5), dive = sm(clamp((u - 0.25) / 0.5));
    const idle = RM ? 0 : 1;
    const ez = 1.04 - 0.08 * k - 0.30 * dive;
    // marge disponible sur les côtés à cette distance : la caméra ne montre jamais le bord de la photo
    const mx = Math.max(0, sx / 2 - Math.tan(FOV / 2) * ez * va), my = Math.max(0, sy / 2 - Math.tan(FOV / 2) * ez);
    const ex = mx * 0.85 * ((k - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.37) * idle) * (i % 2 ? -1 : 1);
    const ey = my * 0.85 * ((0.5 - k) * 0.6 + 0.35 * Math.sin(t * 0.29 + 1.3) * idle);
    const V = look(ex, ey, ez, ex * 0.25, ey * 0.25, 0);
    const P = persp(FOV, va, 0.05, 10);
    gl.uniformMatrix4fv(U.M, false, mul(P, V)); gl.uniform2f(U.sz, sx, sy);
    gl.uniform1f(U.K, sy * (SET === 'm' ? 0.19 : 0.21)); gl.uniform1f(U.A, a);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.c);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.z);
    gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
    return true;
  }

  /* ---------- boucle ---------- */
  let cost = 0, S = null, need = 1, on = false, raf = 0, last = 0;
  const target = () => { const r = sec.getBoundingClientRect(); return -r.top / (scenes[0].offsetHeight || W.innerHeight); };
  function frame(now) {
    raf = 0; if (!on) return; const c0 = performance.now();
    const t = now / 1000, dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    const g = target(); S = S === null ? g : S + (g - S) * (1 - Math.exp(-dt * 9));
    const i = clamp(Math.floor(S + 0.5), 0, scenes.length - 1), u = S - i;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.11, 0.12, 0.14, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    // fondu entre la scène qui part et celle qui arrive, pendant que la précédente plonge
    const f = sm(clamp((u + 0.45) / 0.3));
    let ok;
    // pendant l'ouverture (vidéo), la cabine attend déjà derrière, prête quand on fait défiler
    if (u < -0.15 && i > 0) { ok = draw(i - 1, u + 1, 1, t); draw(i, u, f, t); }
    else ok = draw(i, u, 1, t) || (i > 0 && draw(i - 1, u + 1, 1, t));
    // les photos restent affichées tant que le relief n'a pas dessiné sa première image
    if (ok && !d.documentElement.classList.contains('gl')) d.documentElement.classList.add('gl');
    cost = performance.now() - c0;
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && on) { last = 0; raf = requestAnimationFrame(frame); } }
  new IntersectionObserver((e) => { on = e[0].isIntersecting; cv.classList.toggle('on', on); if (on) start(); }, { rootMargin: '100px 0px' }).observe(sec);
  let rt = 0; W.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 120); });
  d.addEventListener('visibilitychange', () => { if (!d.hidden) start(); });
  size();
  // toutes les scènes sont chargées une à une dès l'ouverture, pour ne rien charger pendant le défilement
  let q = 1; const next = () => { if (q >= names.length) return; load(q++); setTimeout(next, 120); };
  next();
  W.__relief = { get S() { return S; }, get ms() { return cost; } };
})();
