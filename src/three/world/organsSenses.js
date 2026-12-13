// KiddoBody — organes des sens et extrémités : œil, nez, oreille, bouche (dents, langue), main.
// Formes fidèles à l'anatomie (proportions réelles), construites par code (Three.js + sdf.js).
// Conventions : chaque fonction renvoie un THREE.Group avec userData.organId, userData.bodyScale
// (échelle à appliquer pour le placer sur le corps de 4,2 unités de haut) et des fonctions d'animation.
import * as THREE from 'three';
import { mat, mesh, grp, tube, varTube, blob, noise3, fbm, rng, getOrganDetail } from './organsLib.js';
import { QUALITY } from '../../app/core/Quality.js';
import { sdfGeometry, smin, smax, union, subtract, mirrorX, ellipsoid, sphere, capsule, pathTube, roundBox, torus } from './sdf.js';

const TAU = Math.PI * 2, PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hasDoc = typeof document !== 'undefined';
// Intégration KiddoBody 3D (optimisée GPU) : même règle que organsLib.mat()
//   - matériau « physique » (clearcoat, ior) seulement pour l'objet vedette en qualité haute ;
//   - sinon MeshStandardMaterial ; le « sheen » (velours, très coûteux) est retiré partout.
const PHYSICAL_ONLY = ['clearcoat', 'clearcoatRoughness', 'ior', 'specularIntensity', 'sheen', 'sheenColor', 'sheenRoughness', 'transmission', 'thickness'];
const pmat = (params) => {
  if (QUALITY.physicalMaterials && getOrganDetail() >= 0.8) {
    const { sheen, sheenColor, sheenRoughness, ...rest } = params;
    return new THREE.MeshPhysicalMaterial(rest);
  }
  const rest = { ...params };
  PHYSICAL_ONLY.forEach((k) => delete rest[k]);
  return new THREE.MeshStandardMaterial(rest);
};
const skinMat = (color = 0xf0b898, o = {}) => pmat({
  color, roughness: o.rough ?? 0.5, clearcoat: o.coat ?? 0.25, clearcoatRoughness: 0.4, side: o.side ?? THREE.FrontSide,
});
const glass = (color, opacity, o = {}) => pmat({
  color, roughness: o.rough ?? 0.05, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity,
  side: THREE.DoubleSide, depthWrite: false, ...o.extra,
});
// La résolution du maillage SDF suit le niveau de détail (petites vues, quiz, mobiles) :
// coût CPU ∝ res³, donc détail 0,6 ≈ 5× plus rapide à construire et ≈ 3× moins de triangles.
const sdfMesh = (f, min, max, res, m, opt = {}) => {
  const geo = sdfGeometry(f, min, max, Math.max(20, Math.round(res * getOrganDetail())), opt);
  if (opt.colorFn) {                                            // couleurs par sommet (ex. intérieur des narines)
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const c = opt.colorFn(p.getX(i), p.getY(i), p.getZ(i)); col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.vertexColors = true;
  }
  return mesh(geo, m);
};

/* =====================================================================
   ŒIL  — unités : rayon du globe = 1 (≈ 12 mm). Axe optique = +z.
   Sclère, cornée bombée, iris à fibres radiales, pupille réglable, cristallin, rétine…
   createEye({ cutaway:true }) = coupe sagittale (cornée à gauche, nerf optique à droite).
   ===================================================================== */
