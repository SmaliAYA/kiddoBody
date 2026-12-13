import * as THREE from 'three';
import {
  setOrganDetail, createHeart, createLungs, createRespiratorySystem, createBrain, createArm, createDigestiveSystem,
  createCirculatorySystem, createAlveoli, createBodyShell, createInternalOrgans, createMuscle, createLiver, createMouth,
  createStomach,
} from './organsLib.js';
import { createEye, createNose, createEar, createEarAnatomy, createHand, createMouthAnatomy } from './organsSenses.js';

/**
 * Pont entre la bibliothèque d'organes (organsLib.js, fournie dans kiddobody.zip) et le jeu.
 *   - Blendable : sait passer un organe de « fantôme gris » (pas encore découvert) à « couleurs vives »,
 *                 et l'animer (battement, respiration, flexion du bras, lueur du cerveau).
 *   - OrganModel : un Blendable centré et mis à l'échelle, avec des points d'accroche (hotspots).
 */

const GHOST = new THREE.Color(0xcdd8de);

export const FACTORIES = {
  heart: createHeart, lungs: createLungs, respiratory: createRespiratorySystem, brain: createBrain, arm: createArm,
  digestive: createDigestiveSystem, circulatory: createCirculatorySystem, alveoli: createAlveoli, muscle: createMuscle,
  liver: createLiver, mouth: createMouth, stomach: createStomach,
  // organes des sens (organsSenses.js, construits par champs de distance avec sdf.js)
  eye: createEye, eyeCutaway: () => createEye({ cutaway: true, iris: 'blue' }),
  nose: createNose, noseStructure: () => createNose({ structure: true }),
  ear: createEar, earAnatomy: createEarAnatomy,
  hand: createHand, handSkeleton: () => createHand({ skeleton: true }),
  mouthAnatomy: createMouthAnatomy,
};

export class Blendable {
  constructor(obj, { glow = false } = {}) {
    this.obj = obj;
    this.glow = glow;
    this.manual = false; // true : un mode de jeu pilote lui-même la respiration / la flexion
    this.phase = 0;
    this.tempo = 1;
    this.blend = 1;
    this.mats = [];
    const seen = new Set();
    obj.traverse((c) => {
      if (!c.isMesh) return;
      [].concat(c.material).forEach((m) => {
        if (seen.has(m)) return;
        seen.add(m);
        this.mats.push({ m, color: m.color.clone(), opacity: m.opacity, depthWrite: m.depthWrite, transparent: m.transparent });
        // Correction : l'intensité par défaut vaut 1, donc le cerveau « fantôme » brillait en rose vif avant d'être découvert.
        if (glow && m.emissive) { m.emissive.set(0xff7aa8); m.emissiveIntensity = 0; }
      });
    });
  }

  /**
   * 0 = fantôme gris translucide, 1 = couleurs vives.
   * Correction : avant, TOUS les matériaux étaient forcés en « transparent » pour toujours. Résultat : les organes
   * opaques passaient dans la liste triée des objets transparents (ordre de dessin faux, organes qui clignotent
   * ou se voient à travers les autres) et le GPU perdait le test de profondeur précoce.
   * Maintenant un organe n'est transparent que pendant qu'il est fantôme ou en train de s'allumer.
   */
  setBlend(b) {
    this.blend = b;
    const solid = b >= 0.999;
    for (const e of this.mats) {
      e.m.color.lerpColors(GHOST, e.color, b);
      e.m.opacity = e.opacity * (0.5 + 0.5 * b);
      e.m.depthWrite = solid ? e.depthWrite : false;
      const transparent = e.transparent || !solid;
      if (e.m.transparent !== transparent) {
        e.m.transparent = transparent;
        e.m.needsUpdate = true; // le programme (déjà en cache après la 1re fois) change : opaque ⇄ transparent
      }
    }
  }

  /** `awake` = l'organe est découvert → il vit. `tempo` accélère le battement (cœur). */
  animate(dt, t, awake = true) {
    this.phase += dt * this.tempo;
    const u = this.obj.userData;
    if (awake && !this.manual) {
      u.update?.(this.phase);
      u.setBreath?.(0.5 + 0.5 * Math.sin(t * 1.4));
      u.setBend?.(0.5 + 0.5 * Math.sin(t * 1.3));
    }
    if (awake) {
      if (this.manual) u.update?.(this.phase);
      if (this.glow) for (const e of this.mats) if (e.m.emissive) e.m.emissiveIntensity = 0.15 + 0.12 * Math.sin(t * 2.2);
    } else if (this.glow && this.mats[0]?.m.emissiveIntensity) {
      for (const e of this.mats) if (e.m.emissive) e.m.emissiveIntensity = 0;
    }
  }

