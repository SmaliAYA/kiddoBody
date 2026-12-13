// KiddoBody — bibliothèque d'organes 3D procéduraux (semi-réalistes)
// Échelle "corps" : hauteur ≈ 4.2 unités, pieds y≈-2.3, tête y≈1.95, face = +z.
// Côté droit du patient = -x (vu de face). Chaque objet est un THREE.Group avec
// name + userData.organId (pour Raycaster). Aucun fichier externe n'est nécessaire.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUALITY } from '../../app/core/Quality.js';

/* ---------- niveau de détail (ajouté pour le jeu : 1 = plein, 0.5 = léger pour les petites vues) ---------- */
let DETAIL = 1;
export function setOrganDetail(k) { DETAIL = k; }
export const getOrganDetail = () => DETAIL;
const D = (n) => Math.max(8, Math.round(n * DETAIL));
const DT = (n) => Math.max(6, Math.round(n * DETAIL));                 // segments le long d'un tube
const DR = (n) => Math.max(6, Math.round(n * Math.sqrt(DETAIL)));      // segments autour d'un tube

/* ---------- bruit & utilitaires ---------- */
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v), w);
}
function fbm(x, y, z, oct = 4) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); x *= 2; y *= 2; z *= 2; a *= 0.5; } return s; }
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const V3 = (p) => (p.isVector3 ? p : new THREE.Vector3(...p));
const uniq = (pts, e = 0.004) => pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > e);

/* ---------- matériaux (bump procédural généré une fois) ---------- */
const _tex = {};
const _rep = {};
function bumpTex(kind) {
  if (typeof document === 'undefined') return null;
  if (_tex[kind]) return _tex[kind];
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    const h = kind === 'fiber' ? fbm(u * 6, v * 60, 1, 3)            // stries dans le sens de la longueur
      : kind === 'ring' ? 0.5 + 0.5 * Math.sin(u * Math.PI * 2)      // anneaux (trachée, bronches)
        : fbm(u * 24, v * 24, 3, 4);                                  // peau d'organe
    const k = (y * S + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = h * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (_tex[kind] = t);
}
function mat(color, o = {}) {
  // Optimisation GPU : le matériau « physique » (clearcoat) est réservé à l'organe vedette en qualité haute.
  // Les petites vues (labo, hologramme) et la qualité légère utilisent MeshStandardMaterial, bien moins coûteux.
  // Le « sheen » (velours) a été retiré : c'est le terme le plus cher du shader et il se voyait à peine.
  const hero = DETAIL >= 0.8 && QUALITY.physicalMaterials;
  const common = {
    color, roughness: o.rough ?? 0.5,
    side: o.side ?? THREE.FrontSide, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
  };
  const m = hero
    ? new THREE.MeshPhysicalMaterial({ ...common, clearcoat: o.coat ?? 0.5, clearcoatRoughness: 0.35 })
    : new THREE.MeshStandardMaterial({ ...common, roughness: Math.min(1, (o.rough ?? 0.5) * 0.85 + 0.05) });
  if (o.opacity !== undefined) m.depthWrite = false;
  const t = QUALITY.bumpMaps && DETAIL >= 0.6 ? bumpTex(o.bump ?? 'skin') : null;
  if (t) {
    const rep = o.rep ?? [3, 3], key = `${o.bump ?? 'skin'}|${rep}`;   // une texture partagée par (type, répétition)
    let c = _rep[key];
    if (!c) { c = t.clone(); c.repeat.set(...rep); c.needsUpdate = true; _rep[key] = c; }
    m.bumpMap = c;
    // Depuis three r151 le relief n'est plus divisé par la taille de l'objet : les anciennes valeurs (1.5 à 2.5)
    // donnaient une surface granuleuse et des facettes qui scintillent. On garde le même rapport, en plus doux.
    m.bumpScale = (o.bs ?? 1.5) * 0.3;
  }
  return m;
}
// Les organes projettent leur ombre sur le sol (vue vedette seulement) mais ne s'ombrent pas eux-mêmes :
// l'auto-ombrage de surfaces bosselées crée de « l'acné » (rayures sombres) et double la passe d'ombre.
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = DETAIL >= 0.8; o.receiveShadow = false; return o; };
const grp = (name) => { const g = new THREE.Group(); g.name = name; g.userData.organId = name; return g; };