const _iris = {};
function irisTexture(hex) {
  if (!hasDoc) return null;
  if (_iris[hex]) return _iris[hex];
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S), col = new THREE.Color(hex);
  const base = [col.r * 255, col.g * 255, col.b * 255], gold = [215, 165, 80];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x + 0.5) / S * 2 - 1, dy = 1 - (y + 0.5) / S * 2, r = Math.min(1, Math.hypot(dx, dy)), a = Math.atan2(dy, dx), k = (y * S + x) * 4;
    const fib = 0.6 * noise3(Math.cos(a) * 9 + 5, Math.sin(a) * 9 + 5, r * 3) + 0.4 * noise3(Math.cos(a) * 24, Math.sin(a) * 24, r * 9);
    const crypt = Math.max(0, noise3(Math.cos(a) * 5, Math.sin(a) * 5, r * 15) - 0.6) * 3;
    let l = 0.5 + fib * 0.95 - crypt * 0.55;
    l *= 1 - 0.65 * sstep(0.8, 0.98, r);                       // anneau limbique sombre
    l *= 1 + 0.35 * Math.exp(-Math.pow((r - 0.46) / 0.045, 2)); // collerette plus claire
    const gm = 0.55 * sstep(0.66, 0.3, r);                      // zone pupillaire plus dorée
    for (let ch = 0; ch < 3; ch++) im.data[k + ch] = Math.min(255, Math.max(0, lerp(base[ch], gold[ch], gm) * l * 1.25));
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_iris[hex] = t);
}
export function createEye({ cutaway = false, iris = 'brown', side = 1 } = {}) {
  const root = grp('eye'), eye = new THREE.Group(); root.add(eye);
  const irisHex = { brown: 0x7a4a22, blue: 0x4f86b8, green: 0x5f8a4a, hazel: 0x8a6a2c }[iris] ?? iris;
  const ph0 = cutaway ? -PI / 2 : 0, phL = cutaway ? PI : TAU, DS = cutaway ? THREE.DoubleSide : THREE.FrontSide;
  const shell = (r, t0, t1, m, seg = 64) => { const g = new THREE.SphereGeometry(r, seg, seg >> 1, ph0, phL, t0, t1 - t0); g.rotateX(PI / 2); return mesh(g, m); };

  // sclère (blanc de l'œil) : coque ouverte à l'avant là où commence la cornée
  const TH = Math.acos(0.8494);                       // raccord sclère / cornée
  const sclera = pmat({ color: 0xf4eee6, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.35, side: DS });
  const bt = mat(0xffffff, { bump: 'skin', rep: [4, 4], bs: 0.5 }); sclera.bumpMap = bt.bumpMap; sclera.bumpScale = 0.2;   // ×0,3 comme organsLib.mat() (relief three ≥ r151)
  eye.add(shell(1, TH, PI, sclera));
  // cornée : calotte transparente plus bombée (rayon 0.65, sommet z = 1.12)
  const cg = new THREE.SphereGeometry(0.65, 64, 32, ph0, phL, 0, 0.9468); cg.rotateX(PI / 2); cg.translate(0, 0, 0.47);
  const cornea = mesh(cg, glass(0xeef6ff, 0.16, { extra: { ior: 1.376, specularIntensity: 1 } })); cornea.renderOrder = 3; eye.add(cornea);
  // iris (anneau à fibres) + pupille
  const ig = new THREE.RingGeometry(0.06, 0.54, 96, 10, cutaway ? PI / 2 : 0, cutaway ? PI : TAU), ip = ig.attributes.position;
  for (let i = 0; i < ip.count; i++) { const rho = Math.hypot(ip.getX(i), ip.getY(i)); ip.setZ(i, 0.02 * (1 - (rho - 0.06) / 0.48)); }
  ig.translate(0, 0, 0.84); ig.computeVertexNormals();
  const irisMat = pmat({ color: hasDoc ? 0xffffff : irisHex, map: irisTexture(irisHex), roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide });
  eye.add(mesh(ig, irisMat));
  const pupil = mesh(new THREE.CircleGeometry(1, 48, cutaway ? PI / 2 : 0, cutaway ? PI : TAU), new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.DoubleSide }));
  pupil.position.z = 0.864; eye.add(pupil);
  // cristallin (biconvexe) + corps ciliaire + zonule
  const lg = new THREE.SphereGeometry(1, 48, 32, ph0, phL); lg.rotateX(PI / 2); lg.scale(0.4, 0.4, 0.17); lg.translate(0, 0, 0.66);
  const lens = mesh(lg, glass(0xf6e9b8, 0.6, { rough: 0.15 })); lens.renderOrder = 2; eye.add(lens);
  const fibers = [];
  for (let i = 0; i <= (cutaway ? 20 : 40); i++) {
    const a = cutaway ? PI / 2 + i / 20 * PI : i / 40 * TAU;
    fibers.push(new THREE.Vector3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.66), new THREE.Vector3(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.6));
  }
  eye.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(fibers), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })));
  const cb = new THREE.TorusGeometry(0.64, 0.075, 14, 64, cutaway ? PI : TAU); if (cutaway) cb.rotateZ(PI / 2); cb.translate(0, 0, 0.6);
  eye.add(mesh(cb, skinMat(0x6a3a2c, { rough: 0.6 })));

  // nerf optique : sort 15° du côté du nez
  const ns = cutaway ? -1 : -side, p0 = new THREE.Vector3(ns * Math.sin(0.26), 0, -Math.cos(0.26));
  const nerve = tube([p0.clone().multiplyScalar(0.96), p0.clone().multiplyScalar(0.96).add(new THREE.Vector3(ns * 0.05, 0, -0.5)),
    p0.clone().multiplyScalar(0.96).add(new THREE.Vector3(ns * 0.16, 0, -1.2)), p0.clone().multiplyScalar(0.96).add(new THREE.Vector3(ns * 0.35, 0, -2.0))],
  (t) => 0.15 - 0.02 * t, skinMat(0xf1e3c8, { rough: 0.5 }), 40, 20);
  eye.add(nerve);

  if (cutaway) {
    // intérieur : choroïde, rétine avec vaisseaux, vitré, papille et macula
    eye.add(shell(0.975, 1.0, PI, pmat({ color: 0x4a2a22, roughness: 0.7, side: DS })));
    eye.add(shell(0.96, 1.0, PI, pmat({ color: 0xdc6a44, roughness: 0.55, clearcoat: 0.4, side: DS })));
    const vit = shell(0.95, 0.75, PI, glass(0xbfdcff, 0.18)); vit.renderOrder = 1; eye.add(vit);
    const R = 0.955, D = p0.clone().normalize(), rnd = rng(11), up = new THREE.Vector3(0, 1, 0);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), new THREE.MeshStandardMaterial({ color: 0xf2d28a, roughness: 0.6, side: THREE.DoubleSide }));
    disc.position.copy(D).multiplyScalar(R - 0.004); disc.lookAt(0, 0, 0); eye.add(disc);
    const mac = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24, PI / 2, PI), new THREE.MeshStandardMaterial({ color: 0xa94a22, roughness: 0.6, side: THREE.DoubleSide }));
    mac.position.set(-0.004, 0, -R + 0.004); mac.lookAt(0, 0, 0); eye.add(mac);
    const walk = (p, t, steps, h, bend) => {
      const pts = [p.clone().multiplyScalar(R)];
      for (let i = 0; i < steps; i++) {
        p = p.clone().addScaledVector(t, h).normalize(); t = t.clone().sub(p.clone().multiplyScalar(t.dot(p))).normalize(); t.applyAxisAngle(p, (rnd() - 0.5) * bend);
        pts.push(p.clone().multiplyScalar(R)); if (p.x > 0.02) break;
      }
      return pts;
    };
    [[0.15, 0xb81e2a], [-0.15, 0x8a1426], [0.9, 0xb81e2a], [-0.9, 0x8a1426], [2.2, 0xb81e2a], [-2.2, 0x8a1426]].forEach(([ang, col], i) => {
      const t0 = up.clone().sub(D.clone().multiplyScalar(up.dot(D))).normalize().applyAxisAngle(D, ang);
      const pts = walk(D.clone(), t0, 24, 0.065, 0.5);
      if (pts.length > 3) eye.add(tube(pts, (t) => 0.014 - 0.008 * t, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }), 50, 8));
    });
    eye.rotation.y = -PI / 2;
  } else {
    // petits vaisseaux sur la sclère
    const rnd = rng(5), vm = new THREE.MeshStandardMaterial({ color: 0xc85a5a, roughness: 0.6 });
    for (let v = 0; v < 14; v++) {
      const th = 0.75 + rnd() * 1.4, ph = rnd() * TAU;
      let p = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)), t = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5);
      const pts = [p.clone().multiplyScalar(1.002)];
      for (let i = 0; i < 9; i++) { t.sub(p.clone().multiplyScalar(t.dot(p))).normalize().applyAxisAngle(p, (rnd() - 0.5) * 0.8); p = p.clone().addScaledVector(t, 0.07).normalize(); if (p.z > 0.84) break; pts.push(p.clone().multiplyScalar(1.002)); }
      if (pts.length > 3) eye.add(tube(pts, 0.005, vm, 30, 6));
    }
  }
  root.userData.bodyScale = 0.03;
  root.userData.setPupil = (k) => pupil.scale.setScalar(0.09 + 0.2 * k);        // 0 = pupille serrée (lumière), 1 = dilatée (noir)
  root.userData.setPupil(0.4);
  root.userData.setLook = (yaw, pitch) => { if (!cutaway) eye.rotation.set(-pitch, yaw, 0); };
  return root;
}

