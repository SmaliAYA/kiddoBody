import * as THREE from 'three';
import { Mode } from './Mode.js';
import { h } from '../../../app/ui/dom.js';

/** Plie ton bras : un curseur plie le coude, le biceps gonfle et le triceps se relâche. */
export class BendMode extends Mode {
  start() {
    this.reps = this.step.reps ?? 3;
    this.done_ = 0;
    this.stage = 'low'; // low → high → low = une répétition
    const hero = this.view.hero;
    hero.manual = true;
    this.k = 0;
    this.slider = h('input', { type: 'range', min: '0', max: '100', step: '1', value: '0', 'aria-label': 'Plier le bras' });
    this.slider.addEventListener('input', () => this.setBend(Number(this.slider.value) / 100));
    this.hud.setControls(h('div', { class: 'slider-box' }, h('span', {}, 'Tendu'), this.slider, h('span', {}, 'Plié')));
    this.hud.setCounter(`Répétitions : 0 / ${this.reps}`);
    this.hud.say('Glisse le curseur vers la droite pour plier le bras, puis vers la gauche pour le tendre.');
    hero.obj.userData.setBend?.(0);
  }

  /** Règle la flexion (0 = tendu, 1 = plié) et détecte les répétitions complètes. */
  setBend(k) {
    this.k = THREE.MathUtils.clamp(k, 0, 1);
    this.view.hero.obj.userData.setBend?.(this.k);
    if (this.stage === 'low' && this.k > 0.85) {
      this.stage = 'high';
      this.hud.say('Le biceps se raccourcit et gonfle : il tire sur l’os ! Maintenant, tends le bras.');
    } else if (this.stage === 'high' && this.k < 0.15) {
      this.stage = 'low';
      this.done_ += 1;
      this.activity.award();
      this.sfx('collect');
      this.view.sparkle(new THREE.Vector3(0, -0.5, 0.5), 0x2fbf8f);
      this.hud.setCounter(`Répétitions : ${this.done_} / ${this.reps}`);
      this.hud.say(this.done_ >= this.reps ? 'Bravo, tu es fort comme un champion !' : 'Une de plus ! Encore !');
      if (this.done_ >= this.reps) this.later(1.8, () => this.finish());
    }
  }

  stop() {
    if (this.view.hero) { this.view.hero.manual = false; this.view.hero.obj.userData.setBend?.(0); }
    super.stop();
  }
}