/* ---------- géométries de base ---------- */
// Sphère unité soudée (normales lisses) + UV sphériques, déformée par fn(v)
function blob(detail, fn) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    uv[2 * i] = Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5;
    uv[2 * i + 1] = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)) / Math.PI + 0.5;
    fn(v); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
// Tube à rayon variable le long d'une courbe (haustrations, muscles, vaisseaux…)
function varTube(curve, rf, tubular = 120, radial = 14) {
  const fr = curve.computeFrenetFrames(tubular, false), pos = [], uv = [], idx = [], P = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular; curve.getPointAt(t, P);
    const r = rf(t), N = fr.normals[i], B = fr.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(P.x + c * N.x + s * B.x, P.y + c * N.y + s * B.y, P.z + c * N.z + s * B.z); uv.push(t, j / radial);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;                                   // raccord lisse de la couture
  for (let i = 0; i <= tubular; i++) {
    const a = i * (radial + 1), b = a + radial;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
function tube(pts, rf, m, tub = 80, rad = 12) {
  const c = new THREE.CatmullRomCurve3(uniq(pts.map(V3)));
  const o = mesh(varTube(c, typeof rf === 'function' ? rf : () => rf, DT(tub), DR(rad)), m);
  o.userData.curve = c; return o;
}

/* ================= CŒUR ================= */
export function createHeart() {
  const g = grp('heart'), pump = new THREE.Group();
  const muscle = mat(0xb02a3a, { rough: 0.42, coat: 0.7, rep: [4, 4], bs: 2 });
  const body = mesh(blob(D(36), (v) => {
    const t = (v.y + 1) / 2, k = 0.45 + 0.55 * Math.pow(t, 0.6);
    let x = v.x * 0.17 * k + 0.06 * (1 - t), y = v.y * 0.19, z = v.z * 0.15 * k;   // pointe inclinée à gauche
    if (z > 0) { const d = (x + y * 0.25 - 0.02) / 0.014; z -= 0.012 * Math.exp(-d * d) * (y < 0.06 ? 1 : 0); } // sillon interventriculaire
    const n = 1 + 0.035 * (fbm(x * 20, y * 20, z * 20, 3) - 0.5);
    v.set(x * n, y * n, z * n);
  }), muscle);
  const atrium = (x, y, z, r) => {
    const a = mesh(blob(D(20), (v) => { const n = 1 + 0.1 * fbm(v.x * 5, v.y * 5, v.z * 5, 2); v.set(v.x * r * n, v.y * r * 0.8 * n, v.z * r * n); }), muscle);
    a.position.set(x, y, z); return a;
  };
  pump.add(body, atrium(0.115, 0.13, 0, 0.075), atrium(-0.1, 0.12, 0, 0.08));
  const red = mat(0xd0343e, { rough: 0.35, coat: 0.8, bs: 0.4 }), blue = mat(0x4166d4, { rough: 0.35, coat: 0.8, bs: 0.4 });
  g.add(pump,
    tube([[0, 0.15, 0.02], [0, 0.3, 0], [0.05, 0.37, -0.06], [0.07, 0.3, -0.12], [0.03, 0.12, -0.14]], (t) => 0.036 - 0.008 * t, red, 60),   // aorte
    tube([[0.04, 0.14, 0.08], [0.05, 0.26, 0.07], [0.12, 0.33, 0.04], [0.2, 0.3, 0]], 0.026, blue, 40),                                    // artère pulmonaire G
    tube([[0.05, 0.26, 0.07], [-0.02, 0.33, 0.04], [-0.12, 0.32, 0]], 0.026, blue, 40),                                                   // artère pulmonaire D
    tube([[-0.13, -0.3, 0], [-0.13, 0.05, 0], [-0.13, 0.45, 0]], 0.03, blue, 40),                                                          // veine cave
    tube([[0.0, 0.15, 0.1], [0.08, 0.05, 0.12], [0.09, -0.08, 0.1], [0.05, -0.17, 0.06]], 0.006, red, 30, 8),                              // coronaires
    tube([[0.0, 0.15, 0.1], [-0.07, 0.04, 0.12], [-0.09, -0.08, 0.09]], 0.006, red, 30, 8));
  g.userData.update = (t) => {                                     // battement "boum-boum"
    const ph = (t * 1.2) % 1, e = (a, w) => Math.exp(-Math.pow((ph - a) / w, 2));
    pump.scale.setScalar(1 + 0.05 * (e(0.1, 0.06) + 0.6 * e(0.32, 0.07)));
  };
  return g;
}

/* ================= POUMONS (+ arbre bronchique) ================= */
function lungGeo(side) {
  return blob(D(40), (v) => {
    let { x, y, z } = v;
    const tp = 0.6 + 0.4 * THREE.MathUtils.smoothstep(y, -1, 0.55); x *= tp; z *= tp;   // sommet plus étroit
    if (x * side < 0) x *= 0.5;                                                        // face médiale aplatie
    if (y < 0) y += 0.12 * (1 - Math.min(1, x * x + z * z)) * (-y);                    // base concave (diaphragme)
    if (side > 0 && x < 0.15) z -= 0.5 * Math.exp(-Math.pow((y + 0.25) / 0.3, 2)) * Math.max(0, z); // échancrure cardiaque
    const d = (y - 0.05 - 0.5 * z) / 0.05, s = (1 - 0.06 * Math.exp(-d * d)) * (1 + 0.025 * (fbm(x * 4, y * 4, z * 4, 3) - 0.5)); // scissure
    v.set(x * s * 0.17, y * s * 0.42, z * s * 0.24);
  });
}
function branch(out, start, dir, len, rad, depth, rnd) {
  const end = start.clone().addScaledVector(dir, len);
  const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(len * 0.15));
  out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 6, rad, 8, false));
  if (depth <= 0) return;
  const perp = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize();
  [1, -1].forEach((s) => {
    const d = dir.clone().applyAxisAngle(perp, s * (0.45 + rnd() * 0.3)); d.y -= 0.08; d.normalize();
    branch(out, end, d, len * 0.74, rad * 0.7, depth - 1, rnd);
  });
}
export function createLungs({ tree = true, opacity = 1 } = {}) {
  const g = grp('lungs'); g.userData.lungs = [];
  const pale = mat(0xf2d6cf, { rough: 0.5, coat: 0.3, bump: 'ring', rep: [10, 1] });
  [-1, 1].forEach((side) => {
    const lung = grp(side < 0 ? 'poumon-droit' : 'poumon-gauche'); lung.position.set(side * 0.26, 0.85, 0);
    lung.add(mesh(lungGeo(side), mat(0xe58c96, { rough: 0.55, coat: 0.35, rep: [3, 5], bs: 1, opacity: opacity < 1 ? opacity : undefined })));
    if (tree) {
      const out = [];
      branch(out, new THREE.Vector3(-side * 0.07, 0.1, 0), new THREE.Vector3(side * 0.55, -0.7, 0.1).normalize(), 0.11, 0.011, 4, rng(side + 9));
      lung.add(mesh(mergeGeometries(out), pale));
    }
    g.add(lung); g.userData.lungs.push(lung);
  });
  g.userData.setBreath = (k) => g.userData.lungs.forEach((l) => l.scale.set(1 + 0.1 * k, 1 + 0.08 * k, 1 + 0.12 * k));
  return g;
}