/* =====================================================================
   NEZ — unité : 1 = 5 cm. Face = +z, haut = +y. Du nasion (y≈0.42) à la base (y≈-0.5).
   Racine, dos, pointe (lobule), ailes du nez, columelle, narines, sillons alaires.
   createNose({ structure:true }) : peau translucide + os nasaux et cartilages.
   ===================================================================== */
export function createNose({ structure = false } = {}) {
  const g = grp('nose');
  const face = ellipsoid([0, -0.05, -0.12], [0.62, 0.8, 0.17]);                      // plaque de visage (joues, front)
  const dorsum = pathTube([[0, 0.45, 0.05], [0, 0.2, 0.17], [0, 0.0, 0.28], [0, -0.18, 0.34], [0, -0.3, 0.4]], (t) => lerp(0.085, 0.14, t * t), 3);
  const walls = mirrorX(union(0.14, ellipsoid([0.14, 0.1, 0.05], [0.11, 0.28, 0.09], [0, 0, -0.2]), ellipsoid([0.2, -0.18, 0.08], [0.14, 0.2, 0.13], [0, 0, -0.3])));
  const tip = sphere([0, -0.3, 0.4], 0.14);
  const columella = capsule([0, -0.3, 0.4], [0, -0.52, 0.2], 0.072, 0.08);
  const alae = mirrorX(ellipsoid([0.21, -0.35, 0.16], [0.16, 0.14, 0.16], [0, 0, 0.35]));
  const base = ellipsoid([0, -0.44, 0.19], [0.3, 0.07, 0.17]);                       // plancher du nez
  const nose = (x, y, z) => {
    const a = smin(smin(dorsum(x, y, z), walls(x, y, z), 0.09), tip(x, y, z), 0.06);
    const b = smin(smin(a, columella(x, y, z), 0.06), smin(alae(x, y, z), base(x, y, z), 0.05), 0.1);
    return smin(b, face(x, y, z), 0.11);
  };
  const nostril = mirrorX(ellipsoid([0.115, -0.5, 0.2], [0.065, 0.1, 0.12], [0.45, 0, -0.2]));
  const f = (x, y, z) => smax(nose(x, y, z), -nostril(x, y, z), 0.03);
  const pale = new THREE.Color(0xf2bd9c), dark = new THREE.Color(0x4a1418);
  const colorFn = (x, y, z) => pale.clone().lerp(dark, sstep(0.02, -0.004, nostril(x, y, z)));   // intérieur des narines sombre
  const skin = structure ? glass(0xf0b898, 0.26, { rough: 0.4 }) : skinMat(0xffffff, { rough: 0.45 });
  const sk = sdfMesh(f, [-0.75, -0.9, -0.4], [0.75, 0.85, 0.72], 90, skin, { uv: 'xy', colorFn });
  if (structure) { sk.material.vertexColors = false; sk.renderOrder = 5; }
  g.add(sk);
  if (structure) {
    const bone = skinMat(0xeee4cc, { rough: 0.45, coat: 0.3 }), cart = skinMat(0xbcd8ea, { rough: 0.35, coat: 0.6 });
    g.add(sdfMesh(mirrorX(ellipsoid([0.06, 0.3, 0.1], [0.07, 0.17, 0.025], [-0.45, 0.5, 0])), [-0.2, 0.1, 0], [0.2, 0.55, 0.3], 40, bone));          // os propres du nez
    g.add(sdfMesh(mirrorX(ellipsoid([0.12, -0.02, 0.15], [0.1, 0.2, 0.028], [-0.2, 0.8, 0])), [-0.3, -0.3, 0.05], [0.3, 0.3, 0.4], 44, cart));             // cartilages latéraux
    g.add(sdfMesh(ellipsoid([0, -0.12, 0.25], [0.022, 0.2, 0.14], [0.3, 0, 0]), [-0.1, -0.4, 0.05], [0.1, 0.15, 0.45], 56, cart));                           // cloison
    g.add(sdfMesh(mirrorX(pathTube([[0.035, -0.5, 0.22], [0.045, -0.41, 0.32], [0.06, -0.3, 0.4], [0.13, -0.29, 0.34], [0.22, -0.33, 0.21], [0.29, -0.4, 0.12]], 0.026, 4)), [-0.4, -0.6, 0], [0.4, -0.15, 0.5], 64, cart)); // cartilages alaires
  }
  g.userData.bodyScale = 0.12;
  return g;
}

