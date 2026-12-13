import * as THREE from 'three';
import { mulberry32 } from '../../app/utils/noise.js';

let spriteTexture = null;
/** Petit point lumineux rond généré par code (pas de fichier image). */
function sprite() {
  if (spriteTexture) return spriteTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  spriteTexture = new THREE.CanvasTexture(c);
  spriteTexture.colorSpace = THREE.SRGBColorSpace;
  return spriteTexture;
}

export function disposeParticleTexture() { spriteTexture?.dispose(); spriteTexture = null; }

/** Confettis qui flottent doucement dans une zone (décor du menu et du labo). */
export class Confetti {
  constructor({ count = 120, size = new THREE.Vector3(24, 10, 16), center = new THREE.Vector3(), seed = 3, pointSize = 0.28 } = {}) {
    const rnd = mulberry32(seed);
    this.size = size;
    this.center = center;
    const palette = [0xff6f91, 0x4ab3e8, 0xffc94a, 0x8f7cf0, 0x7ed9a0].map((h) => new THREE.Color(h));
    const geo = new THREE.BufferGeometry();
    this.base = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.base.set([(rnd() - 0.5) * size.x, rnd() * size.y, (rnd() - 0.5) * size.z], i * 3);
      this.phase[i] = rnd() * 10;
      const c = palette[i % palette.length];
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.base), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: pointSize, map: sprite(), vertexColors: true, transparent: true, depthWrite: false, opacity: 0.9,
    }));
    this.points.position.copy(center);
    this.points.frustumCulled = false;
  }

  update(t) {
    const pos = this.points.geometry.attributes.position;
    for (let i = 0; i < this.phase.length; i++) {
      const ph = this.phase[i];
      pos.setXYZ(
        i,
        this.base[i * 3] + Math.sin(t * 0.4 + ph) * 0.6,
        (this.base[i * 3 + 1] + t * 0.25 + ph) % this.size.y,
        this.base[i * 3 + 2] + Math.cos(t * 0.35 + ph) * 0.6,
      );
    }
    pos.needsUpdate = true;
  }
}

/** Explosion d'étincelles (un organe vient d'être découvert). Un seul pool réutilisé, aucune allocation en jeu. */
export class SparkleBurst {
  constructor(max = 70) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.55, map: sprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.active = false;
  }

  emit(origin, color) {
    const c = new THREE.Color(color);
    const mix = new THREE.Color(0xffffff);
    for (let i = 0; i < this.max; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2, speed = 2 + Math.random() * 4;
      this.pos.set([origin.x, origin.y, origin.z], i * 3);
      this.vel.set([Math.cos(a) * Math.cos(e) * speed, Math.sin(e) * speed + 1.5, Math.sin(a) * Math.cos(e) * speed], i * 3);
      const k = new THREE.Color().copy(c).lerp(mix, Math.random() * 0.5);
      this.base.set([k.r, k.g, k.b], i * 3);
      this.life[i] = 0.9 + Math.random() * 0.7;
    }
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    let alive = false;
    for (let i = 0; i < this.max; i++) {
      const l = this.life[i] - dt;
      this.life[i] = l;
      const f = Math.max(0, Math.min(1, l));
      if (l > 0) alive = true;
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        this.vel[j] *= 1 - 1.4 * dt;
        this.pos[j] += this.vel[j] * dt;
        this.col[j] = this.base[j] * f; // additive blending: darker = more transparent
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    if (!alive) { this.active = false; this.col.fill(0); this.points.geometry.attributes.color.needsUpdate = true; }
  }
}