/* ================= ALVÉOLES (grappe + capillaires) ================= */
export function createAlveoli() {
  const g = grp('alveoli'), cluster = new THREE.Group(), C = new THREE.Vector3(0, 0.12, 0), n = 20;
  g.add(tube([[0, -0.4, 0], [0.02, -0.2, 0], [0, 0.0, 0]], 0.022, mat(0xf2d6cf, { bump: 'ring', rep: [8, 1] }), 30), cluster);
  const sac = mat(0xf3a0ab, { rough: 0.3, coat: 0.9, opacity: 0.6 }), cap = mat(0xc62a3a, { rough: 0.4, coat: 0.6, bs: 0 });
  const sacGeo = new THREE.SphereGeometry(0.055, DR(24), DR(16)), capGeo = new THREE.TorusGeometry(0.056, 0.004, 6, DR(32)); // partagées par les 20 sacs
  for (let i = 0; i < n; i++) {
    const y = 1 - 1.3 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.399963;
    const p = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(0.13).add(C);
    const s = mesh(sacGeo, sac); s.position.copy(p);
    const c = mesh(capGeo, cap); c.position.copy(p); c.lookAt(C);
    cluster.add(s, c);
  }
  g.userData.setBreath = (k) => cluster.scale.setScalar(1 + 0.25 * k);
  return g;
}