/* =====================================================================
   OREILLE (pavillon) — unité : 1 = 6 cm. Face externe vers +z, haut = +y, avant (visage) = +x.
   Hélix, anthélix (et ses 2 branches), fosse triangulaire, conque, tragus, antitragus, lobule, conduit auditif.
   ===================================================================== */
export function createEar({ side = 1 } = {}) {
  const g = grp('ear'), S = side;
  const plate = ellipsoid([-0.01, 0.04, 0], [0.25, 0.44, 0.065]), lobule = ellipsoid([0, -0.34, 0], [0.115, 0.15, 0.055]);
  const concha = ellipsoid([0.07, -0.04, 0.19], [0.14, 0.16, 0.17]), canal = capsule([0.13, -0.03, 0.05], [0.13, -0.03, -0.4], 0.04);
  const base = union(0.09, plate, lobule);
  const hollow = (x, y, z) => smax(smax(base(x, y, z), -concha(x, y, z), 0.05), -canal(x, y, z), 0.01);
  const helix = pathTube([[0.05, 0.07, 0.07], [0.13, 0.1, 0.06], [0.19, 0.2, 0.05], [0.2, 0.33, 0.04], [0.13, 0.44, 0.03], [0, 0.49, 0.02], [-0.13, 0.46, 0.02],
    [-0.22, 0.35, 0.02], [-0.26, 0.2, 0.02], [-0.265, 0.05, 0.02], [-0.25, -0.1, 0.02], [-0.2, -0.22, 0.01]], (t) => lerp(0.05, 0.028, t * t), 4);
  const anti = union(0.04,
    pathTube([[0.02, -0.2, 0.09], [-0.07, -0.1, 0.09], [-0.12, 0.03, 0.09], [-0.12, 0.15, 0.09]], 0.04, 4),
    pathTube([[-0.12, 0.15, 0.09], [-0.09, 0.28, 0.08], [-0.02, 0.38, 0.07], [0.07, 0.4, 0.06]], (t) => lerp(0.036, 0.028, t), 4),
    pathTube([[-0.12, 0.15, 0.09], [-0.03, 0.2, 0.08], [0.05, 0.2, 0.07], [0.1, 0.18, 0.07]], (t) => lerp(0.034, 0.026, t), 4));
  const tragus = ellipsoid([0.21, -0.03, 0.1], [0.05, 0.085, 0.045], [0, 0.4, 0.2]), antitragus = ellipsoid([0.07, -0.2, 0.1], [0.055, 0.045, 0.05]);
  const f0 = (x, y, z) => smin(hollow(x, y, z), union(0.035, helix, anti, tragus, antitragus)(x, y, z), 0.04);
  const f = S > 0 ? f0 : (x, y, z) => f0(-x, y, z);
  const pale = new THREE.Color(0xf0b494), pink = new THREE.Color(0xe39a86), dark = new THREE.Color(0x3a1014);
  const colorFn = (x, y, z) => { const X = S > 0 ? x : -x; return pale.clone().lerp(pink, sstep(0.05, -0.1, concha(X, y, z))).lerp(dark, sstep(0.03, 0.0, canal(X, y, z))); };
  g.add(sdfMesh(f, [-0.4, -0.65, -0.22], [0.4, 0.65, 0.3], 80, skinMat(0xffffff, { rough: 0.5 }), { uv: 'xy', colorFn }));
  g.userData.bodyScale = 0.15;
  return g;
}