  dispose() {
    this.obj.traverse((c) => {
      c.geometry?.dispose();
      [].concat(c.material ?? []).forEach((m) => m.dispose());
    });
  }
}

export class OrganModel extends Blendable {
  constructor(obj, { size = 4, glow = false } = {}) {
    super(obj, { glow });
    this.root = new THREE.Group();
    this.root.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const dims = box.getSize(new THREE.Vector3());
    const k = size / Math.max(dims.x, dims.y, dims.z, 1e-6);
    const c = box.getCenter(new THREE.Vector3());
    obj.scale.multiplyScalar(k);
    obj.position.copy(c).multiplyScalar(-k);
    /** Boîte englobante dans le repère de `root` (centrée sur 0). */
    this.box = new THREE.Box3(box.min.clone().sub(c).multiplyScalar(k), box.max.clone().sub(c).multiplyScalar(k));
  }

  /** Convertit un point des coordonnées de la bibliothèque (organsLib) vers le repère de `root`. */
  localPoint(x, y, z, target = new THREE.Vector3()) {
    return target.set(x, y, z).multiplyScalar(this.obj.scale.x).add(this.obj.position);
  }

  /** Point à (fx, fy, fz) ∈ [0,1]³ de la boîte englobante, dans le repère de root (sert à poser les hotspots). */
  pointAt(fx, fy, fz, target = new THREE.Vector3()) {
    return target.set(
      this.box.min.x + (this.box.max.x - this.box.min.x) * fx,
      this.box.min.y + (this.box.max.y - this.box.min.y) * fy,
      this.box.min.z + (this.box.max.z - this.box.min.z) * fz,
    );
  }
}

/** Fabrique un organe de la bibliothèque. `detail` < 1 allège les maillages (petites vues, mobiles). */
export function createOrganModel(kind, { detail = 1, size = 4 } = {}) {
  const factory = FACTORIES[kind];
  if (!factory) throw new Error(`Organe inconnu : ${kind}`);
  setOrganDetail(detail);
  try {
    return new OrganModel(factory(), { size, glow: kind === 'brain' });
  } finally {
    setOrganDetail(1);
  }
}

/** Quel modèle sert d'organe « vedette » pour chaque station. */
export const STATION_KIND = { heart: 'heart', lungs: 'respiratory', brain: 'brain', muscles: 'arm', digestion: 'digestive' };

class Parts {
  constructor(list) { this.list = list; }
  setBlend(b) { this.list.forEach((p) => p.setBlend(b)); }
  animate(dt, t, awake) { this.list.forEach((p) => p.animate(dt, t, awake)); }
  get blend() { return this.list[0].blend; }
  set tempo(v) { this.list.forEach((p) => { p.tempo = v; }); }
}

/**
 * Enfant « hologramme » : enveloppe transparente + organes internes de la bibliothèque + deux bras.
 * `parts[idStation]` permet d'allumer chaque organe séparément.
 */
export function createBodyHologram({ detail = 0.4, height = 5.2 } = {}) {
  setOrganDetail(detail);
  let shell, internals, armL, armR;
  try {
    shell = createBodyShell();
    internals = createInternalOrgans();
    armL = createArm();
    armR = createArm();
  } finally {
    setOrganDetail(1);
  }
  armL.position.set(0.62, 1.3, 0);
  armR.position.set(-0.62, 1.3, 0);

  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(shell, internals, armL, armR);
  const s = height / 4.55; // la bibliothèque mesure ≈ 4,55 unités des pieds au sommet de la tête
  inner.scale.setScalar(s);
  inner.position.y = 2.3 * s;
  root.add(inner);

  const get = (name) => internals.getObjectByName(name);
  const parts = {
    heart: new Blendable(get('heart')),
    lungs: new Blendable(get('respiratoire')),
    brain: new Blendable(get('brain'), { glow: true }),
    digestion: new Blendable(get('digestif')),
    muscles: new Parts([new Blendable(armL), new Blendable(armR)]),
  };
  return {
    root, shell, parts,
    setAll(b) { Object.values(parts).forEach((p) => p.setBlend(b)); },
    animateAll(dt, t) { Object.values(parts).forEach((p) => p.animate(dt, t, true)); },
    dispose() { root.traverse((c) => { c.geometry?.dispose(); [].concat(c.material ?? []).forEach((m) => m.dispose()); }); },
  };
}
