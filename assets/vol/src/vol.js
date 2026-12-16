/* JetBroker Academy · « Vol » : page d'accueil en 3D pilotée par le défilement */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildJet } from './jet.js';
import LAND from './land.json';

const d = document, W = window;
const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FILM = /[?&]film\b/.test(location.search); // capture image par image
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const win = (p, a, b, c, e) => clamp((p - a) / (b - a)) * (1 - clamp((p - c) / (e - c))); // fondu entrée/sortie
const ramp = (p, a, b) => ease(clamp((p - a) / (b - a)));

/* ---------- progression d'une section « épinglée » ---------- */
function progress(el) {
  const r = el.getBoundingClientRect(), h = el.offsetHeight - W.innerHeight;
  return clamp(-r.top / Math.max(1, h));
}

/* =========================================================
   1. LE VOL (WebGL)
   ========================================================= */
const vol = d.getElementById('vol');
if (vol) initVol(vol);

function initVol(sec) {
  const stage = sec.querySelector('.vol-stage');
  const canvas = sec.querySelector('canvas');
  const $ = (s) => sec.querySelector(s), $$ = (s) => [...sec.querySelectorAll(s)];
  const chapters = $$('[data-ch]');
  const bg = $('.vol-sky'), giantL = $('.giant .l'), giantR = $('.giant .r');
  const strikes = $$('.vol-strike s');
  const labels = $$('.lbl');
  const board = $('.board');
  let gl = null;
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { gl = null; }
  if (!gl || !gl.getContext()) { sec.classList.add('nogl'); gl = null; }

  let scene, cam, J, clip, globe;
  if (gl) {
    gl.setPixelRatio(Math.min(W.devicePixelRatio || 1, 1.75));
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.95;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.localClippingEnabled = true;
    scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.95;
    const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(6, 12, 8); scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xcfdff2, 0xf4f1ea, 0.7));
    cam = new THREE.PerspectiveCamera(30, 1, 2, 400);
    clip = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 60), new THREE.Plane(new THREE.Vector3(1, 0, 0), -6.6), new THREE.Plane(new THREE.Vector3(-1, 0, 0), -5.0)];
    J = buildJet({ clip });
    scene.add(J.jet);
    globe = makeGlobe(scene);
  }

  /* ---------- images clés de la caméra ---------- */
  // [p, camX, camY, camZ, lookX, lookY, lookZ, roll]
  function keys(asp) {
    const m = asp < 0.9; // téléphone
    const f = m ? 1.95 : asp < 1.25 ? 1.4 : 1;
    return [
      [0.00, 40 * (m ? 1.55 : 1), m ? 3.2 : 3.4, m ? 5 : 9, 0, m ? 2.2 : 3.4, 0, -0.07],
      [0.13, 17 * f, 1.6, 11 * f, 0, 0.6, 0, -0.2],
      [0.25, -1, 0.4, 40 * f, m ? 0 : -4.8, m ? -4.6 : 0.4, 0, 0],
      [0.36, -1, 0.9, 40 * f, m ? 0 : -4.8, m ? -4.6 : 0.4, 0, 0],
      [0.47, -1, 40 * f * 0.85, 16 * f * 0.85, m ? 0 : -7.4, m ? -9 : -1.2, 0, 0],
      [0.62, 0.5, 42 * f * 0.85, 9 * f * 0.85, m ? 0 : -7.4, m ? -9 : -1.2, 0, 0],
      [0.74, 0, 3, 50 * (m ? 1.9 : 1), m ? 0 : -7.5, m ? -7.5 : 0, 0, 0],
      [1.00, 0, 1, 47 * (m ? 1.9 : 1), m ? 0 : -7.5, m ? -7.5 : 0, 0, 0],
    ];
  }
  function camAt(p, K) {
    let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], t = ease(clamp((p - a[0]) / (b[0] - a[0])));
    const o = []; for (let k = 1; k < a.length; k++) o.push(lerp(a[k], b[k], t));
    return o;
  }

  let vw = 0, vh = 0, K = null;
  function size() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    if (gl) { gl.setSize(vw, vh, false); cam.aspect = vw / vh; cam.updateProjectionMatrix(); }
    K = keys(vw / vh);
  }
  size(); W.addEventListener('resize', size);

  /* ---------- tableau des départs ---------- */
  const DEST = ['GENÈVE', 'LONDRES', 'NEW YORK', 'SÃO PAULO', 'SINGAPOUR', 'MONACO', 'MIAMI', 'HONG KONG', 'PARIS', 'LOS ANGELES', 'LAGOS', 'MEXICO'];
  const flapRows = board ? [...board.querySelectorAll('[data-flap]')] : [];
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÃÈÉ0123456789 ';
  function flap(el, txt) {
    const n = Math.max(+el.dataset.len || txt.length, txt.length);
    txt = txt.padEnd(n, ' ');
    if (!el.children.length || el.children.length !== n) { el.innerHTML = ''; for (let i = 0; i < n; i++) { const c = d.createElement('i'); c.textContent = ' '; el.appendChild(c); } }
    [...el.children].forEach((c, i) => {
      const target = txt[i]; let k = RM ? 0 : 6 + i * 2;
      const step = () => { if (k-- <= 0) { c.textContent = target; c.classList.remove('f'); return; } c.textContent = AL[(Math.random() * AL.length) | 0]; c.classList.add('f'); setTimeout(step, 38); };
      step();
    });
  }
  let boardOn = false, boardTimer = 0, destI = 0;
  function boardStart() {
    if (boardOn || !board) return; boardOn = true;
    flapRows.forEach((r) => flap(r, r.dataset.flap));
    boardTimer = setInterval(() => { const r = flapRows[0]; if (r) { destI = (destI + 1) % DEST.length; flap(r, DEST[destI]); } }, 2600);
  }
  function boardStop() { if (!boardOn) return; boardOn = false; clearInterval(boardTimer); }

  /* ---------- boucle ---------- */
  let p = 0, pt = 0, t0 = performance.now(), visible = true;
  const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) loop(); }, { rootMargin: '200px' });
  io.observe(sec);
  const tmp = new THREE.Vector3();

  function frame(now) {
    pt = progress(sec);
    p = RM || FILM ? pt : lerp(p, pt, 0.11);
    if (Math.abs(p - pt) < 0.0004) p = pt;
    const t = FILM && W.__t != null ? W.__t : (now - t0) / 1000;

    // calques DOM
    chapters.forEach((c) => {
      const [a, b, cc, e] = c.dataset.ch.split(',').map(Number);
      const o = win(p, a, b, cc, e);
      c.style.opacity = o.toFixed(3);
      c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      c.style.transform = `translate3d(0,${((1 - o) * (p < (a + e) / 2 ? 26 : -26)).toFixed(1)}px,0)`;
    });
    if (bg) { const o = 1 - ramp(p, 0.1, 0.2); bg.style.opacity = o.toFixed(3); bg.style.transform = `scale(${(1.04 + p * 0.5).toFixed(4)})`; stage.style.setProperty('--veil', o.toFixed(3)); }
    if (giantL) {
      const k = ramp(p, 0, 0.16);
      giantL.style.transform = `translate3d(${(-k * 38).toFixed(2)}vw,0,0)`;
      giantR.style.transform = `translate3d(${(k * 38).toFixed(2)}vw,0,0)`;
      giantL.parentNode.style.opacity = (1 - ramp(p, 0.08, 0.17)).toFixed(3);
    }
    strikes.forEach((s, i) => s.style.setProperty('--k', ramp(p, 0.215 + i * 0.022, 0.235 + i * 0.022).toFixed(3)));
    d.body.classList.toggle('vol-top', p < 0.09);
    if (p > 0.7 && p < 1.02) boardStart(); else boardStop();

    if (gl) {
      const c = camAt(p, K);
      cam.position.set(c[0], c[1], c[2]);
      cam.lookAt(c[3], c[4], c[5]);
      // le jet
      const fly = ramp(p, 0.63, 0.74);
      const bob = RM ? 0 : Math.sin(t * 0.9) * 0.12 * (1 - ramp(p, 0.3, 0.42));
      J.jet.position.set(fly * 46, bob + fly * fly * 16, -fly * 30);
      J.jet.rotation.set(c[6] + (RM ? 0 : Math.sin(t * 0.6) * 0.025) * (1 - ramp(p, 0.3, 0.42)) - fly * 0.5, fly * 0.55, fly * 0.18);
      J.jet.visible = fly < 0.995;
      // découpe
      const cut = ramp(p, 0.42, 0.52) * (1 - ramp(p, 0.62, 0.68));
      clip[0].constant = lerp(3.0, 0.22, cut);
      J.cab.visible = cut > 0.001;
      // nuages
      // globe
      const g = ramp(p, 0.66, 0.78);
      globe.group.visible = g > 0.001;
      globe.group.scale.setScalar(lerp(0.55, 1, g));
      globe.group.position.y = lerp(-14, 0, g);
      globe.fade(g);
      globe.group.rotation.y = globe.baseY - (p - 0.78) * 0.7 + (RM ? 0 : Math.sin(t * 0.15) * 0.04);
      const arcK = ramp(p, 0.78, 0.97);
      globe.arcs.forEach((a, i) => {
        const k = clamp(arcK * globe.arcs.length - i * 0.55);
        a.geometry.setDrawRange(0, Math.floor(a.geometry.index.count * ease(clamp(k)) / 6) * 6);
        a.visible = k > 0;
        const m = globe.marks[i]; m.visible = k > 0.98; if (m.visible && !RM) { const s = 1 + ((t * 0.8 + i * 0.3) % 1) * 1.6; m.scale.setScalar(s); m.material.opacity = 0.9 * (1 - ((t * 0.8 + i * 0.3) % 1)); }
      });
      gl.render(scene, cam);

      // légendes 3D projetées
      const lp = win(p, 0.5, 0.53, 0.6, 0.63);
      labels.forEach((el, i) => {
        const a = J.anchors[el.dataset.a]; if (!a) return;
        tmp.copy(a); J.jet.localToWorld(tmp); tmp.project(cam);
        const x = (tmp.x * 0.5 + 0.5) * vw, y = (-tmp.y * 0.5 + 0.5) * vh;
        const o = clamp(lp * 1.6 - i * 0.12);
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      });
      // villes
      globe.cities.forEach((cty) => {
        if (!cty.el) return;
        tmp.copy(cty.v); globe.group.localToWorld(tmp);
        const facing = tmp.clone().sub(globe.group.position).normalize().dot(cam.position.clone().sub(tmp).normalize());
        tmp.project(cam);
        const x = (tmp.x * 0.5 + 0.5) * vw, y = (-tmp.y * 0.5 + 0.5) * vh;
        const o = clamp(g * 1.2 - 0.2) * clamp(facing * 4) * (cty.lis ? 1 : clamp(arcK * 6 - cty.i * 0.5));
        cty.el.style.opacity = o.toFixed(3);
        cty.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      });
    }
  }
  let raf = 0;
  function loop() {
    if (raf) return;
    const tick = (now) => { raf = 0; frame(now); if (visible) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  frame(performance.now()); loop();
  if (FILM) W.__frame = () => frame(performance.now());

  /* ---------- globe pointillé + routes ---------- */
  function makeGlobe(sc) {
    const GR = 9, group = new THREE.Group(); sc.add(group);
    const ll = (lat, lon, r = GR) => {
      const ph = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180;
      return new THREE.Vector3(-r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
    };
    const core = new THREE.Mesh(new THREE.SphereGeometry(GR * 0.992, 96, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, transparent: true }));
    core.renderOrder = -1; group.add(core);
    // points des terres
    const cv = d.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.fill();
    const dotTex = new THREE.CanvasTexture(cv);
    const pos = new Float32Array(LAND.length / 2 * 3);
    for (let i = 0; i < LAND.length; i += 2) { const v = ll(LAND[i], LAND[i + 1], GR * 1.002); pos.set([v.x, v.y, v.z], i / 2 * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: 0x1c1f23, size: 0.16, map: dotTex, alphaTest: 0.4, transparent: true, sizeAttenuation: true });
    group.add(new THREE.Points(pg, pm));
    // méridiens fins
    const lineM = new THREE.LineBasicMaterial({ color: 0xc9ccd0, transparent: true, opacity: 0.5 });
    for (let lat = -60; lat <= 60; lat += 30) {
      const pts = []; for (let lo = -180; lo <= 180; lo += 4) pts.push(ll(lat, lo, GR * 1.001));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineM));
    }
    // villes et routes depuis Lisboa
    const LIS = { n: 'LISBOA', c: 'LIS', lat: 38.72, lon: -9.14 };
    const CITIES = [
      { n: 'GENÈVE', c: 'GVA', lat: 46.2, lon: 6.14 }, { n: 'LONDRES', c: 'LTN', lat: 51.87, lon: -0.37 },
      { n: 'NEW YORK', c: 'TEB', lat: 40.85, lon: -74.06 }, { n: 'SÃO PAULO', c: 'GRU', lat: -23.43, lon: -46.47 },
      { n: 'MIAMI', c: 'OPF', lat: 25.9, lon: -80.28 }, { n: 'LAGOS', c: 'LOS', lat: 6.58, lon: 3.32 },
      { n: 'JOHANNESBURG', c: 'HLA', lat: -25.94, lon: 27.93 }, { n: 'LOS ANGELES', c: 'VNY', lat: 34.21, lon: -118.49 },
    ];
    const arcM = new THREE.MeshBasicMaterial({ color: 0x1c1f23, transparent: true });
    const a0 = ll(LIS.lat, LIS.lon).normalize();
    const arcsOut = [], marks = [];
    const ringG = new THREE.RingGeometry(0.14, 0.19, 40);
    CITIES.forEach((cty) => {
      const b = ll(cty.lat, cty.lon).normalize();
      const ang = a0.angleTo(b), pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64, v = new THREE.Vector3().copy(a0).lerp(b, t).normalize();
        // slerp exact
        const s = Math.sin(ang), w1 = Math.sin((1 - t) * ang) / s, w2 = Math.sin(t * ang) / s;
        v.set(a0.x * w1 + b.x * w2, a0.y * w1 + b.y * w2, a0.z * w1 + b.z * w2);
        pts.push(v.multiplyScalar(GR * (1.004 + Math.sin(Math.PI * t) * (0.04 + Math.min(ang, 1.0) * 0.1))));
      }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.035, 6, false);
      const m = new THREE.Mesh(tg, arcM); m.userData.n = 96; group.add(m); arcsOut.push(m);
      const mk = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0x1c1f23, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mk.position.copy(ll(cty.lat, cty.lon, GR * 1.006)); mk.lookAt(mk.position.clone().multiplyScalar(2)); mk.visible = false;
      group.add(mk); marks.push(mk);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), arcM); dot.position.copy(ll(cty.lat, cty.lon, GR * 1.005)); dot.lookAt(dot.position.clone().multiplyScalar(2)); group.add(dot);
    });
    const lisDot = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), arcM); lisDot.position.copy(ll(LIS.lat, LIS.lon, GR * 1.006)); lisDot.lookAt(lisDot.position.clone().multiplyScalar(2)); group.add(lisDot);
    // étiquettes DOM
    const host = sec.querySelector('.cities');
    const cities = [LIS, ...CITIES].map((c, i) => {
      let el = null;
      if (host) { el = d.createElement('span'); el.className = 'cty' + (i === 0 ? ' lis' : ''); el.innerHTML = `<b>${c.c}</b>${c.n}`; host.appendChild(el); }
      return { el, v: ll(c.lat, c.lon, GR * 1.01), lis: i === 0, i: i - 1 };
    });
    // orientation : Lisboa face caméra, légèrement au-dessus
    const lv = ll(LIS.lat, LIS.lon), baseY = Math.atan2(lv.z, lv.x) - Math.PI / 2 + 0.05;
    group.rotation.x = 0.42;
    const fade = (g) => { core.material.opacity = g; core.material.transparent = g < 0.999; core.material.depthWrite = true; pm.opacity = g; lineM.opacity = 0.5 * g; arcM.opacity = g; };
    return { group, arcs: arcsOut, marks, cities, baseY, fade };
  }
}