/* ---- oreille interne et moyenne (coupe pédagogique, pas à l'échelle) ---- */
export function createEarAnatomy() {
  const g = grp('earAnatomy'), ivory = skinMat(0xeee4cc, { rough: 0.4, coat: 0.5 }), tan = skinMat(0xe9c9a0, { rough: 0.45 }), nerveM = skinMat(0xf2d46a, { rough: 0.4 });
  // pavillon + conduit + tympan
  const pinna = createEar(); pinna.scale.setScalar(2.2); pinna.rotation.y = PI / 2; pinna.position.set(1.55, 0.15, 0.0); g.add(pinna);
  const canalM = glass(0xf0b898, 0.3, { rough: 0.3 }); canalM.side = THREE.DoubleSide;
  const canalG = new THREE.CylinderGeometry(0.2, 0.2, 1.45, 40, 1, true, PI / 2, PI); canalG.rotateZ(PI / 2); canalG.translate(0.8, 0, 0);
  const canalMesh = mesh(canalG, skinMat(0xe9a98e, { rough: 0.45, side: THREE.DoubleSide })); canalMesh.renderOrder = 4; g.add(canalMesh);
  const drumG = new THREE.ConeGeometry(0.2, 0.07, 40, 1, false); drumG.rotateZ(PI / 2); drumG.scale(1, 1, 1); drumG.translate(0.0, 0, 0);   // pointe vers l'intérieur (−x)
  g.add(mesh(drumG, skinMat(0xd8c0c0, { rough: 0.35 })));
  // osselets : marteau, enclume, étrier
  const inner = new THREE.Group(); inner.scale.setScalar(1.55); g.add(inner);
  const o = new THREE.Group(); inner.add(o);
  o.add(tube([[0.0, 0, 0], [-0.12, 0.1, 0], [-0.24, 0.24, 0]], 0.022, ivory, 20, 10));                                           // manche du marteau
  const mh = mesh(new THREE.SphereGeometry(0.06, 20, 14), ivory); mh.position.set(-0.27, 0.28, 0); o.add(mh);                      // tête du marteau
  const ib = mesh(new THREE.SphereGeometry(0.065, 20, 14), ivory); ib.scale.set(1, 0.85, 0.8); ib.position.set(-0.38, 0.28, 0); o.add(ib); // corps de l'enclume
  o.add(tube([[-0.38, 0.28, 0], [-0.44, 0.12, 0], [-0.5, 0.0, 0]], 0.02, ivory, 20, 10));                                         // branche longue
  o.add(tube([[-0.38, 0.28, 0], [-0.45, 0.33, -0.1]], 0.02, ivory, 10, 8));                                                        // branche courte
  const st = new THREE.TorusGeometry(0.05, 0.012, 10, 28); st.rotateY(PI / 2); st.translate(-0.55, -0.01, 0); inner.add(mesh(st, ivory));   // étrier
  const fp = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 24), ivory); fp.rotation.z = PI / 2; fp.position.set(-0.64, -0.01, 0); inner.add(fp);
  // vestibule + canaux semi-circulaires (3 plans perpendiculaires)
  const V = new THREE.Vector3(-0.86, 0.02, 0), vest = mesh(new THREE.SphereGeometry(0.15, 28, 20), tan); vest.position.copy(V); inner.add(vest);
  [[[PI / 2, 0, 0], [0.04, 0.2, 0.06]], [[0, 0, 0], [0.04, 0.2, -0.06]], [[0, PI / 2, 0], [0.12, 0.2, 0]]].forEach(([r, d]) => {
    const t = mesh(new THREE.TorusGeometry(0.2, 0.028, 14, 48, PI * 1.55), tan); t.rotation.set(...r); t.position.set(V.x + d[0] - 0.1, V.y + d[1], V.z + d[2]); inner.add(t);
    const amp = mesh(new THREE.SphereGeometry(0.04, 14, 10), tan); amp.position.copy(t.position); inner.add(amp);
  });
  // cochlée (spirale 2,5 tours) + nerfs
  const sp = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * PI * 5; const r = 0.3 * (1 - 0.7 * t); sp.push(new THREE.Vector3(V.x - 0.1 + Math.cos(a) * r, V.y - 0.5 + Math.sin(a) * r, 0.2 + t * 0.22)); }
  inner.add(tube(sp, (t) => 0.075 - 0.05 * t, skinMat(0xe8a0a8, { rough: 0.4, coat: 0.6 }), 160, 14));
  inner.add(tube([[V.x - 0.02, V.y - 0.1, 0.05], [V.x - 0.08, V.y - 0.25, 0.15], sp[0]], 0.05, tan, 20, 10));
  inner.add(tube([sp[90], [V.x - 0.35, V.y - 0.45, 0.4], [V.x - 0.7, V.y - 0.35, 0.35], [V.x - 1.1, V.y - 0.25, 0.3]], (t) => 0.035 + 0.035 * t, nerveM, 40, 12));
  inner.add(tube([[V.x - 0.08, V.y + 0.1, 0], [V.x - 0.4, V.y + 0.05, 0.1], [V.x - 0.75, V.y - 0.1, 0.25]], 0.03, nerveM, 30, 10));
  // trompe d'Eustache
  const eu = tube([[-0.3, -0.12, 0], [-0.45, -0.5, 0.2], [-0.6, -0.95, 0.5]], (t) => 0.045 + 0.02 * t, skinMat(0xd7a9a0, { rough: 0.5 }), 30, 10); inner.add(eu);
  g.userData.bodyScale = 0.04;
  return g;
}

/* =====================================================================
   MAIN — unité : 1 = 10 cm. Poignet en (0,0,0), doigts vers +y, paume vers +z (main droite vue de face : pouce à +x).
   Hiérarchie articulée : 14 phalanges (3 par doigt, 2 au pouce) → doigts qui se plient pour de vrai.
   createHand({ skeleton:true }) = squelette (carpes, métacarpiens, phalanges, radius, cubitus).
   ===================================================================== */
