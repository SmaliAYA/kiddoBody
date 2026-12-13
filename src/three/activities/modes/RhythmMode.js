import * as THREE from 'three';
import { Mode } from './Mode.js';
import { h } from '../../../app/ui/dom.js';

const PERFECT = 0.16; // secondes d'écart tolérées pour un « parfait »
const CLOSE = 0.32;   // « presque »

/** Jeu du rythme : appuie quand le cercle touche le cœur (boum !). */
export class RhythmMode extends Mode {
  start() {
    this.bpm = this.step.bpm ?? 70;
    this.period = 60 / this.bpm;
    this.total = this.step.count ?? 8;
    this.lead = 2; // 2 battements pour se mettre dans le rythme
    this.clock = 0;
    this.beats = Array.from({ length: this.total }, (_, i) => ({ time: (this.lead + i + 0.1) * this.period, judged: false }));
    this.good = 0;
    this.finished = false;

    this.view.hero.tempo = 0; // c'est ce mode qui pilote le battement du cœur
    const radius = 1.5;
    this.target = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 }));
    this.closing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.09, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffc94a, depthTest: false, transparent: true }));
    [this.target, this.closing].forEach((m) => { m.renderOrder = 10; this.group.add(m); });
    this.radius = radius;

    this.button = h('button', { class: 'btn big-btn', type: 'button', onPointerdown: (e) => { e.preventDefault(); this.tap(); } }, 'BOUM !');
    this.hud.setControls(h('div', { class: 'choice-row' }, this.button));
    this.hud.setCounter(`Rythme : 0 / ${this.total}`);
    this.hud.say('Écoute le cœur, puis appuie quand le cercle doré touche le cercle blanc.');
  }

  /** Temps de jeu courant (secondes). Exposé pour les tests. */
  get now() { return this.clock; }

  tap() {
    if (this.finished) return null;
    const beat = this.beats.find((b) => !b.judged && Math.abs(b.time - this.clock) <= CLOSE);
    if (!beat) { this.hud.say('Pas encore ! Attends que le cercle doré arrive.'); this.sfx('oops'); return 'early'; }
    beat.judged = true;
    const err = Math.abs(beat.time - this.clock);
    if (err <= PERFECT) {
      this.good += 1;
      this.activity.award();
      this.view.sparkle(new THREE.Vector3(0, 0, 0.5), 0xff6f91);
      this.sfx('collect');
      this.hud.say('Parfait ! Boum !');
      this._afterJudge();
      return 'perfect';
    }
    this.sfx('select');
    this.hud.say(this.clock < beat.time ? 'Presque ! Un tout petit peu trop tôt.' : 'Presque ! Un tout petit peu trop tard.');
    this._afterJudge();
    return 'close';
  }

  _afterJudge() {
    this.hud.setCounter(`Rythme : ${this.good} / ${this.total}`);
    this._checkEnd();
  }

  _checkEnd() {
    if (!this.finished && this.beats.every((b) => b.judged)) {
      this.finished = true;
      this.later(1.6, () => this.finish());
    }
  }

  pointerDown(e) { if (e.target === this.view.ctx?.canvas) this.tap(); }
  keyDown(e) { if (e.code === 'Space') { e.preventDefault?.(); this.tap(); } }

  update(dt) {
    this.clock += dt;
    const hero = this.view.hero;
    hero.phase = (this.clock * this.bpm) / 60 / 1.2; // le cœur de la bibliothèque bat à 1,2 cycle par unité de phase
    const next = this.beats.find((b) => !b.judged);
    if (next) {
      const k = THREE.MathUtils.clamp((next.time - this.clock) / this.period, 0, 1.2);
      this.closing.scale.setScalar(1 + k * 1.6);
      this.closing.material.opacity = 0.25 + 0.75 * (1 - Math.min(1, k));
      this.closing.visible = true;
    } else this.closing.visible = false;
    this.target.quaternion.copy(this.view.camera.quaternion);
    this.closing.quaternion.copy(this.view.camera.quaternion);
    // Battement manqué : on le compte comme essayé sans points, et on continue.
    for (const b of this.beats) {
      if (!b.judged && this.clock > b.time + CLOSE) { b.judged = true; this.hud.say('On réessaie au prochain boum !'); this._afterJudge(); }
    }
  }

  stop() { if (this.view.hero) this.view.hero.tempo = 1; super.stop(); }
}
