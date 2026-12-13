import { Mode } from '../../../three/activities/modes/Mode.js';
import { h } from '../../ui/dom.js';
import { FlowParticles } from '../../../three/world/FlowParticles.js';
import { smoothstep } from '../../utils/math.js';

/** Respiration guidée : les poumons se gonflent 4 s puis se dégonflent 4 s. Maintiens le bouton pendant que ça gonfle. */
export class BreatheMode extends Mode {
  start() {
    this.cycles = this.step.cycles ?? 3;
    this.inhale = this.step.inhale ?? 4;
    this.exhale = this.step.exhale ?? 4;
    this.cycle = 0;
    this.t = -1.5; // petit temps de préparation
    this.held = false;
    this.heldIn = 0;
    this.heldOut = 0;
    this.good = 0;
    this.level = 0;
    this.last = '';

    const hero = this.view.hero;
    hero.manual = true;
    const paths = hero.obj.userData.airPaths ?? [];
    this.flow = null;
    if (paths.length) {
      this.flow = new FlowParticles(paths, { color: 0xbfe9ff, perCurve: 8, size: 0.16, seed: 4 });
      hero.obj.add(this.flow.points);
    }

    this.button = h('button', { class: 'btn big-btn', type: 'button' }, 'Maintiens pour inspirer');
    const down = (e) => { e.preventDefault(); this.setHeld(true); };
    const up = () => this.setHeld(false);
    this.button.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => this.button.addEventListener(n, up));
    this.hud.setControls(h('div', { class: 'choice-row' }, this.button));
    this.hud.setCounter('Prépare-toi…');
    this.hud.say('Quand les poumons grossissent, maintiens le bouton (ou la touche Espace). Quand ils rapetissent, relâche.');
  }

  setHeld(v) {
    this.held = v;
    this.button.classList.toggle('is-held', v);
    this.button.textContent = v ? 'Inspire…' : 'Maintiens pour inspirer';
  }

  keyDown(e) { if (e.code === 'Space') { e.preventDefault?.(); this.setHeld(true); } }
  keyUp(e) { if (e.code === 'Space') this.setHeld(false); }

  /** Qualité d'un cycle : tenu pendant l'inspiration + relâché pendant l'expiration (0..1). Exposé pour les tests. */
  quality() { return (this.heldIn / this.inhale + (1 - this.heldOut / this.exhale)) / 2; }

  update(dt) {
    this.t += dt;
    if (this.t < 0) { this.hud.setCounter('Prépare-toi…'); return; }
    if (this.cycle >= this.cycles) return;

    const phaseIn = this.t < this.inhale;
    if (phaseIn) {
      this.level = smoothstep(0, 1, this.t / this.inhale);
      if (this.held) this.heldIn += dt;
    } else {
      this.level = 1 - smoothstep(0, 1, (this.t - this.inhale) / this.exhale);
      if (this.held) this.heldOut += dt;
    }
    this.view.hero.obj.userData.setBreath?.(this.level);
    this.flow?.update(dt, phaseIn ? 0.25 : -0.25);

    const left = Math.ceil(phaseIn ? this.inhale - this.t : this.inhale + this.exhale - this.t);
    const label = `${phaseIn ? 'Inspire' : 'Souffle'}… ${Math.max(1, left)}   (respiration ${this.cycle + 1} / ${this.cycles})`;
    if (label !== this.last) { this.last = label; this.hud.setCounter(label); }

    if (this.t >= this.inhale + this.exhale) this.endCycle();
  }

  endCycle() {
    const q = this.quality();
    if (q >= 0.6) {
      this.good += 1;
      this.activity.award();
      this.view.sparkle(this.view.hero.root.position, 0x4ab3e8);
      this.sfx('collect');
      this.hud.say('Super respiration !');
    } else {
      this.sfx('select');
      this.hud.say('Presque ! Maintiens le bouton seulement quand les poumons grossissent.');
    }
    this.cycle += 1;
    this.t = 0;
    this.heldIn = 0;
    this.heldOut = 0;
    if (this.cycle >= this.cycles) this.later(1.8, () => this.finish());
  }

  stop() {
    this.flow?.dispose();
    if (this.view.hero) { this.view.hero.manual = false; this.view.hero.obj.userData.setBreath?.(0); }
    super.stop();
  }
}
