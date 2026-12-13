import * as THREE from 'three';
import { shared } from '../../app/core/dispose.js';
import { mulberry32 } from '../../app/utils/noise.js';

/**
 * Briques de base low poly (aucun modèle externe nécessaire).
 * Les géométries et matériaux "cachés" sont réutilisés : des dizaines d'objets coûtent quelques buffers GPU.
 */
const geometries = new Map();
const materials = new Map();

export function cachedGeometry(key, build) {
  if (!geometries.has(key)) geometries.set(key, shared(build()));
  return geometries.get(key);
}

/** Matériau plat caché. Ne pas le modifier : utiliser dynamicMaterial pour ce qui change de couleur. */
export function lowPoly(color, { emissive = 0, emissiveIntensity = 0, opacity = 1, roughness = 0.85, metalness = 0 } = {}) {
  const key = [color, emissive, emissiveIntensity, opacity, roughness, metalness].join('|');
  if (!materials.has(key)) {
    materials.set(key, shared(new THREE.MeshStandardMaterial({
      color, emissive, emissiveIntensity, roughness, metalness, flatShading: true, transparent: opacity < 1, opacity,
    })));
  }
  return materials.get(key);
}

export function dynamicMaterial(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, metalness: 0, ...opts });
}

export function box(w, h, d) { return cachedGeometry(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)); }
export function cyl(rt, rb, h, seg = 8) { return cachedGeometry(`cyl:${rt}:${rb}:${h}:${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)); }
export function cone(r, h, seg = 6) { return cachedGeometry(`cone:${r}:${h}:${seg}`, () => new THREE.ConeGeometry(r, h, seg)); }
export function ico(r, detail = 0) { return cachedGeometry(`ico:${r}:${detail}`, () => new THREE.IcosahedronGeometry(r, detail)); }
export function capsule(r, len, seg = 6) { return cachedGeometry(`cap:${r}:${len}:${seg}`, () => new THREE.CapsuleGeometry(r, len, 2, seg)); }

/** Crée un mesh avec position / rotation / échelle en une ligne. */
export function put(geometry, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  if (typeof scale === 'number') m.scale.setScalar(scale); else m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** Déplace les sommets de façon déterministe (même position → même décalage, donc pas de fentes). */
export function jitterGeometry(geometry, amount, seed = 1) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = (Math.round(x * 100) * 73856093) ^ (Math.round(y * 100) * 19349663) ^ (Math.round(z * 100) * 83492791) ^ seed;
    const r = mulberry32(key);
    p.setXYZ(i, x + (r() - 0.5) * amount, y + (r() - 0.5) * amount, z + (r() - 0.5) * amount);
  }
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export function createCloud(scale = 1, seed = 1) {
  const r = mulberry32(seed);
  const g = new THREE.Group();
  const mat = lowPoly(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 });
  const puffs = 4 + Math.floor(r() * 3);
  for (let i = 0; i < puffs; i++) {
    const s = 1.2 + r() * 1.1;
    g.add(put(ico(1, 1), mat, { pos: [(i - puffs / 2) * 1.5 + r() * 0.4, r() * 0.6, (r() - 0.5) * 1.2], scale: [s * 1.2, s * 0.8, s], cast: false }));
  }
  g.scale.setScalar(scale);
  return g;
}

export function createRing(radius = 6, tube = 0.12, color = 0xffc94a) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  m.rotation.x = Math.PI / 2;
  return m;
}

/** Étoile dorée extrudée (récompense « organe découvert »). */
export function createStarMesh(size = 0.7, color = 0xffc94a) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size : size * 0.45;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: size * 0.3, bevelEnabled: false });
  geo.translate(0, 0, -size * 0.15);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.4, emissive: color, emissiveIntensity: 0.35 }));
  mesh.castShadow = true;
  return mesh;
}
