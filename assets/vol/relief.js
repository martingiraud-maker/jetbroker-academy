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
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return;
  d.body.prepend(cv);
  // l'ouverture devient une piste : on fait défiler, l'avion accélère et décolle (voir scenes.css)
  d.documentElement.classList.add('run');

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
  precision highp float; precision mediump sampler2DArray; in vec2 uv; in float zz; uniform sampler2D ct; uniform sampler2DArray ta; uniform vec3 L; uniform float UA; uniform float A; out vec4 o;
  void main(){ vec3 c = UA > .5 ? mix(texture(ta, vec3(uv, L.x)).rgb, texture(ta, vec3(uv, L.y)).rgb, L.z) : texture(ct, uv).rgb; vec2 e = uv - .5; c *= 1. - .28 * dot(e, e);
    o = vec4(c, A); }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
  gl.useProgram(pr);
  const U = {}; ['zt', 'ct', 'ta', 'L', 'UA', 'M', 'sz', 'K', 'A'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
  gl.uniform1i(U.ct, 0); gl.uniform1i(U.zt, 1); gl.uniform1i(U.ta, 2);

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

  /* ---------- vidéos image par image, pilotées par le défilement ----------
     Le décollage et les scènes filmées (acheteur, contrat, vente, ciel) sont découpés en images,
     rangées une fois pour toutes dans la carte graphique. Pendant le défilement on ne fait que choisir
     l'image (et la fondre avec la suivante) : rien n'est envoyé, rien ne saccade.
     Seules la scène en cours et ses voisines restent en mémoire. */
  const CLIP = { decollage: ['decol', 62], acheteur: ['acheteur', 40], offre: ['offre', 40], contrat: ['contrat', 40], vente: ['vente', 40], ciel: ['ciel', 40] };
  const seqs = {};
  const flat = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, flat); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
  function seq(i) {
    const c = CLIP[names[i]]; if (!c) return null;
    const key = i + SET; if (seqs[key]) return seqs[key];
    const N = c[1], dir = `assets/vol/s/${c[0]}-${SET}/`, set = SET;
    const o = seqs[key] = { N, ta: gl.createTexture(), n: 0, got: new Array(N).fill(false), w: 0, ar: SET === 'm' ? 9 / 16 : 16 / 9, dead: false };
    // le décollage garde sa carte de profondeur (le décor ne bouge pas) ; les scènes filmées restent planes
    if (i === 0) { o.zok = false; o.z = texOf(dir + 'z.jpg', () => { o.zok = true; need = 1; }); } else { o.zok = true; o.z = flat; }
    // les images sont regroupées par planches de 8 (empilées en hauteur). Une planche est décodée hors de l'affichage
    // (createImageBitmap), puis envoyée à la carte graphique image par image, deux au plus par rafraîchissement d'écran :
    // jamais de gros envoi qui ferait sauter une image pendant le défilement.
    let q = 0; const NP = Math.ceil(N / 8);
    const got = (k, bmp) => {
      if (o.dead || SET !== set) { if (bmp.close) bmp.close(); return; }
      const cnt = Math.min(8, N - k * 8);
      if (!o.w) { o.w = bmp.width; o.h = Math.round(bmp.height / cnt); o.ar = o.w / o.h;
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, o.ta);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, o.w, o.h, N);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      for (let j = 0; j < cnt; j++) upQ.push({ o, i, bmp, k, j, last: j === cnt - 1 });
      one();
    };
    const one = () => {
      if (o.dead || q >= NP) return; const k = q++;
      const url = dir + 'p' + k + '.jpg';
      if (W.createImageBitmap && W.fetch) fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((bm) => got(k, bm)).catch(() => one());
      else { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => got(k, im)); im.onerror = () => one(); im.src = url; }
    };
    one();
    return o;
  }
  const upQ = [];
  function pump(t0) { // envoie au plus deux images de film par rafraîchissement, et jamais plus de 4 ms
    let n = 0;
    while (upQ.length && n < 2 && performance.now() - t0 < 4) {
      const u = upQ.shift(), o = u.o;
      if (o.dead) { if (u.last && u.bmp.close) u.bmp.close(); continue; }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, o.ta);
      gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, o.h); gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, u.j);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, u.k * 8 + u.j, o.w, o.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, u.bmp);
      gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
      if (u.last && u.bmp.close) u.bmp.close();
      o.got[u.k * 8 + u.j] = true; while (o.n < o.N && o.got[o.n]) o.n++;
      if (o.n && o.zok && u.i > 0) scenes[u.i].classList.add('r');
      n++; need = 1;
    }
    // la scène en cours passe avant les autres
  }
  function keep(list) { // libère la mémoire des vidéos trop loin de l'écran
    for (const k in seqs) if (!list.includes(k)) { seqs[k].dead = true; gl.deleteTexture(seqs[k].ta); delete seqs[k]; }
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
    dpr = Math.min(W.devicePixelRatio || 1, port() ? 1.5 : 2); vw = cv.clientWidth; vh = cv.clientHeight; // les images de film font 540 px de large : au-delà de 1,5, la carte graphique travaille pour rien
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); gl.viewport(0, 0, cv.width, cv.height); need = 1;
  }

  /* ---------- dessin d'une scène ---------- */
  const FOV = 0.62;
  function draw(i, u, a, t) {
    let o;
    let T = null;
    if (CLIP[names[i]]) {
      T = seq(i); if (!T.n || !T.zok) return false;
      // le décollage avance avec la piste ; une scène filmée se déroule de son arrivée à son départ
      const pr = i === 0 ? P : clamp((u + 0.6) / 1.3);
      const fi = Math.min(pr * (T.N - 1), T.n - 1), f0 = Math.floor(fi);
      gl.uniform3f(U.L, f0, Math.min(f0 + 1, T.n - 1), fi - f0); gl.uniform1f(U.UA, 1);
      o = { c: null, z: T.z, ar: T.ar };
    } else { o = load(i); if (!o || o.ok < 2) return false; gl.uniform1f(U.UA, 0); }
    const va = vw / vh, ar = o.ar;
    // plan à distance 1 qui couvre l'écran, avec une marge pour bouger la caméra
    const hh = 2 * Math.tan(FOV / 2) * 1.0, cov = Math.max(1, (va * hh) / (ar * hh));
    const sy = hh * cov * 1.12, sx = sy * ar;
    // trajet de la caméra : elle arrive, glisse sur le côté, puis plonge vers la scène suivante
    const k = clamp((u + 0.75) / 1.5), dive = sm(clamp((u - 0.25) / 0.5));
    const idle = RM ? 0 : 1;
    // pendant le décollage, la caméra s'avance doucement vers la piste et lève les yeux avec l'avion
    const run = i === 0 ? sm(P) : 0;
    const ez = 1.04 - 0.08 * k - 0.30 * dive - 0.10 * run;
    // marge disponible sur les côtés à cette distance : la caméra ne montre jamais le bord de la photo
    const mx = Math.max(0, sx / 2 - Math.tan(FOV / 2) * ez * va), my = Math.max(0, sy / 2 - Math.tan(FOV / 2) * ez);
    const ex = mx * 0.85 * ((k - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.37) * idle) * (i % 2 ? -1 : 1);
    const ey = my * 0.85 * clamp((0.5 - k) * 0.6 + 0.35 * Math.sin(t * 0.29 + 1.3) * idle * (1 - run) + 0.8 * run, -1, 1);
    const V = look(ex, ey, ez, ex * 0.25, ey * 0.25, 0);
    const PM = persp(FOV, va, 0.05, 10);
    gl.uniformMatrix4fv(U.M, false, mul(PM, V)); gl.uniform2f(U.sz, sx, sy);
    gl.uniform1f(U.K, sy * (SET === 'm' ? 0.19 : 0.21)); gl.uniform1f(U.A, a);
    if (o.c) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.c); }
    else { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.ta); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.z);
    gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
    return true;
  }

  /* ---------- boucle ---------- */
  let cost = 0, Y = null, S = 0, P = 0, need = 1, on = false, raf = 0, last = 0;
  const target = () => -sec.getBoundingClientRect().top;
  function place(y) { // position lissée (en pixels) → avancée du décollage P et scène S
    const h = scenes[1] ? scenes[1].offsetHeight : W.innerHeight, run = Math.max(0, scenes[0].offsetHeight - h);
    P = run ? clamp(y / run) : 1; S = Math.max(0, y - run) / h;
  }
  function frame(now) {
    raf = 0; if (!on) return; const c0 = performance.now();
    const t = now / 1000, dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    const g = target(); Y = Y === null ? g : Y + (g - Y) * (1 - Math.exp(-dt * 14)); place(Y);
    const i = clamp(Math.floor(S + 0.5), 0, scenes.length - 1), u = S - i;
    // vidéos gardées en mémoire : la scène en cours, la suivante, et la précédente tant qu'on la voit encore
    const want = [];
    for (const j of [i - 1, i, i + 1]) if (j >= 0 && j < scenes.length && CLIP[names[j]] && (j !== i - 1 || u < 0)) { seq(j); want.push(j + SET); }
    keep(want);
    pump(c0);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.11, 0.12, 0.14, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    // fondu entre la scène qui part et celle qui arrive, pendant que la précédente plonge
    const f = sm(clamp((u + 0.45) / 0.3));
    let ok;
    // pendant l'ouverture (vidéo), la cabine attend déjà derrière, prête quand on fait défiler
    // juste après le décollage : la cabine apparaît tôt et lentement, pendant que la caméra file vers le ciel
    if (S < 1 && scenes.length > 1) { ok = draw(0, S, 1, t); if (S > 0.08) draw(1, S - 1, sm(clamp((S - 0.08) / 0.5)), t); }
    else if (u < -0.15 && i > 0) { ok = draw(i - 1, u + 1, 1, t); draw(i, u, f, t); }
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
  let q = 1; const next = () => { while (q < names.length && CLIP[names[q]]) q++; if (q >= names.length) return; load(q++); setTimeout(next, 120); };
  next();
  seq(0);
  W.__relief = { get S() { return S; }, get P() { return P; }, get ms() { return cost; }, get n() { return seqs['0' + SET] ? seqs['0' + SET].n : 0; }, get mem() { return Object.keys(seqs); } };
})();
