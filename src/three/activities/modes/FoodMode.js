import * as THREE from 'three';
import { Mode } from './Mode.js';
import { easeOutCubic } from '../../../app/utils/math.js';

/** Le grand voyage : une boule de nourriture suit le tube digestif ; touche-la pour la faire avancer d'étape en étape. */
export class FoodMode extends Mode {
  start() {
    const hero = this.view.hero;
    this.curve = hero.obj.userData.foodPath;
    const k = hero.obj.scale.x;
    const samples = this.curve.getSpacedPoints(800);

    // Pour chaque arrêt, on cherche le point du chemin le plus proche de l'organe correspondant.
    let prev = 0;
    this.stops = this.step.stops.map((s, i, all) => {
      let best = prev, bd = Infinity;
      if (i === all.length - 1) best = samples.length - 1;
      else {
        const a = new THREE.Vector3(...s.anchor);
        for (let j = prev; j < samples.length; j++) { const d = samples[j].distanceToSquared(a); if (d < bd) { bd = d; best = j; } }
      }
      prev = Math.min(samples.length - 1, Math.max(best, prev));
      return { ...s, t: prev / (samples.length - 1) };
    });

    this.food = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.2 / k, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0xff8a00, emissiveIntensity: 0.4, roughness: 0.4 }));
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.7 / k, 8, 6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    hit.visible = false;
    body.material.depthTest = false;
    body.renderOrder = 10;
    this.food.add(body, hit);
    this.body = body;
    this.hit = hit;
    hero.obj.add(this.food);
    this.t = 0;
    this.pos = this.curve.getPointAt(0).add(new THREE.Vector3(0.03 / k * 4, 0.1 / k * 2, 0.1 / k));
    this.food.position.copy(this.pos);
    this.index = 0; // prochain arrêt à atteindre
    this.move = null;
    this.hud.setCounter(`Étapes : 0 / ${this.stops.length}`);
    this.hud.say('Touche la boule de nourriture pour la faire avancer !');
  }

  pointerMove(e) {
    const over = this.view.pick(e, [this.hit]);
    if (this.view.ctx?.canvas) this.view.ctx.canvas.style.cursor = over ? 'pointer' : '';
  }

  pointerDown(e) { if (this.view.pick(e, [this.hit])) this.advance(); }

  /** Fait avancer la nourriture jusqu'à l'arrêt suivant. Renvoie false si elle est déjà en route ou arrivée. */
  advance() {
    if (this.move || this.index >= this.stops.length) return false;
    this.move = { from: this.t, to: this.stops[this.index].t, e: 0, stop: this.stops[this.index] };
    this.sfx('select');
    return true;
  }

  update(dt, t) {
    this.body.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
    if (!this.move) return;
    const m = this.move;
    m.e = Math.min(1, m.e + dt / 1.4);
    this.t = m.from + (m.to - m.from) * easeOutCubic(m.e);
    this.food.position.copy(this.curve.getPointAt(Math.min(1, Math.max(0, this.t))));
    if (m.e >= 1) {
      this.move = null;
      this.index += 1;
      this.activity.award();
      this.sfx('collect');
      this.view.sparkle(this.view.hero.root.position, 0xffb02e);
      this.hud.say(`${m.stop.label} : ${m.stop.info}`);
      this.hud.setCounter(`Étapes : ${this.index} / ${this.stops.length}`);
      if (this.index >= this.stops.length) this.later(3, () => this.finish());
    }
  }

  stop() {
    this.food.removeFromParent();
    this.body.geometry.dispose(); this.body.material.dispose();
    this.hit.geometry.dispose(); this.hit.material.dispose();
    super.stop();
  }
}
