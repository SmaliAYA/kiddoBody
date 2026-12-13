import * as THREE from 'three';
import { Mode } from './Mode.js';

/** Touche les boutons dorés posés sur l'organe : chacun révèle une partie et son rôle. */
export class ExploreMode extends Mode {
  start() {
    this.found = new Set();
    this.markers = [];
    this.hits = [];
    const hero = this.view.hero;
    const gold = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.95, depthTest: false });
    const ringGeo = new THREE.TorusGeometry(0.34, 0.04, 6, 24);
    for (const h of this.step.hotspots) {
      const g = new THREE.Group();
      g.position.copy(hero.localPoint(...h.at));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), gold.clone());
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      [dot, ring].forEach((m) => { m.renderOrder = 10; });
      hit.userData.hotspot = h.id;
      hit.visible = false; // cliquable sans être dessiné
      g.add(dot, ring, hit);
      g.userData = { hot: h, dot, ring, hit, phase: Math.random() * 6 };
      this.group.add(g);
      this.markers.push(g);
      this.hits.push(hit);
    }
    this.hud.setCounter(`Découvert : 0 / ${this.markers.length}`);
  }

  _markerFor(hit) { return this.markers.find((m) => m.userData.hit === hit); }

  pointerMove(e) {
    const over = this.view.pick(e, this.hits);
    if (this.view.ctx?.canvas) this.view.ctx.canvas.style.cursor = over ? 'pointer' : '';
  }

  pointerDown(e) {
    const hit = this.view.pick(e, this.hits);
    if (hit) this.discover(hit.object.userData.hotspot);
  }

  /** Découvre une partie (appelé par un clic, ou directement par les tests). */
  discover(id) {
    const marker = this.markers.find((m) => m.userData.hot.id === id);
    if (!marker || this.found.has(id)) return false;
    const { hot, dot } = marker.userData;
    this.found.add(id);
    this.activity.award();
    this.view.sparkle(marker.position);
    this.sfx('collect');
    dot.material.color.set(0x7ed9a0);
    this.hud.say(`${hot.label} : ${hot.info}`);
    this.hud.setCounter(`Découvert : ${this.found.size} / ${this.markers.length}`);
    if (hot.inset) this.view.showInset(hot.inset);
    if (this.found.size === this.markers.length) this.later(3.2, () => this.finish());
    return true;
  }

  update(dt, t) {
    for (const m of this.markers) {
      const done = this.found.has(m.userData.hot.id);
      const s = done ? 0.7 : 1 + Math.sin(t * 4 + m.userData.phase) * 0.14;
      m.userData.dot.scale.setScalar(s);
      m.userData.ring.scale.setScalar(done ? 0.6 : 1 + Math.sin(t * 4 + m.userData.phase + 1) * 0.2);
      m.userData.ring.quaternion.copy(this.view.camera.quaternion);
      m.userData.ring.visible = !done;
    }
  }
}