/* =========================================================
   2. LA ROUTE (LOI · APA · PPI · Closing), section épinglée
   ========================================================= */
const route = d.getElementById('route');
if (route) {
  const steps = [...route.querySelectorAll('.rt-step')], dots = [...route.querySelectorAll('.rt-rail li')];
  const plane = route.querySelector('.rt-plane'), fill = route.querySelector('.rt-fill');
  let last = -1;
  const upd = () => {
    const p = progress(route), n = steps.length, k = clamp(p * 1.08 - 0.02);
    const i = Math.min(n - 1, Math.floor(k * n));
    if (i !== last) { steps.forEach((s, j) => s.classList.toggle('on', j === i)); last = i; }
    dots.forEach((dd, j) => dd.classList.toggle('lit', j <= i));
    const pos = clamp(k);
    if (fill) fill.style.transform = `scaleX(${pos.toFixed(4)})`;
    if (plane) plane.style.left = (pos * 100).toFixed(3) + '%';
  };
  W.addEventListener('scroll', upd, { passive: true }); W.addEventListener('resize', upd); upd();
}

/* =========================================================
   3. ÉCHO final + zooms de photos au défilement
   ========================================================= */
const echo = d.querySelector('.echo');
const zooms = [...d.querySelectorAll('.zoom img')];
function deco() {
  const vh = W.innerHeight;
  if (echo) {
    const r = echo.getBoundingClientRect(), k = clamp(1 - (r.top + r.height / 2) / (vh * 1.1));
    echo.style.setProperty('--s', (RM ? 0.5 : k).toFixed(3));
  }
  zooms.forEach((im) => {
    const r = im.parentNode.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const k = clamp(1 - (r.top + r.height) / (vh + r.height));
    im.style.transform = `scale(${(1.18 - k * 0.18).toFixed(4)})`;
  });
}
if (!RM) { W.addEventListener('scroll', deco, { passive: true }); }
W.addEventListener('resize', deco); deco();

/* apparitions */
const rv = [...d.querySelectorAll('.up-in')];
if ('IntersectionObserver' in W) {
  const io2 = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io2.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  rv.forEach((el) => io2.observe(el));
} else rv.forEach((el) => el.classList.add('in'));