const taperedBox = (y0, y1, hx0, hx1, hz0, hz1, r) => (x, y, z) => {
  const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))), hx = lerp(hx0, hx1, t) - r, hz = lerp(hz0, hz1, t) - r, hy = (y1 - y0) / 2 - r, cy = (y0 + y1) / 2;
  const qx = Math.abs(x) - hx, qy = Math.abs(y - cy) - hy, qz = Math.abs(z) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const FINGERS = [   // x du métacarpien, y de l'articulation MCP, longueurs des 3 phalanges, rayons
  { n: 'index', x: 0.27, y: 0.96, L: [0.43, 0.25, 0.21], R: [0.098, 0.088, 0.08, 0.07], spread: 0.1 },
  { n: 'majeur', x: 0.09, y: 1.0, L: [0.47, 0.29, 0.22], R: [0.1, 0.09, 0.082, 0.072], spread: 0.02 },
  { n: 'annulaire', x: -0.09, y: 0.96, L: [0.44, 0.27, 0.21], R: [0.092, 0.083, 0.076, 0.067], spread: -0.05 },
  { n: 'auriculaire', x: -0.26, y: 0.88, L: [0.35, 0.2, 0.19], R: [0.08, 0.072, 0.066, 0.058], spread: -0.16 },
];
export function createHand({ side = 1, skeleton = false } = {}) {
  const g = grp('hand'), root = new THREE.Group(); g.add(root);
  const skinM = skinMat(0xf0b898, { rough: 0.5 }), boneM = skinMat(0xeee4cc, { rough: 0.5, coat: 0.25 });
  const nailM = pmat({ color: 0xf6d2c6, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }), M = skeleton ? boneM : skinM;
  const line = (L) => new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, L, 0));
  const boneRf = (r0) => (t) => r0 * 0.5 * (1 + 0.9 * (Math.exp(-((t / 0.2) ** 2)) + Math.exp(-(((1 - t) / 0.2) ** 2))));
  const seg = (L, r0, r1) => mesh(varTube(line(L), skeleton ? boneRf(r0) : (t) => lerp(r0, r1, t) * (1 + 0.05 * Math.sin(t * PI)), 18, 20), M);
  const ball = (r) => mesh(new THREE.SphereGeometry(r, 24, 16), M);
  const chain = (name, pos, L, R, withNail = true) => {
    const b = new THREE.Group(), j2 = new THREE.Group(), j3 = new THREE.Group(); b.position.set(...pos); j2.position.y = L[0]; j3.position.y = L[1];
    b.add(seg(L[0], R[0], R[1]), j2); j2.add(seg(L[1], R[1], R[2]), j3); j3.add(seg(L[2], R[2], R[3]));
    if (skeleton) { [[b, 0], [j2, 1], [j3, 2]].forEach(([p, i]) => p.add(ball(R[i] * 0.5))); const e = ball(R[3] * 0.4); e.position.y = L[2]; j3.add(e); }
    else {
      [[b, 0], [j2, 1], [j3, 2]].forEach(([p, i]) => p.add(ball(R[i] * 0.98)));
      const tp = ball(R[3]); tp.position.y = L[2]; j3.add(tp);
      if (withNail) { const n = mesh(new THREE.SphereGeometry(1, 20, 12), nailM); n.scale.set(R[3] * 0.62, 0.09, 0.016); n.position.set(0, L[2] * 0.62, -lerp(R[2], R[3], 0.62) * 0.8); j3.add(n); }
    }
    return { b, j2, j3 };
  };
  const fingers = FINGERS.map((F) => { const c = chain(F.n, [F.x, F.y, 0], F.L, F.R); c.b.rotation.z = -F.spread * 0.4; root.add(c.b); return { ...c, F }; });
  // pouce : orienté vers l'extérieur et légèrement vers la paume
  const tb = new THREE.Group(); tb.position.set(0.2, 0.2, 0.07); tb.rotation.set(0.3, 0, -0.72); root.add(tb);
  const th = chain('pouce', [0, 0, 0], [0.46, 0.31, 0.25], [0.15, 0.118, 0.1, 0.076]); tb.add(th.b);
  if (skeleton) {
    // squelette : carpes, métacarpiens, radius et cubitus
    const rnd = rng(3);
    [[-0.27, 0.12], [-0.09, 0.15], [0.09, 0.15], [0.27, 0.13], [-0.2, 0.0], [-0.02, 0.02], [0.17, 0.02], [0.3, 0.0]].forEach(([x, y], i) => {
      const c = mesh(blob(2, (v) => { const n = 1 + 0.12 * (rnd() - 0.5); v.set(v.x * 0.1 * n, v.y * 0.085 * n, v.z * 0.075 * n); }), boneM); c.position.set(x, y, 0); root.add(c);
    });
    FINGERS.forEach((F) => root.add(mesh(varTube(new THREE.LineCurve3(new THREE.Vector3(F.x * 0.7, 0.2, 0), new THREE.Vector3(F.x, F.y, 0)), boneRf(0.095), 24, 14), boneM)));
    root.add(mesh(varTube(new THREE.LineCurve3(new THREE.Vector3(0.18, -0.05, 0), new THREE.Vector3(0.18, -0.95, 0)), boneRf(0.16), 40, 16), boneM));
    root.add(mesh(varTube(new THREE.LineCurve3(new THREE.Vector3(-0.15, -0.05, 0), new THREE.Vector3(-0.15, -0.95, 0)), boneRf(0.12), 40, 16), boneM));
  } else {
    // paume + poignet + avant-bras par SDF : éminences thénar / hypothénar, doigts raccordés
    const stubs = FINGERS.map((F) => capsule([F.x, 0.8, 0], [F.x, 1.0, 0], F.R[0] * 1.05));
    const f = union(0.07, taperedBox(0.02, 0.97, 0.3, 0.43, 0.13, 0.11, 0.09),
      ellipsoid([0.2, 0.3, 0.1], [0.21, 0.29, 0.13], [0, 0, 0.5]), ellipsoid([-0.25, 0.32, 0.09], [0.14, 0.26, 0.09], [0, 0, -0.15]),
      taperedBox(-0.75, 0.1, 0.31, 0.29, 0.19, 0.17, 0.13), ...stubs);
    root.add(sdfMesh(f, [-0.65, -0.85, -0.35], [0.65, 1.1, 0.4], 80, skinM, { uv: 'xy' }));
  }
  if (side < 0) root.scale.x = -1;
  fingers.forEach((q) => { q.b.rotation.z = -q.F.spread * 0.8; });
  // animation
  const set = (i, k) => { const q = i === 4 ? th : fingers[i]; if (i === 4) { q.b.rotation.x = k * 0.5; q.j2.rotation.x = k * 0.9; q.j3.rotation.x = k * 0.9; } else { q.b.rotation.x = k * 1.35; q.j2.rotation.x = k * 1.75; q.j3.rotation.x = k * 1.1; } };
  g.userData.setFinger = set;                                                  // 0..3 = index → auriculaire, 4 = pouce ; k = 0 (tendu) → 1 (plié)
  g.userData.setGrip = (k) => { for (let i = 0; i < 5; i++) set(i, k); tb.rotation.x = 0.3 + 0.35 * k; tb.rotation.z = -0.72 + 0.35 * k; };   // 0 = main ouverte, 1 = poing
  g.userData.setSpread = (k) => fingers.forEach((q) => { q.b.rotation.z = -q.F.spread * (0.4 + 2.2 * k); });
  g.userData.setFinger(4, 0.15);
  g.userData.setPose = (n) => { const P = { ouverte: [0, 0, 0, 0, 0], poing: [1, 1, 1, 1, 1], pointer: [0, 1, 1, 1, 1], paix: [0, 0, 1, 1, 1], pouce: [1, 1, 1, 1, 0] }[n] || [0, 0, 0, 0, 0]; P.forEach((k, i) => set(i, k)); };
  g.userData.bodyScale = 0.1;
  return g;
}

