/* JetBroker Academy · jet d'affaires procédural (aucun modèle tiers) */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const L = 20, R = 1.15;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* rayon et décalage vertical du fuselage, u = 0 au nez, 1 à la queue */
export function radius(u) {
  if (u < 0.19) return R * Math.pow(Math.sin((u / 0.19) * Math.PI / 2), 0.78);
  if (u < 0.6) return R;
  const k = (u - 0.6) / 0.4;
  return R * (0.1 + 0.9 * Math.pow(Math.cos(k * Math.PI / 2), 0.9));
}
export function center(u) {
  let y = 0;
  if (u < 0.19) y -= 0.22 * R * Math.pow(1 - u / 0.19, 2);
  if (u > 0.56) y += 0.62 * R * Math.pow((u - 0.56) / 0.44, 1.7);
  return y;
}
const uOf = (x) => (L / 2 - x) / L;
export const xOf = (u) => L / 2 - u * L;

function fuselageGeo(seg = 140, rad = 72, phiStart = 0, phiLen = Math.PI * 2, u0 = 0, u1 = 1, grow = 1) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const u = u0 + (u1 - u0) * (1 - Math.cos((i / seg) * Math.PI)) / 2;
    pts.push(new THREE.Vector2(Math.max(radius(u) * grow, 0.0001), L / 2 - u * L));
  }
  if (u0 === 0) pts[pts.length - 1].x = Math.max(pts[pts.length - 1].x, 0.0001);
  pts.reverse(); // queue -> nez (y croissant)
  const g = new THREE.LatheGeometry(pts, rad, phiStart, phiLen);
  g.rotateZ(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), u = uOf(x);
    p.setY(i, p.getY(i) * 1.05 + center(clamp(u, 0, 1)));
  }
  g.computeVertexNormals();
  return g;
}

/* nappe posée sur le fuselage : u entre u0(t) et u1(t), angle phi(t) */
function patch(phiA, phiB, u0f, u1f, grow = 1.004, nA = 40, nU = 16) {
  const pos = [], idx = [];
  for (let i = 0; i <= nA; i++) {
    const t = i / nA, ph = phiA + (phiB - phiA) * t, u0 = u0f(t), u1 = u1f(t);
    for (let j = 0; j <= nU; j++) {
      const u = u0 + (u1 - u0) * j / nU, r = radius(u) * grow;
      pos.push(xOf(u), -r * Math.sin(ph) * 1.05 + center(u), r * Math.cos(ph));
    }
  }
  for (let i = 0; i < nA; i++) for (let j = 0; j < nU; j++) {
    const a = i * (nU + 1) + j, b = a + 1, c = a + nU + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* profil NACA 00xx */
function airfoil(n) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const a = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const t = 5 * (0.2969 * Math.sqrt(a) - 0.126 * a - 0.3516 * a * a + 0.2843 * a ** 3 - 0.1036 * a ** 4);
    up.push([a, t]); lo.push([a, -t]);
  }
  return up.reverse().concat(lo.slice(1, -1));
}
const AF = airfoil(22);

