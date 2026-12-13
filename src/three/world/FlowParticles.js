import * as THREE from 'three';
import { mulberry32 } from '../../app/utils/noise.js';

/** Petites particules qui circulent le long de courbes (sang dans les vaisseaux, air dans les bronches). */
export class FlowParticles {
  constructor(curves, { color = 0xffffff, perCurve = 10, size = 0.12, seed = 1, texture = null } = {}) {
    const rnd = mulberry32(seed);
    this.curves = curves;
    this.n = curves.length * perCurve;
    this.per = perCurve;
    this.offsets = Float32Array.from({ length: this.n }, () => rnd());
    this.time = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      color, size, map: texture, transparent: true, depthWrite: false, depthTest: false, opacity: 0.95,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this._v = new THREE.Vector3();
    this.update(0, 0);
  }

  /** `speed` en tours de courbe par seconde ; négatif = sens inverse. */
  update(dt, speed) {
    this.time += dt * speed;
    const pos = this.points.geometry.attributes.position;
    for (let i = 0; i < this.n; i++) {
      const curve = this.curves[Math.floor(i / this.per)];
      let t = (this.offsets[i] + this.time) % 1;
      if (t < 0) t += 1;
      curve.getPointAt(t, this._v);
      pos.setXYZ(i, this._v.x, this._v.y, this._v.z);
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
