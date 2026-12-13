import * as THREE from 'three';
import { Mode } from './Mode.js';
import { mulberry32 } from '../../../app/utils/noise.js';
import { easeOutCubic } from '../../../app/utils/math.js';

/** Bulles d'oxygène (bleues) à attraper pour les envoyer aux poumons ; la poussière grise, on la laisse passer. */
export class BubblesMode extends Mode {
  start() {
    this.rnd = mulberry32(99);
    this.target = this.step.target ?? 8;
    this.count = 0;
    this.bubbles = [];
    this.spawnIn = 0.4;
    this.finished = false;
    this.oxyMat = new THREE.MeshStandardMaterial({ color: 0x5cc8ff, emissive: 0x2a9fe8, emissiveIntensity: 0.55, transparent: true, opacity: 0.85, roughness: 0.2 });
    this.dustMat = new THREE.MeshStandardMaterial({ color: 0x8d949a, flatShading: true, roughness: 1 });
    this.oxyGeo = new THREE.SphereGeometry(0.5, 20, 14);
    this.dustGeo = new THREE.IcosahedronGeometry(0.5, 0);
    this.hitGeo = new THREE.SphereGeometry(0.85, 8, 6);
    this.hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.hits = [];
    this.hud.setCounter(`Oxygène : 0 / ${this.target}`);
  }

  /** Crée une bulle. `kind` = 'oxygen' | 'dust'. Exposé pour les tests. */
  spawn(kind, x = (this.rnd() - 0.5) * 9) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(kind === 'oxygen' ? this.oxyGeo : this.dustGeo, kind === 'oxygen' ? this.oxyMat : this.dustMat);
    const hit = new THREE.Mesh(this.hitGeo, this.hitMat);
    hit.userData.bubble = g;
    hit.visible = false;
    g.add(body, hit);
    g.position.set(x, -3.6, 1.5 + this.rnd() * 2.2);
    g.scale.setScalar(kind === 'oxygen' ? 1 : 1.15);
    g.userData = { kind, speed: 0.9 + this.rnd() * 0.7, phase: this.rnd() * 6, state: 'rise', t: 0, body, hit };
    this.group.add(g);
    this.bubbles.push(g);
    this.hits.push(hit);
    return g;
  }

  _remove(b) {
    this.group.remove(b);
    this.bubbles = this.bubbles.filter((x) => x !== b);
    this.hits = this.hits.filter((x) => x !== b.userData.hit);
  }

  pointerMove(e) {
    const over = this.view.pick(e, this.hits);
    if (this.view.ctx?.canvas) this.view.ctx.canvas.style.cursor = over ? 'pointer' : '';
  }

  pointerDown(e) {
    const hit = this.view.pick(e, this.hits);
    if (hit) this.touch(hit.object.userData.bubble);
  }

  /** Touche une bulle (clic réel ou test). */
  touch(b) {
    if (!b || b.userData.state !== 'rise') return null;
    if (b.userData.kind === 'oxygen') {
      b.userData.state = 'collect';
      b.userData.t = 0;
      b.userData.from = b.position.clone();
      this.hits = this.hits.filter((x) => x !== b.userData.hit);
      this.count += 1;
      this.activity.award();
      this.sfx('pop');
      this.hud.setCounter(`Oxygène : ${Math.min(this.count, this.target)} / ${this.target}`);
      if (this.count >= this.target && !this.finished) {
        this.finished = true;
        this.hud.say('Bravo ! Les poumons ont plein d’oxygène !');
        this.later(1.8, () => this.finish());
      }
      return 'oxygen';
    }
    b.userData.state = 'pop';
    b.userData.t = 0;
    this.hits = this.hits.filter((x) => x !== b.userData.hit);
    this.sfx('oops');
    this.hud.say('Oups, c’est de la poussière ! Les poumons n’en veulent pas : laisse-la passer.');
    return 'dust';
  }

  update(dt, t) {
    if (!this.finished) {
      this.spawnIn -= dt;
      const oxy = this.bubbles.filter((b) => b.userData.kind === 'oxygen' && b.userData.state === 'rise').length;
      if (this.spawnIn <= 0) {
        this.spawn(this.rnd() < 0.68 || oxy < 2 ? 'oxygen' : 'dust');
        this.spawnIn = 0.75 + this.rnd() * 0.5;
      }
    }
    for (const b of [...this.bubbles]) {
      const u = b.userData;
      if (u.state === 'rise') {
        b.position.y += u.speed * dt;
        b.position.x += Math.sin(t * 1.3 + u.phase) * 0.35 * dt;
        u.body.rotation.y += dt;
        if (b.position.y > 6.2) this._remove(b);
      } else if (u.state === 'collect') {
        u.t += dt / 0.45;
        const k = easeOutCubic(u.t);
        b.position.lerpVectors(u.from, new THREE.Vector3(0, 0, 0.3), k);
        b.scale.setScalar(Math.max(0.01, 1 - k * 0.8));
        if (u.t >= 1) { this.view.sparkle(new THREE.Vector3(0, 0, 0.3), 0x5cc8ff); this._remove(b); }
      } else if (u.state === 'pop') {
        u.t += dt / 0.25;
        b.scale.setScalar(1.15 + u.t * 0.8);
        if (u.t >= 1) this._remove(b);
      }
    }
  }

  stop() {
    [this.oxyMat, this.dustMat, this.hitMat].forEach((m) => m.dispose());
    [this.oxyGeo, this.dustGeo, this.hitGeo].forEach((g) => g.dispose());
    super.stop();
  }
}