/* ================= CERVEAU ================= */
export function createBrain() {
  const g = grp('brain');
  const m = mat(0xe3a0a8, { rough: 0.38, coat: 0.8, rep: [6, 6], bs: 2.5 });
  g.add(mesh(blob(D(48), (v) => {
    const ridge = 1 - Math.abs(2 * noise3(v.x * 6 + 3, v.y * 6, v.z * 6) - 1), n = fbm(v.x * 2, v.y * 2, v.z * 2, 3);
    const r = 1 + 0.07 * ridge + 0.04 * n;
    let x = v.x * r, y = v.y * r, z = v.z * r;
    if (y < -0.25) y = -0.25 + (y + 0.25) * 0.5;
    const s = 1 - 0.12 * Math.exp(-Math.pow(x / 0.07, 2)) * Math.max(0, y);   // scissure inter-hémisphérique
    v.set(x * s * 0.23, y * s * 0.19, z * s * 0.28);
  }), m));
  const cb = mesh(blob(D(32), (v) => { const f = 0.5 + 0.5 * Math.sin(v.y * 26); v.set(v.x * 0.12, v.y * 0.07 * (1 + 0.03 * f), v.z * 0.09); }), mat(0xcf8a92, { bump: 'fiber', rep: [1, 4], bs: 2 }));
  cb.position.set(0, -0.13, -0.2);
  g.add(cb, tube([[0, -0.08, -0.05], [0, -0.2, -0.08], [0, -0.34, -0.1]], 0.034, mat(0xd9b3a8, { rough: 0.5 }), 30));
  return g;
}

/* ================= SYSTÈME RESPIRATOIRE ================= */
export function createRespiratorySystem() {
  const g = grp('respiratoire');
  const ring = mat(0xf0d3cc, { rough: 0.45, coat: 0.4, bump: 'ring', rep: [16, 1], bs: 2 });
  const lungs = createLungs({ tree: true, opacity: 0.55 });
  const dia = mesh(new THREE.SphereGeometry(1, D(48), D(20), 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc9585f, { bump: 'fiber', rep: [4, 1], side: THREE.DoubleSide }));
  dia.name = 'diaphragm'; dia.userData.organId = 'diaphragm'; dia.scale.set(0.5, 0.22, 0.3); dia.position.set(0, 0.28, 0);
  g.add(lungs, dia, tube([[0, 1.55, 0], [0, 1.33, 0], [0, 1.12, 0]], 0.035, ring, 40, 16));
  const airPaths = [];
  [-1, 1].forEach((s) => {
    g.add(tube([[0, 1.12, 0], [s * 0.1, 1.03, 0], [s * 0.19, 0.95, 0]], 0.022, ring, 30, 12));
    airPaths.push(new THREE.CatmullRomCurve3([[0, 1.95, 0.28], [0, 1.8, 0.06], [0, 1.55, 0], [0, 1.12, 0], [s * 0.1, 1.03, 0], [s * 0.19, 0.95, 0], [s * 0.24, 0.8, 0.02], [s * 0.27, 0.6, 0.02]].map(V3)));
  });
  g.userData.airPaths = airPaths;
  g.userData.setBreath = (k) => {
    lungs.userData.setBreath(k);
    dia.position.y = 0.28 - 0.1 * k; dia.scale.y = 0.22 * (1 - 0.4 * k);
  };
  return g;
}

