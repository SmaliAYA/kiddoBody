import * as THREE from 'three';
import { shared } from '../../app/core/dispose.js';
import { cachedGeometry, put, lowPoly } from './ProceduralObjects.js';
import { createOrganModel } from './OrganModels.js';
import { QUALITY } from '../../app/core/Quality.js';

/**
 * Objets 3D des réponses du quiz (aucun fichier externe) : l'enfant touche l'objet au lieu de lire une réponse.
 * Chaque objet tient dans une boule d'environ 1 unité de rayon, posé sur l'origine, face à +z.
 *
 * Deux familles :
 *   - ANATOMIE : les modèles de la bibliothèque KiddoBody (organsLib.js + organsSenses.js) — œil, nez, oreille,
 *     bouche, main, squelette de la main, cœur, cerveau, poumons, estomac, bras. Ils sont construits une seule
 *     fois (cache), en détail réduit, puis réutilisés ; ils gardent leurs animations (pupille, mâchoire, doigts…).
 *   - OBJETS DU QUOTIDIEN : jouets simples faits ici (ballon, télé, bonbon, banane, verre d'eau…).
 *
 * Économie GPU : géométries et matériaux sont mis en cache et partagés (userData.shared) : afficher
 * trois objets ne crée que quelques buffers, et rejouer le quiz ne recrée rien.
 */

const mats = new Map();
/** Matériau lisse (rond, « jouet ») mis en cache. */
function soft(color, { rough = 0.45, metal = 0, emissive = 0, ei = 0, opacity = 1 } = {}) {
  const key = [color, rough, metal, emissive, ei, opacity].join('|');
  if (!mats.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
    });
    mats.set(key, shared(m));
  }
  return mats.get(key);
}

