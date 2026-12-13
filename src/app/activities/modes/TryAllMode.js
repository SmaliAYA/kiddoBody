import { Mode } from '../../../three/activities/modes/Mode.js';
import { h } from '../../ui/dom.js';
import { FlowParticles } from '../../../three/world/FlowParticles.js';

/** Plusieurs boutons à essayer. Pour le cœur : repos / course, avec le sang qui circule plus ou moins vite. */
export class TryAllMode extends Mode {
  start() {
    this.tried = new Set();
    this.restoreKind = this.view.heroKind;
    if (this.step.hero && this.step.hero !== this.restoreKind) this.view.setHero(this.step.hero);
    const hero = this.view.hero;

    // Sang : rouge dans les artères, bleu dans les veines (courbes fournies par la bibliothèque d'organes).
    this.flows = [];
    const paths = hero.obj.userData.paths;
    if (paths) {
      const mk = (curves, color, seed) => {
        const f = new FlowParticles(curves, { color, perCurve: 9, size: 0.13, seed });
        hero.obj.add(f.points);
        this.flows.push(f);
      };
      mk([...paths.arteries, ...paths.pulmonaryBack], 0xff3b4f, 1);
      mk([...paths.veins, ...paths.pulmonaryOut], 0x4d78ff, 2);
    }
    this.speed = 0.2;
    hero.tempo = 1;

    this.buttons = this.step.actions.map((a) => h('button', { class: 'btn choice-btn', type: 'button', onClick: () => this.press(a.id) }, a.label));
    this.hud.setControls(h('div', { class: 'choice-row' }, this.buttons));
    this.hud.setCounter(`Essayé : 0 / ${this.step.actions.length}`);
  }

  press(id) {
    const a = this.step.actions.find((x) => x.id === id);
    if (!a) return false;
    this.view.hero.tempo = a.tempo;
    this.speed = 0.12 * a.tempo;
    this.hud.say(a.info);
    this.sfx('select');
    if (!this.tried.has(id)) {
      this.tried.add(id);
      this.activity.award();
      this.sfx('collect');
      this.buttons[this.step.actions.indexOf(a)].classList.add('is-done');
      this.hud.setCounter(`Essayé : ${this.tried.size} / ${this.step.actions.length}`);
      if (this.tried.size === this.step.actions.length) this.later(3, () => this.finish());
    }
    return true;
  }

  update(dt) { this.flows.forEach((f) => f.update(dt, this.speed)); }

  stop() {
    this.flows.forEach((f) => f.dispose());
    if (this.view.heroKind !== this.restoreKind && this.restoreKind) this.view.setHero(this.restoreKind);
    if (this.view.hero) this.view.hero.tempo = 1;
    super.stop();
  }
}