/* =====================================================================
   BOUCHE — unité : 1 = 5 cm. Face = +z. 28 dents (4 types), gencives, langue, palais, luette, amygdales, lèvres.
   userData.setOpen(0..1) : la mâchoire inférieure (dents, langue, lèvre) s'abaisse.
   ===================================================================== */
const ARCH = [[0, 0.62], [0.13, 0.61], [0.24, 0.56], [0.33, 0.48], [0.4, 0.36], [0.44, 0.22], [0.46, 0.06], [0.46, -0.1], [0.45, -0.25]];
const TEETH = [  // type, largeur, hauteur de couronne
  ['inc', 0.17, 0.2], ['inc', 0.13, 0.19], ['can', 0.15, 0.23], ['pre', 0.14, 0.17], ['pre', 0.14, 0.17], ['mol', 0.2, 0.16], ['mol', 0.19, 0.15],
];
let _tg;
function toothGeos() {
  if (_tg) return _tg;
  const clampf = (v) => Math.min(1, Math.max(0, v));
  const inc = taperedBox(0, 0.2, 0.055, 0.082, 0.05, 0.027, 0.02);
  const cb = union(0.05, sphere([0, 0.07, 0], 0.074), capsule([0, 0.07, 0], [0, 0.21, 0], 0.072, 0.03)), can = (x, y, z) => cb(x, y, z * 1.3) / 1.15;
  const pre = union(0.05, roundBox([0, 0.06, 0], [0.065, 0.06, 0.07], 0.025), sphere([0, 0.13, 0.04], 0.048), sphere([0, 0.12, -0.04], 0.042));
  const mol = union(0.045, roundBox([0, 0.06, 0], [0.095, 0.06, 0.095], 0.03), sphere([0.047, 0.125, 0.047], 0.05), sphere([-0.047, 0.125, 0.047], 0.05), sphere([0.047, 0.125, -0.047], 0.05), sphere([-0.047, 0.125, -0.047], 0.05));
  const mk = (f) => sdfGeometry(f, [-0.13, -0.04, -0.13], [0.13, 0.28, 0.13], 34);
  return (_tg = { inc: mk(inc), can: mk(can), pre: mk(pre), mol: mk(mol), W: { inc: 0.164, can: 0.15, pre: 0.13, mol: 0.19 } });
}
export function createMouthAnatomy({ open = 0.35 } = {}) {
  const g = grp('mouth'), upper = new THREE.Group(), lower = new THREE.Group(), hinge = new THREE.Vector3(0, 0, -0.7);
  lower.position.copy(hinge); const lowerIn = new THREE.Group(); lowerIn.position.copy(hinge).negate(); lower.add(lowerIn); g.add(upper, lower);
  const enamel = pmat({ color: 0xfff4e2, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const gumM = skinMat(0xe0707c, { rough: 0.4, coat: 0.5 }), lipM = skinMat(0xcf5c6c, { rough: 0.3, coat: 0.7 });
  const G = toothGeos();
  const placeTeeth = (grp_, sc, dz, y0, flip, hmul) => {
    const curve = new THREE.CatmullRomCurve3(ARCH.map(([x, z]) => new THREE.Vector3(x * sc, 0, z * sc + dz))), L = curve.getLength(); let acc = 0;
    TEETH.forEach(([type, w, h]) => {
      const u = (acc + w / 2) / L; acc += w; if (u > 1) return;
      const p = curve.getPointAt(u), T = curve.getTangentAt(u), yaw = Math.atan2(T.x * 0 + (-T.z), T.x);   // z local = normale extérieure
      [1, -1].forEach((s) => {
        const m = mesh(G[type], enamel); m.rotation.order = 'YXZ'; m.rotation.y = s > 0 ? yaw : -yaw; m.rotation.z = flip ? PI : 0;
        m.scale.set(w / G.W[type], (h * hmul) / 0.2, 1); m.position.set(p.x * s, y0, p.z); grp_.add(m);
      });
    });
    const full = [...curve.getPoints(40)]; const pts = [...full.slice().reverse().map((v) => new THREE.Vector3(-v.x, 0, v.z)), ...full.slice(1)];
    return pts;
  };
  const gum = (pts, y) => mesh(varTube(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(v.x, y, v.z))), () => 0.11, 160, 18), gumM);
  const up = placeTeeth(upper, 1, 0, 0.2, true, 1); upper.add(gum(up, 0.28));
  const lo = placeTeeth(lowerIn, 0.93, -0.03, -0.19, false, 1); lowerIn.add(gum(lo, -0.28));
  // palais (voûte avec crêtes), luette, amygdales, fond de gorge
  const roofOuter = ellipsoid([0, 0.2, 0.0], [0.44, 0.25, 0.72]);
  const roofInner = (x, y, z) => ellipsoid([0, 0.17, 0.0], [0.41, 0.22, 0.69])(x, y, z) + 0.012 * Math.max(0, Math.sin(z * 36)) * sstep(-0.1, 0.35, z);
  const roof = (x, y, z) => smax(smax(roofOuter(x, y, z), -roofInner(x, y, z), 0.01), 0.1 - y, 0.01);
  upper.add(sdfMesh(roof, [-0.5, 0.05, -0.8], [0.5, 0.6, 0.8], 70, skinMat(0xe58590, { rough: 0.45, side: THREE.DoubleSide }), { uv: 'xz' }));
  upper.add(sdfMesh(union(0.03, capsule([0, 0.25, -0.5], [0, 0.07, -0.5], 0.05, 0.03), sphere([0, 0.05, -0.5], 0.034)), [-0.1, -0.05, -0.6], [0.1, 0.3, -0.4], 26, gumM));
  [-1, 1].forEach((s) => { const t = mesh(new THREE.SphereGeometry(1, 20, 14), skinMat(0xcf5a64, { rough: 0.5 })); t.scale.set(0.07, 0.1, 0.06); t.position.set(s * 0.3, 0.05, -0.55); upper.add(t); });
  const back = mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshStandardMaterial({ color: 0x3a0e16, roughness: 0.9 })); back.position.z = -0.78; g.add(back);
  // langue
  const tongue = union(0.08, ellipsoid([0, -0.12, 0.0], [0.32, 0.1, 0.5]), ellipsoid([0, -0.07, -0.3], [0.27, 0.13, 0.26]));
  const groove = capsule([0, -0.015, 0.42], [0, -0.01, -0.3], 0.011);
  const tm = skinMat(0xe0707c, { rough: 0.4, coat: 0.5 }); const tb = mat(0xffffff, { bump: 'skin', rep: [10, 10], bs: 2.5 }); tm.bumpMap = tb.bumpMap; tm.bumpScale = 0.9;
  lowerIn.add(sdfMesh(subtract(tongue, groove, 0.02), [-0.4, -0.3, -0.6], [0.4, 0.1, 0.6], 60, tm, { uv: 'xz', uvScale: 5 }));
  // lèvres
  const lip = (pts, r) => tube(pts, r, lipM, 60, 16);
  upper.add(lip([[-0.4, 0.0, 0.46], [-0.31, 0.13, 0.62], [-0.17, 0.2, 0.74], [-0.06, 0.22, 0.79], [0, 0.2, 0.8], [0.06, 0.22, 0.79], [0.17, 0.2, 0.74], [0.31, 0.13, 0.62], [0.4, 0.0, 0.46]], (t) => 0.022 + 0.04 * Math.sin(t * PI) ** 0.7));
  lowerIn.add(lip([[-0.4, 0.0, 0.46], [-0.3, -0.12, 0.62], [-0.16, -0.2, 0.74], [0, -0.23, 0.79], [0.16, -0.2, 0.74], [0.3, -0.12, 0.62], [0.4, 0.0, 0.46]], (t) => 0.022 + 0.05 * Math.sin(t * PI) ** 0.7));
  g.userData.setOpen = (k) => { lower.rotation.x = k * 0.5; };
  g.userData.setOpen(open); g.userData.bodyScale = 0.1;
  return g;
}

/* ================= CATALOGUE ================= */
export const CATALOGUE_SENSES = {
  'Œil': createEye,
  'Œil (coupe)': () => createEye({ cutaway: true }),
  'Nez': createNose,
  'Nez (structure)': () => createNose({ structure: true }),
  'Oreille': createEar,
  'Oreille (anatomie)': createEarAnatomy,
  'Bouche': createMouthAnatomy,
  'Main': createHand,
  'Main (squelette)': () => createHand({ skeleton: true }),
};