/* ================= SYSTÈME DIGESTIF ================= */
export function createMouth() {
  const g = grp('mouth'), lip = mat(0xc4505a, { rough: 0.4, coat: 0.6 });
  const arc = (rot, dy) => { const o = mesh(new THREE.TorusGeometry(0.06, 0.018, 16, 40, Math.PI), lip); o.rotation.z = rot; o.scale.y = 0.55; o.position.y = dy; return o; };
  const cav = mesh(new THREE.CircleGeometry(0.058, 32), new THREE.MeshStandardMaterial({ color: 0x3a0f14, roughness: 0.8 }));
  cav.scale.y = 0.55; cav.position.z = -0.004;
  const tongue = mesh(blob(D(16), (v) => v.set(v.x * 0.045, v.y * 0.014, v.z * 0.035)), mat(0xe0707c, { rough: 0.4, coat: 0.7 })); tongue.position.set(0, -0.012, -0.008);
  g.add(arc(0, 0.012), arc(Math.PI, -0.012), cav, tongue);
  const toothGeo = new THREE.BoxGeometry(0.016, 0.014, 0.012), toothMat = new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const t = mesh(toothGeo, toothMat);
    t.position.set((i - 2.5) * 0.017, 0.012, 0); g.add(t);
  }
  return g;
}
export function createEsophagus() {
  const g = grp('esophagus');
  const o = tube([[0, 1.7, 0.03], [0, 1.45, -0.02], [0, 1.1, -0.05], [0.08, 0.75, -0.04], [0.15, 0.61, 0.04]], (t) => 0.026 + 0.003 * Math.sin(t * 60), mat(0xd97b72, { rough: 0.45, bump: 'fiber', rep: [1, 6] }), 120, 14);
  g.add(o); g.userData.curve = o.userData.curve; return g;
}
export function createStomach() {
  const g = grp('stomach');
  g.add(mesh(blob(D(36), (v) => {
    const t = (v.y + 1) / 2, k = 0.45 + 0.55 * THREE.MathUtils.smoothstep(t, 0, 0.8);
    const rid = 1 - Math.abs(2 * noise3(v.x * 5, v.y * 5, v.z * 5) - 1);
    const s = 1 + 0.04 * rid;                                                                // replis (plis gastriques)
    v.set((v.x * 0.16 * k + 0.05 * t - 0.14 * Math.pow(1 - t, 1.5)) * s, v.y * 0.19 * s, v.z * 0.12 * k * s);
  }), mat(0xd9857a, { rough: 0.38, coat: 0.7, bs: 2 })));
  g.userData.curve = new THREE.CatmullRomCurve3([[0.04, 0.17, 0], [0, 0.05, 0], [-0.03, -0.05, 0], [-0.08, -0.13, 0], [-0.14, -0.18, 0]].map(V3));
  return g;
}
export function createLiver() {
  const g = grp('liver');
  g.add(mesh(blob(D(36), (v) => {
    let X = v.x * 0.34, Y = v.y * 0.15, Z = v.z * 0.2;
    if (v.x > 0) { Y *= 1 - 0.65 * v.x; Z *= 1 - 0.35 * v.x; }                                // lobe gauche effilé
    if (v.y < 0) Y += 0.05 * Math.exp(-Math.pow(X / 0.15, 2)) * -v.y;                          // face inférieure creusée
    const n = 1 + 0.02 * (fbm(X * 10, Y * 10, Z * 10, 3) - 0.5);
    v.set(X * n, Y * n, Z * n);
  }), mat(0x7a2a26, { rough: 0.3, coat: 0.9, bs: 0.8 })));
  const gb = mesh(blob(D(16), (v) => v.set(v.x * 0.035, v.y * 0.055, v.z * 0.03)), mat(0x4f7a3a, { rough: 0.3, coat: 0.9 }));
  gb.position.set(-0.1, -0.13, 0.1); g.add(gb); return g;
}
export function createSmallIntestine() {
  const g = grp('smallIntestine'), pts = [], rows = 6, cols = 10;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = (r % 2 ? cols - 1 - c : c) / (cols - 1);
    pts.push(new THREE.Vector3((u - 0.5) * 0.55 + 0.02 * Math.sin(r * 3 + c), 0.1 - r * 0.07 + 0.025 * Math.sin(c * 2.1 + r), Math.sin((c + r * 2) * 1.7) * 0.03 + 0.02 * Math.sin(c * 0.9)));
  }
  const o = tube(pts, (t) => 0.022 * (1 + 0.1 * Math.sin(t * 400)), mat(0xe8a39a, { rough: 0.4, coat: 0.7, bs: 1 }), 900, 10);
  g.add(o); g.userData.curve = o.userData.curve; return g;
}
export function createLargeIntestine() {
  const g = grp('largeIntestine');
  const P = [[-0.36, -0.33], [-0.38, -0.15], [-0.38, 0.05], [-0.36, 0.25], [-0.25, 0.31], [-0.1, 0.28], [0.1, 0.29], [0.25, 0.31], [0.36, 0.25], [0.38, 0.05], [0.37, -0.15], [0.34, -0.3], [0.2, -0.36], [0.06, -0.32], [0, -0.4]];
  const o = tube(P.map((p, i) => new THREE.Vector3(p[0], p[1], 0.01 * Math.sin(i * 2))), (t) => 0.036 * (1 + 0.13 * Math.sin(t * 150)), mat(0xd98c7c, { rough: 0.45, coat: 0.5, bs: 1 }), 500, 14);
  const cecum = mesh(blob(D(20), (v) => v.set(v.x * 0.05, v.y * 0.055, v.z * 0.05)), mat(0xd98c7c, { rough: 0.45 })); cecum.position.set(-0.36, -0.35, 0);
  g.add(o, cecum); g.userData.curve = o.userData.curve; return g;
}
export function createDigestiveSystem() {
  const g = grp('digestif');
  const mouth = createMouth(); mouth.position.set(0, 1.82, 0.27); mouth.scale.setScalar(1.3);
  const eso = createEsophagus(), st = createStomach(), liv = createLiver(), si = createSmallIntestine(), li = createLargeIntestine();
  st.position.set(0.12, 0.44, 0.04); liv.position.set(-0.12, 0.56, 0.06); si.position.set(0, -0.12, 0.02); li.position.set(0, -0.12, 0.02);
  g.add(mouth, eso, st, liv, si, li); g.updateMatrixWorld(true);
  const W = (o, n) => o.userData.curve.getPoints(n).map((p) => o.localToWorld(p));
  const e = W(eso, 16), s = W(st, 8), a = W(si, 60), c = W(li, 40), pink = mat(0xe39a8f, { rough: 0.4, coat: 0.6 });
  const link = (p, q) => { const m = p.clone().add(q).multiplyScalar(0.5); m.z += 0.03; g.add(tube([p, m, q], 0.022, pink, 20, 10)); };
  link(s[s.length - 1], a[0]); link(a[a.length - 1], c[0]);                                   // duodénum, jonction iléo-cæcale
  g.add(tube([c[c.length - 1], [0, -0.62, 0]], 0.035, pink, 10, 12));                          // rectum
  g.userData.foodPath = new THREE.CatmullRomCurve3(uniq([V3([0, 1.82, 0.25]), V3([0, 1.72, 0.06]), ...e, ...s, ...a, ...c, V3([0, -0.62, 0])]));
  return g;
}