/* surface portante : stations [{o:[x,y,z], c, th}] ; épaisseur selon dirT */
function surface(stations, dirT, cap = true) {
  const pos = [], idx = [], n = AF.length;
  for (const s of stations)
    for (const [a, t] of AF) {
      const x = s.o[0] - a * s.c, w = t * s.c * s.th / 0.2 * 1;
      pos.push(x + dirT[0] * w, s.o[1] + dirT[1] * w, s.o[2] + dirT[2] * w);
    }
  for (let j = 0; j < stations.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
  if (cap) {
    const base = (stations.length - 1) * n, ci = pos.length / 3, s = stations[stations.length - 1];
    pos.push(s.o[0] - 0.4 * s.c, s.o[1], s.o[2]);
    for (let i = 0; i < n; i++) idx.push(base + i, base + (i + 1) % n, ci);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function fixWinding(g, flip) {
  if (!flip) return g;
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  g.computeVertexNormals();
  return g;
}
function mirrorZ(g) { const m = g.clone(); m.scale(1, 1, -1); return fixWinding(m, true); }

export function buildJet(opts = {}) {
  const jet = new THREE.Group();
  const clip = opts.clip || [];
  const body = new THREE.MeshPhysicalMaterial({ color: 0xf6f6f4, roughness: 0.26, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide, clippingPlanes: clip, clipIntersection: true });
  const wingM = new THREE.MeshPhysicalMaterial({ color: 0xdcdfe2, roughness: 0.3, metalness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  const ink = new THREE.MeshPhysicalMaterial({ color: 0x1c1f23, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide, clippingPlanes: clip, clipIntersection: true });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d1117, roughness: 0.05, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.02, clippingPlanes: clip, clipIntersection: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.22, metalness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.3 });
  const inner = new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.85, side: THREE.BackSide, clippingPlanes: clip, clipIntersection: true });
  const mats = { body, wingM, ink, glass, metal, dark, inner };

  // fuselage
  const fg = fuselageGeo();
  jet.add(new THREE.Mesh(fg, body));
  const inn = new THREE.Mesh(fuselageGeo(120, 56, 0, Math.PI * 2, 0, 1, 0.975), inner);
  jet.add(inn);
  // pare-brise : trapèze enveloppant, arête supérieure plus en avant
  const T = 1.5 * Math.PI;
  const wsg = patch(T - 1.45, T + 1.45, (t) => 0.078 + 0.03 * Math.pow(Math.abs(t - 0.5) * 2, 1.5), (t) => 0.122 + 0.032 * Math.pow(Math.abs(t - 0.5) * 2, 1.2), 1.01);
  jet.add(new THREE.Mesh(wsg, glass));
  // liserés de livrée : un trait principal et un filet, chaque côté
  for (const sd of [1, -1]) {
    const base = sd > 0 ? 0 : Math.PI, k = sd > 0 ? 1 : -1;
    jet.add(new THREE.Mesh(patch(base + k * 0.14, base + k * 0.2, () => 0.15, () => 0.9, 1.007, 3, 120), ink));
    jet.add(new THREE.Mesh(patch(base + k * 0.255, base + k * 0.268, () => 0.17, () => 0.84, 1.007, 1, 120), ink));
  }
  // hublots ovales
  const win = new THREE.CircleGeometry(0.2, 32); win.scale(0.9, 1.2, 1);
  const wy = 0.28;
  for (let k = 0; k < 8; k++) {
    const x = 5.5 - k * 1.08, u = uOf(x), r = radius(u), c = center(u);
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(win, glass);
      const ang = Math.asin(wy);
      m.position.set(x, c + Math.sin(ang) * r * 1.05, s * Math.cos(ang) * r * 1.006);
      m.lookAt(x, c + Math.sin(ang) * r * 1.05 * 3, s * Math.cos(ang) * r * 3);
      jet.add(m);
    }
  }
  // porte avant (trait)
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), new THREE.MeshBasicMaterial({ color: 0xd9dadb, transparent: true, opacity: 0.0 }));
  door.visible = false; jet.add(door);

  // ailes
  const rootY = -0.5 * R, span = 8.6, sweep = Math.tan(31 * Math.PI / 180), dih = Math.tan(4 * Math.PI / 180);
  const wst = [];
  for (let i = 0; i <= 10; i++) {
    const s = i / 10, z = 0.3 + s * span;
    wst.push({ o: [2.6 - z * sweep, rootY + z * dih, z], c: 4.6 - 3.3 * s, th: 0.13 - 0.04 * s });
  }
  const wingR = surface(wst, [0, 1, 0]);
  jet.add(new THREE.Mesh(wingR, wingM), new THREE.Mesh(mirrorZ(wingR), wingM));
  // bord d'attaque métallique
  const le = surface(wst.map(s => ({ o: [s.o[0] + 0.01, s.o[1], s.o[2]], c: s.c * 0.1, th: s.th * 1.9 })), [0, 1, 0]);
  jet.add(new THREE.Mesh(le, metal), new THREE.Mesh(mirrorZ(le), metal));
  // winglets
  const tip = wst[wst.length - 1];
  const wl = [];
  for (let i = 0; i <= 6; i++) {
    const s = i / 6, ang = s * 1.35;
    wl.push({ o: [tip.o[0] - s * 0.85, tip.o[1] + Math.sin(ang) * 1.35 * s + 0.02, tip.o[2] + (1 - Math.cos(ang)) * 0.35 * s + 0.02], c: tip.c - (tip.c - 0.55) * s, th: 0.09 });
  }
  const wlg = surface(wl, [0, 0, 1]);
  jet.add(new THREE.Mesh(wlg, ink), new THREE.Mesh(mirrorZ(wlg), ink));
  // carénage voilure / fuselage
  const fair = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), body);
  fair.scale.set(3.2, 0.3, 0.9); fair.position.set(-0.2, rootY - 0.02, 0); jet.add(fair);

  // dérive en T
  const uF = 0.86, xF = xOf(uF), topF = center(uF) + radius(uF) * 1.05;
  const fin = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8, h = s * 3.3;
    fin.push({ o: [xF + 1.4 - h * Math.tan(38 * Math.PI / 180), topF - 0.35 + h, 0], c: 4.0 - 1.9 * s, th: 0.12 });
  }
  jet.add(new THREE.Mesh(surface(fin, [0, 0, 1]), body));
  const fTip = fin[fin.length - 1];
  const hs = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8, z = s * 3.4;
    hs.push({ o: [fTip.o[0] - 0.25 - z * Math.tan(30 * Math.PI / 180), fTip.o[1] - 0.06 + z * 0.03, z], c: 1.9 - 1.0 * s, th: 0.1 });
  }
  const hsg = surface(hs, [0, 1, 0]);
  jet.add(new THREE.Mesh(hsg, wingM), new THREE.Mesh(mirrorZ(hsg), wingM));
  // bande de dérive
  const finBand = surface(fin.slice(6).map(s => ({ ...s, o: [s.o[0] + 0.004, s.o[1], 0], th: 0.125 })), [0, 0, 1]);
  jet.add(new THREE.Mesh(finBand, ink));

  // réacteurs arrière
  const nac = [];
  const NL = 3.9;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    let r = 0.6 * (0.86 + 0.14 * Math.sin(Math.min(t / 0.3, 1) * Math.PI / 2)) * (t > 0.55 ? 1 - 0.35 * Math.pow((t - 0.55) / 0.45, 1.4) : 1);
    if (t < 0.03) r = 0.5 + (r - 0.5) * (t / 0.03);
    nac.push(new THREE.Vector2(r, -t * NL));
  }
  nac.reverse();
  const ng = new THREE.LatheGeometry(nac, 56); ng.rotateZ(-Math.PI / 2);
  const lip = new THREE.LatheGeometry([new THREE.Vector2(0.44, -0.12), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.56, -0.05), new THREE.Vector2(0.58, -0.16)], 56); lip.rotateZ(-Math.PI / 2);
  const fan = new THREE.CircleGeometry(0.46, 48); fan.rotateY(Math.PI / 2);
  const spin = new THREE.ConeGeometry(0.16, 0.34, 32); spin.rotateZ(-Math.PI / 2);
  const exh = new THREE.CircleGeometry(0.36, 40); exh.rotateY(-Math.PI / 2);
  const xe = -3.2, ye = 0.38, ze = R + 0.95;
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(ng, body));
    g.add(new THREE.Mesh(lip, metal));
    const f = new THREE.Mesh(fan, dark); f.position.x = -0.18; g.add(f);
    const sp = new THREE.Mesh(spin, metal); sp.position.x = -0.05; g.add(sp);
    const ex = new THREE.Mesh(exh, dark); ex.position.x = -NL + 0.02; g.add(ex);
    // bande noire sur nacelle
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.605, 0.605, 0.12, 56, 1, true), ink);
    band.rotation.z = Math.PI / 2; band.position.x = -1.1; g.add(band);
    g.position.set(xe, ye, s * ze);
    g.rotation.y = s * 0.02;
    jet.add(g);
    // mât
    const py = [];
    for (let i = 0; i <= 4; i++) { const k = i / 4; py.push({ o: [xe - 0.9, ye + 0.02, s * (R * 0.6 + k * (ze - R * 0.6 - 0.45))], c: 2.0 - 0.2 * k, th: 0.16 }); }
    const pg = surface(py, [0, 1, 0], false);
    jet.add(new THREE.Mesh(s > 0 ? pg : pg, body));
  }

  // ---------- cabine intérieure (visible à la découpe) ----------
  const cab = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: 0xd9c6a5, roughness: 0.62 });
  const leatherD = new THREE.MeshStandardMaterial({ color: 0xc8b28c, roughness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5d3f2b, roughness: 0.35, metalness: 0.05 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0xcdc6ba, roughness: 1 });
  const wall = new THREE.MeshStandardMaterial({ color: 0xf3efe8, roughness: 0.8 });
  const fy = -0.52;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.04, 1.9), carpet); floor.position.set(0.7, fy, 0); cab.add(floor);
  const seatB = new RoundedBoxGeometry(0.62, 0.34, 0.64, 3, 0.08);
  const seatK = new RoundedBoxGeometry(0.16, 0.72, 0.62, 3, 0.07);
  const arm = new RoundedBoxGeometry(0.56, 0.16, 0.09, 2, 0.04);
  function seat(x, z, face) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(seatB, leather); b.position.y = fy + 0.3; g.add(b);
    const k = new THREE.Mesh(seatK, leatherD); k.position.set(-face * 0.3, fy + 0.72, 0); k.rotation.z = face * 0.12; g.add(k);
    for (const a of [1, -1]) { const m = new THREE.Mesh(arm, leatherD); m.position.set(0, fy + 0.52, a * 0.3); g.add(m); }
    g.position.set(x, 0, z); cab.add(g);
  }
  function table(x, z) {
    const t = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.05, 0.5, 2, 0.02), wood); t.position.set(x, fy + 0.62, z); cab.add(t);
  }
  // club 4 avant
  for (const z of [0.52, -0.52]) { seat(4.6, z, 1); seat(3.0, z, -1); table(3.8, z); }
  // club 4 central
  for (const z of [0.52, -0.52]) { seat(1.5, z, 1); seat(-0.1, z, -1); table(0.7, z); }
  // divan + 2 fauteuils
  const div = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.34, 0.6, 3, 0.08), leather); div.position.set(-2.4, fy + 0.3, -0.56); cab.add(div);
  const divK = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.62, 0.16, 3, 0.07), leatherD); divK.position.set(-2.4, fy + 0.7, -0.86); cab.add(divK);
  seat(-1.8, 0.52, -1); seat(-3.1, 0.52, 1);
  // galley, cloisons, toilettes
  const gal = new THREE.Mesh(new RoundedBoxGeometry(0.9, 1.3, 0.62, 2, 0.04), wall); gal.position.set(5.9, fy + 0.65, -0.5); cab.add(gal);
  const galT = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.04, 0.64, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.2 })); galT.position.set(5.9, fy + 0.98, -0.5); cab.add(galT);
  for (const x of [6.55, -4.3]) {
    for (const z of [0.62, -0.62]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.55), wall); w.position.set(x, fy + 0.75, z); cab.add(w); }
  }
  const lav = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.7, 0.9, 2, 0.05), wall); lav.position.set(-4.9, fy + 0.35, 0.3); cab.add(lav);
  // cockpit
  const pilot = new RoundedBoxGeometry(0.5, 0.75, 0.5, 2, 0.06);
  for (const z of [0.38, -0.38]) { const p = new THREE.Mesh(pilot, dark); p.position.set(7.4, fy + 0.5, z); cab.add(p); }
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.5, 1.4, 2, 0.05), dark); panel.position.set(8.5, fy + 0.55, 0); cab.add(panel);
  jet.add(cab);
  cab.visible = false;

  // repères pour les légendes (coordonnées locales)
  const anchors = {
    cockpit: new THREE.Vector3(8.0, 0.4, 0),
    cabine: new THREE.Vector3(1.6, 0.1, 0.4),
    cellule: new THREE.Vector3(-1.6, rootY - 0.1, 5.2),
    moteurs: new THREE.Vector3(xe - 1.4, ye + 0.62, ze),
    apu: new THREE.Vector3(xOf(0.97), center(0.97) + 0.15, 0),
  };
  return { jet, cab, mats, anchors };
}