const G = {
  sphere: (r, w = 28, hgt = 20) => cachedGeometry(`qs:${r}:${w}:${hgt}`, () => new THREE.SphereGeometry(r, w, hgt)),
  cap: (r, theta) => cachedGeometry(`qcap:${r}:${theta}`, () => new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, theta)),
  cyl: (rt, rb, hh, seg = 24) => cachedGeometry(`qc:${rt}:${rb}:${hh}:${seg}`, () => new THREE.CylinderGeometry(rt, rb, hh, seg)),
  capsule: (r, len) => cachedGeometry(`qcp:${r}:${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14)),
  torus: (r, t, arc = Math.PI * 2) => cachedGeometry(`qt:${r}:${t}:${arc}`, () => new THREE.TorusGeometry(r, t, 14, 32, arc)),
  box: (w, hh, d) => cachedGeometry(`qb:${w}:${hh}:${d}`, () => new THREE.BoxGeometry(w, hh, d)),
  cone: (r, hh, seg = 16) => cachedGeometry(`qco:${r}:${hh}:${seg}`, () => new THREE.ConeGeometry(r, hh, seg)),
};

const WHITE = 0xffffff;

/** Raccourci : un mesh avec position, rotation, échelle. */
const p = (geo, mat, pos = [0, 0, 0], scale = 1, rot = [0, 0, 0]) => put(geo, mat, { pos, rot, scale, cast: true });

const BUILDERS = {
  // ── objets de tous les jours ────────────────────────────────────────────
  balloon() {
    const g = new THREE.Group();
    g.add(p(G.sphere(0.6), soft(0xff6f91, { rough: 0.2 }), [0, 0.35, 0], [1, 1.15, 1]));
    g.add(p(G.sphere(0.1, 12, 8), soft(WHITE, { emissive: WHITE, ei: 0.6 }), [-0.22, 0.65, 0.48]));
    g.add(p(G.cone(0.1, 0.16, 10), soft(0xff6f91), [0, -0.38, 0], 1, [Math.PI, 0, 0]));
    g.add(p(G.cyl(0.015, 0.015, 0.8, 6), soft(0x8d949a), [0, -0.85, 0]));
    return g;
  },
  pillow() {
    const g = new THREE.Group();
    const m = soft(0xd8d0ff, { rough: 0.9 });
    g.add(p(G.sphere(0.7), m, [0, 0, 0], [1.3, 0.85, 0.42]));
    [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => g.add(p(G.sphere(0.17, 12, 8), m, [sx * 0.8, sy * 0.48, 0]))));
    g.add(p(G.sphere(0.07, 10, 8), soft(0x8f7cf0), [0, 0, 0.29]));
    g.rotation.x = -0.25;
    return g;
  },
  ball() {
    const g = new THREE.Group();
    const colors = [0xff5a6e, WHITE, 0x4ab3e8, 0xffc94a, WHITE, 0x7ed9a0];
    colors.forEach((c, i) => g.add(p(cachedGeometry(`q:ball:${i}`, () => new THREE.SphereGeometry(0.72, 8, 20, (i * Math.PI) / 3, Math.PI / 3)), soft(c, { rough: 0.3 }))));
    g.add(p(G.cyl(0.14, 0.14, 0.05, 16), soft(WHITE), [0, 0.715, 0]));
    g.rotation.set(0.45, 0, 0.3);
    g.userData.spin = true;
    return g;
  },
  tv() {
    const g = new THREE.Group();
    g.add(p(G.box(1.6, 1.12, 0.55), lowPoly(0x5b5f7a)));
    g.add(p(G.box(1.25, 0.82, 0.04), soft(0x7fd3ff, { emissive: 0x3aa8ff, ei: 0.35, rough: 0.2 }), [-0.08, 0, 0.28]));
    g.add(p(G.cyl(0.06, 0.06, 0.05, 10), lowPoly(0xffc94a), [0.68, 0.2, 0.28], 1, [Math.PI / 2, 0, 0]));
    g.add(p(G.cyl(0.06, 0.06, 0.05, 10), lowPoly(0xff6f91), [0.68, -0.05, 0.28], 1, [Math.PI / 2, 0, 0]));
    [-1, 1].forEach((s) => {
      g.add(p(G.cyl(0.025, 0.025, 0.65, 6), lowPoly(0x8d949a), [s * 0.2, 0.82, 0], 1, [0, 0, s * -0.5]));
      g.add(p(G.box(0.16, 0.16, 0.3), lowPoly(0x3f4258), [s * 0.55, -0.64, 0]));
    });
    return g;
  },
  candy() {
    const g = new THREE.Group();
    g.add(p(G.sphere(0.42), soft(0xff7ab8, { rough: 0.25 }), [0, 0, 0], [1.2, 1, 1]));
    g.add(p(G.torus(0.42, 0.05), soft(WHITE), [0, 0, 0], [1.2, 1, 1], [0, Math.PI / 2, 0]));
    g.add(p(G.cone(0.3, 0.5, 14), soft(0xffd1e8, { rough: 0.3 }), [0.72, 0, 0], 1, [0, 0, Math.PI / 2]));
    g.add(p(G.cone(0.3, 0.5, 14), soft(0xffd1e8, { rough: 0.3 }), [-0.72, 0, 0], 1, [0, 0, -Math.PI / 2]));
    g.rotation.z = 0.25;
    return g;
  },
  banana() {
    const g = new THREE.Group();
    const arc = 2.1;
    g.add(p(G.torus(0.75, 0.2, arc), soft(0xffd84a, { rough: 0.45 }), [0, 0, 0], [1, 1, 0.85], [0, 0, -Math.PI / 2 - arc / 2]));
    [-1, 1].forEach((s) => {
      const a = -Math.PI / 2 + (s * arc) / 2;
      g.add(p(G.sphere(0.1, 10, 8), soft(0x6b4a2b), [Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0]));
    });
    g.position.y = 0.45;
    const outer = new THREE.Group();
    outer.add(g);
    outer.rotation.set(0.2, 0, -0.3);
    return outer;
  },
  lollipop() {
    const g = new THREE.Group();
    g.add(p(G.cyl(0.58, 0.58, 0.22, 32), soft(0xff6f91, { rough: 0.25 }), [0, 0.3, 0], 1, [Math.PI / 2, 0, 0]));
    g.add(p(G.torus(0.4, 0.05), soft(WHITE), [0, 0.3, 0.12]));
    g.add(p(G.torus(0.2, 0.05), soft(WHITE), [0, 0.3, 0.12]));
    g.add(p(G.cyl(0.05, 0.05, 1.0, 8), soft(WHITE), [0, -0.7, 0]));
    g.rotation.z = -0.2;
    return g;
  },
  glass() {
    const g = new THREE.Group();
    g.add(p(G.cyl(0.4, 0.34, 0.82), soft(0x4ab3e8, { rough: 0.15, opacity: 0.85 }), [0, -0.17, 0]));
    g.add(p(G.cyl(0.46, 0.38, 1.2), soft(0xe4f6ff, { rough: 0.05, opacity: 0.3 }), [0, 0, 0]));
    g.add(p(G.sphere(0.16, 14, 10), soft(0x4ab3e8, { rough: 0.15, opacity: 0.9 }), [0.55, 0.75, 0.1], [0.8, 1.1, 0.8])); // goutte
    return g;
  },
  soda() {
    const g = new THREE.Group();
    g.add(p(G.cyl(0.42, 0.42, 1.1, 28), soft(0xe84a5f, { rough: 0.3, metal: 0.35 })));
    [0.58, -0.58].forEach((y) => g.add(p(G.cyl(0.38, 0.42, 0.08, 28), soft(0xd8dde2, { rough: 0.25, metal: 0.7 }), [0, y, 0])));
    g.add(p(G.torus(0.425, 0.045), soft(WHITE), [0, 0.05, 0], 1, [Math.PI / 2, 0, 0.2]));
    g.add(p(G.box(0.16, 0.03, 0.08), soft(0xd8dde2, { metal: 0.7 }), [0.08, 0.63, 0]));
    g.rotation.z = 0.15;
    return g;
  },
  syrup() {
    const g = new THREE.Group();
    g.add(p(G.cyl(0.42, 0.45, 0.95, 24), soft(0xb0306b, { rough: 0.2 }), [0, -0.25, 0]));
    g.add(p(G.cyl(0.455, 0.455, 0.38, 24), soft(0xfff3d6), [0, -0.25, 0]));
    g.add(p(G.cyl(0.16, 0.42, 0.42, 24), soft(0xb0306b, { rough: 0.2 }), [0, 0.43, 0]));
    g.add(p(G.cyl(0.18, 0.18, 0.2, 16), soft(0xffc94a), [0, 0.73, 0]));
    return g;
  },
  soap() {
    const g = new THREE.Group();
    g.add(p(G.sphere(0.5), soft(0xffb3d1, { rough: 0.35 }), [0, -0.35, 0], [1.6, 0.6, 1.0]));
    const bubble = soft(0xbfe9ff, { rough: 0.05, opacity: 0.55, emissive: 0x9fdcff, ei: 0.2 });
    [[0.25, 0.3, 0.1, 0.24], [-0.3, 0.55, 0, 0.17], [0.5, 0.8, -0.1, 0.13], [-0.05, 0.95, 0.1, 0.1]].forEach(([x, y, z, r]) => g.add(p(G.sphere(r, 16, 12), bubble, [x, y, z])));
    return g;
  },
};

/* ───────────────────────── anatomie (bibliothèque KiddoBody) ───────────────────────── */
// nom du quiz → modèle de OrganModels.FACTORIES, et orientation de présentation (face à la caméra, 3/4)
const ANATOMY = {
  eye: { kind: 'eye', rot: [0, -0.35, 0] },
  ear: { kind: 'ear', rot: [0, -0.25, 0] },
  nose: { kind: 'nose', rot: [0, -0.55, 0] },
  mouth: { kind: 'mouthAnatomy', rot: [0.45, 0, 0] },
  hand: { kind: 'hand', rot: [0, 0, 0] },
  skeleton: { kind: 'handSkeleton', rot: [0, 0, 0] },
  heart: { kind: 'heart', rot: [0, 0, 0] },
  brain: { kind: 'brain', rot: [0, -0.6, 0] },
  lungs: { kind: 'lungs', rot: [0, 0, 0] },
  stomach: { kind: 'stomach', rot: [0, 0, 0] },
  arm: { kind: 'arm', rot: [0, Math.PI / 2, 0] },
};
const _anatomy = new Map();

function anatomyProp(name) {
  let wrap = _anatomy.get(name);
  if (!wrap) {
    const spec = ANATOMY[name];
    // Détail réduit : l'objet est petit à l'écran. Les maillages SDF (nez, oreille, main, bouche) suivent ce détail.
    const model = createOrganModel(spec.kind, { detail: QUALITY.tier === 'low' ? 0.45 : 0.6, size: 2.1 });
    model.root.traverse((o) => {
      if (o.geometry) shared(o.geometry);
      [].concat(o.material ?? []).forEach((m) => shared(m)); // gardés en cache : rejouer le quiz ne reconstruit rien
    });
    wrap = new THREE.Group();
    wrap.add(model.root);
    wrap.rotation.set(...spec.rot);
    wrap.userData.organ = model;
    wrap.userData.anatomy = name;
    _anatomy.set(name, wrap);
  }
  return wrap;
}

export const QUIZ_PROPS = [...Object.keys(ANATOMY), ...Object.keys(BUILDERS)];

/** Fabrique l'objet `name` (voir QUIZ_PROPS). Un nom inconnu donne un ballon, pour ne jamais planter. */
export function createQuizProp(name) {
  if (ANATOMY[name]) return anatomyProp(name);
  const build = BUILDERS[name];
  if (!build) {
    console.warn(`[QuizProps] objet inconnu « ${name} »`);
    return BUILDERS.balloon();
  }
  const obj = build();
  obj.name = `prop:${name}`;
  return obj;
}

/**
 * Construit à l'avance (une image à la fois, pour ne pas figer l'écran) les modèles anatomiques
 * des prochaines questions : quand l'enfant y arrive, ils sont déjà prêts.
 */
export function prewarmQuizProps(names) {
  const todo = [...new Set(names)].filter((n) => ANATOMY[n] && !_anatomy.has(n));
  const step = () => {
    const n = todo.shift();
    if (!n) return;
    anatomyProp(n);
    setTimeout(step, 30);
  };
  setTimeout(step, 300);
}

/** Petite vie propre à chaque objet (appelée à chaque image par le quiz). */
export function animateQuizProp(prop, dt, t) {
  const u = prop.userData;
  if (u.organ) {
    u.organ.animate(dt, t, true);                                  // battement, respiration, flexion du bras…
    const inner = u.organ.obj.userData;
    const k = 0.5 + 0.5 * Math.sin(t * 1.8);
    inner.setPupil?.(k);                                           // pupille qui s'ouvre et se ferme
    inner.setLook?.(Math.sin(t * 0.9) * 0.35, Math.sin(t * 0.6) * 0.15);
    inner.setOpen?.(0.1 + 0.45 * k);                               // la mâchoire parle
    if (u.anatomy === 'hand') inner.setGrip?.(0.15 + 0.5 * k);     // la main s'ouvre et se ferme
  }
  if (u.spin) prop.rotation.y += dt * 0.8;
}