/* ================= SYSTÈME CIRCULATOIRE ================= */
export function createCirculatorySystem() {
  const g = grp('circulatoire'), heart = createHeart(), lungs = createLungs({ tree: false, opacity: 0.3 });
  heart.position.set(0.07, 0.82, 0.08);
  const redM = mat(0xd0343e, { rough: 0.35, coat: 0.8, bs: 0.4 }), blueM = mat(0x4166d4, { rough: 0.35, coat: 0.8, bs: 0.4 });
  const L = { arteries: [], veins: [], pulmonaryOut: [], pulmonaryBack: [] };
  const add = (pts, r, m, key) => { const o = tube(pts, r, m, 70, 10); g.add(o); L[key].push(o.userData.curve); };
  g.add(lungs, heart);
  add([[0.1, 0.94, -0.06], [0.06, 0.6, -0.08], [0.04, 0.1, -0.08], [0.02, -0.4, -0.06]], 0.028, redM, 'arteries');   // aorte descendante
  const arm = [[0.1, 1.15, -0.02], [0.35, 1.38, -0.04], [0.62, 1.3, 0], [0.66, 0.75, 0], [0.68, 0.2, 0.04]];
  const leg = [[0.02, -0.4, -0.06], [0.17, -0.75, -0.03], [0.17, -1.5, 0], [0.16, -2.1, 0.02]];
  const head = [[0.1, 1.15, -0.02], [0.05, 1.4, 0], [0.06, 1.85, 0.05]];
  [1, -1].forEach((s) => [[arm, 0.014], [leg, 0.017], [head, 0.012]].forEach(([a, r]) => {
    const m = a.map((p) => [p[0] * s, p[1], p[2]]);
    add(m, r, redM, 'arteries'); add(m.map((p) => [p[0] * 0.94, p[1], p[2] - 0.035]).reverse(), r * 1.15, blueM, 'veins');
  }));
  add([[-0.08, -0.4, -0.05], [-0.08, 0.1, -0.03], [-0.06, 0.52, 0.08]], 0.032, blueM, 'veins');       // veine cave inférieure
  add([[0.09, 1.15, -0.06], [0, 1.22, 0], [-0.06, 1.2, 0.08]], 0.02, blueM, 'veins');                  // retour tête/bras
  add([[0.27, 1.12, 0.08], [0.24, 1.0, 0.03], [0.19, 0.95, 0]], 0.022, blueM, 'pulmonaryOut');
  add([[-0.05, 1.14, 0.08], [-0.15, 1.05, 0.04], [-0.19, 0.96, 0]], 0.022, blueM, 'pulmonaryOut');
  add([[0.19, 0.88, -0.03], [0.19, 0.93, 0.03], [0.185, 0.95, 0.08]], 0.018, redM, 'pulmonaryBack');
  add([[-0.19, 0.88, -0.03], [-0.05, 0.9, -0.04], [0.1, 0.93, 0], [0.18, 0.95, 0.07]], 0.018, redM, 'pulmonaryBack');
  g.userData.paths = L; g.userData.update = (t) => heart.userData.update(t);
  return g;
}

/* ================= MUSCLES & BRAS ================= */
export function createMuscle({ length = 0.6, radius = 0.07, color = 0xa8323a } = {}) {
  const g = grp('muscle'), L = length, tl = L * 0.22;
  const line = (a, b) => new THREE.LineCurve3(new THREE.Vector3(0, a, 0), new THREE.Vector3(0, b, 0));
  const belly = mesh(varTube(line(-L / 2, L / 2), (t) => radius * Math.pow(Math.sin(Math.PI * t), 0.7) + 0.004, 80, 24), mat(color, { rough: 0.45, coat: 0.5, bump: 'fiber', rep: [1, 2], bs: 2 }));
  const tm = mat(0xe8dcc8, { rough: 0.5, coat: 0.3, bs: 0 });
  const top = mesh(varTube(line(L / 2, L / 2 + tl), (t) => 0.02 - 0.012 * t, 20, 10), tm), bot = mesh(varTube(line(-L / 2 - tl, -L / 2), (t) => 0.008 + 0.012 * t, 20, 10), tm);
  g.add(belly, top, bot);
  g.userData.setContraction = (k) => {                                                       // 0 = relâché, 1 = contracté
    belly.scale.set(1 + 0.4 * k, 1 - 0.25 * k, 1 + 0.4 * k);
    top.position.y = -L / 2 * 0.25 * k; bot.position.y = L / 2 * 0.25 * k;
  };
  return g;
}
export function createArm() {
  const g = grp('arm'), bone = mat(0xeadfc8, { rough: 0.6, coat: 0.2, bs: 1 });
  const bar = (len, r, ends) => mesh(varTube(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len, 0)), (t) => r + ends * (Math.exp(-Math.pow(t / 0.08, 2)) + Math.exp(-Math.pow((1 - t) / 0.08, 2))), 40, 14), bone);
  const hum = bar(0.51, 0.024, 0.026); hum.position.y = -0.02;
  const elbow = new THREE.Group(); elbow.position.y = -0.55;
  const ulna = bar(0.5, 0.016, 0.012), radius = bar(0.48, 0.014, 0.012); ulna.position.x = 0.012; radius.position.x = -0.012;
  const hand = mesh(blob(D(16), (v) => v.set(v.x * 0.04, v.y * 0.07, v.z * 0.02)), mat(0xf0c9b0, { rough: 0.5 })); hand.position.y = -0.56;
  elbow.add(ulna, radius, hand);
  const biceps = createMuscle({ length: 0.34, radius: 0.058 }), triceps = createMuscle({ length: 0.34, radius: 0.052, color: 0x8f2a33 });
  biceps.position.set(0, -0.26, 0.055); triceps.position.set(0, -0.26, -0.055);
  g.add(hum, elbow, biceps, triceps);
  g.userData.setBend = (k) => {                                                              // 0 = bras tendu, 1 = fléchi
    elbow.rotation.x = -k * 2.0; biceps.userData.setContraction(k); triceps.userData.setContraction(1 - k);
  };
  g.userData.setBend(0); return g;
}

/* ================= ENVELOPPE DU CORPS & ASSEMBLAGE ================= */
export function createBodyShell() {
  // Enveloppe très grande à l'écran et transparente : un matériau simple coûte beaucoup moins cher en remplissage.
  const g = grp('body'), m = new THREE.MeshStandardMaterial({ color: 0xffd2b8, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false });
  const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); };
  part(new THREE.SphereGeometry(0.3, 32, 20), 0, 1.95, 0, 0.9, 1.05, 1);
  part(new THREE.CapsuleGeometry(0.1, 0.2, 12, 24), 0, 1.6, 0);
  part(new THREE.CapsuleGeometry(0.45, 1.0, 8, 24), 0, 0.5, 0, 1, 1, 0.6);
  [-1, 1].forEach((s) => {
    part(new THREE.SphereGeometry(0.13, 24, 16), s * 0.55, 1.3, 0);
    part(new THREE.CapsuleGeometry(0.08, 0.9, 12, 24), s * 0.62, 0.78, 0);
    part(new THREE.CapsuleGeometry(0.13, 1.7, 12, 24), s * 0.17, -1.28, 0);
  });
  return g;
}
export function createInternalOrgans() {
  const g = grp('organes'), brain = createBrain(), heart = createHeart();
  brain.position.set(0, 1.97, -0.02); heart.position.set(0.07, 0.82, 0.08);
  g.add(brain, heart, createRespiratorySystem(), createDigestiveSystem());
  return g;
}

/* ================= CATALOGUE & NETTOYAGE ================= */
export const CATALOGUE = {
  'Cœur': createHeart, 'Poumons': createLungs, 'Alvéoles': createAlveoli, 'Cerveau': createBrain, 'Bouche': createMouth,
  'Estomac': createStomach, 'Foie': createLiver, 'Intestin grêle': createSmallIntestine, 'Gros intestin': createLargeIntestine,
  'Système respiratoire': createRespiratorySystem, 'Système digestif': createDigestiveSystem, 'Système circulatoire': createCirculatorySystem,
  'Muscle (biceps)': createMuscle, 'Bras (muscles)': createArm, 'Corps (enveloppe)': createBodyShell, 'Organes internes': createInternalOrgans,
};
export function disposeOrganTextures() {
  Object.values(_rep).forEach((t) => t.dispose());
  Object.values(_tex).forEach((t) => t.dispose());
  for (const k of Object.keys(_rep)) delete _rep[k];
  for (const k of Object.keys(_tex)) delete _tex[k];
}

// Utilitaires partagés avec organsSenses.js (œil, nez, oreille, main, bouche)
export { mat, mesh, grp, varTube, tube, blob, fbm, noise3, uniq, V3, rng, bumpTex };
