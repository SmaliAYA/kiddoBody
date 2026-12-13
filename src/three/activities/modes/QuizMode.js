import * as THREE from 'three';
import { Mode } from './Mode.js';
import { h, icon } from '../../../app/ui/dom.js';
import { mulberry32 } from '../../../app/utils/noise.js';
import { damp, easeOutBack } from '../../../app/utils/math.js';
import { disposeObject } from '../../../app/core/dispose.js';
import { createQuizProp, prewarmQuizProps, animateQuizProp } from '../../world/QuizProps.js';
import { cyl, dynamicMaterial } from '../../world/ProceduralObjects.js';

const PEDESTAL = [0x4ab3e8, 0xff6f91, 0xffc94a, 0x8f7cf0];
const RIGHT = new THREE.Color(0x3fbf6d);
const WRONG = new THREE.Color(0xc9d8dd);
const SPACING = 3.7;

/**
 * Quiz en 3D : pas de réponses écrites. Trois objets 3D flottent sur des socles colorés,
 * l'enfant touche le bon (ou appuie sur 1, 2, 3). On peut réessayer sans pénalité,
 * mais les points sont pour la première réponse.
 *
 * Scénario : `questions: [{ q, why, choices: [{ prop, label }, …] }]` — la bonne réponse est TOUJOURS
 * la première de la liste ; l'ordre affiché est mélangé. `label` sert au message « Bravo ! » et aux
 * lecteurs d'écran (boutons invisibles), il n'est pas affiché comme réponse à lire.
 */
export class QuizMode extends Mode {
  start() {
    this.rnd = mulberry32(7 + this.step.questions.length);
    this.qi = 0;
    this.points = 0;
    this.hover = -1;
    this.choices = [];
    this.hits = [];
    this._v = new THREE.Vector3();

    // Les objets vont directement dans la scène (pas dans le socle de l'organe, qui tourne avec lui).
    this.view.hero && (this.view.hero.root.visible = false);
    this.view.setRequiredWidth(SPACING * 3 + 1.6);
    this.stage = new THREE.Group();
    this.stage.position.set(0, 4.25, 1);
    this.view.scene.add(this.stage);
    this.hitGeo = new THREE.SphereGeometry(1.35, 10, 8);
    this.hitMat = new THREE.MeshBasicMaterial();

    this.prompt = h('p', { class: 'quiz-q' });
    this.listen = h('button', { class: 'icon-btn quiz-listen', type: 'button', 'aria-label': 'Réécouter la question', onClick: () => this.speak(this.current?.q.q) }, icon('soundOn'));
    this.a11y = h('div', { class: 'sr-only' });
    this.box = h('div', { class: 'quiz quiz-3d' }, h('div', { class: 'quiz-head' }, this.listen, this.prompt), h('p', { class: 'quiz-hint' }, 'Touche le bon objet !'), this.a11y);
    this.hud.setControls(this.box);
    this.showQuestion();
    prewarmQuizProps(this.step.questions.flatMap((q) => q.choices.map((c) => c.prop)));
  }

  _clearChoices() {
    for (const c of this.choices) {
      this.stage.remove(c.group);
      c.pedestal.material.dispose();
    }
    this.choices = [];
    this.hits = [];
  }

  showQuestion() {
    this._clearChoices();
    const q = this.step.questions[this.qi];
    const order = q.choices.map((_, i) => i).sort(() => this.rnd() - 0.5);
    this.current = { q, order, correct: order.indexOf(0), tries: 0, solved: false };
    this.hud.setCounter(`Question ${this.qi + 1} / ${this.step.questions.length}`);
    this.hud.say('');
    this.prompt.textContent = q.q;
    this.speak(q.q);

    const n = order.length;
    this.choices = order.map((idx, pos) => {
      const choice = q.choices[idx];
      const group = new THREE.Group();
      group.position.x = (pos - (n - 1) / 2) * SPACING;
      const color = new THREE.Color(PEDESTAL[pos % PEDESTAL.length]);
      const pedestal = new THREE.Mesh(cyl(1.15, 1.3, 0.35, 24), dynamicMaterial(color, { flatShading: false, roughness: 0.55, emissive: color, emissiveIntensity: 0.18 }));
      pedestal.position.y = -1.55;
      pedestal.receiveShadow = true;
      const holder = new THREE.Group();
      holder.add(createQuizProp(choice.prop));
      const hit = new THREE.Mesh(this.hitGeo, this.hitMat);
      hit.visible = false; // cliquable mais jamais dessiné
      hit.userData.pos = pos;
      group.add(pedestal, holder, hit);
      group.scale.setScalar(0.001);
      this.stage.add(group);
      this.hits.push(hit);
      return { group, holder, pedestal, base: color, label: choice.label, pos, appear: -pos * 0.12, state: 'idle', hoverT: 0, shake: 0, jump: 0 };
    });

    this.a11y.replaceChildren(...this.choices.map((c) =>
      h('button', { type: 'button', 'data-sound': 'none', onClick: () => this.answer(c.pos) }, `${c.pos + 1} : ${c.label}`)));
  }

  /** Répond avec la position affichée `pos`. Renvoie 'right' | 'wrong' | null. */
  answer(pos) {
    const c = this.current;
    const choice = this.choices[pos];
    if (!c || c.solved || !choice || choice.state === 'wrong') return null;
    if (pos === c.correct) {
      c.solved = true;
      if (c.tries === 0) { this.activity.award(); this.points += 1; this.sfx('collect'); } else this.sfx('select');
      choice.state = 'right';
      choice.pedestal.material.color.copy(RIGHT);
      choice.pedestal.material.emissive.copy(RIGHT);
      this.choices.forEach((o) => { if (o !== choice) o.state = 'fade'; });
      this.hud.say(`Bravo ! ${choice.label} ! ${c.q.why}`);
      this.speak(`Bravo ! ${choice.label} ! ${c.q.why}`);
      this.stage.updateMatrixWorld(true);
      this.view.burst.emit(choice.holder.getWorldPosition(this._v), 0x7ed9a0);
      this.later(2.8, () => this.next());
      return 'right';
    }
    c.tries += 1;
    choice.state = 'wrong';
    choice.shake = 1;
    choice.pedestal.material.color.copy(WRONG);
    choice.pedestal.material.emissive.set(0x000000);
    this.a11y.children[pos]?.setAttribute('disabled', '');
    this.sfx('oops');
    this.hud.say('Pas tout à fait… essaie un autre objet !');
    this.speak('Essaie un autre objet !');
    return 'wrong';
  }

  next() {
    this.qi += 1;
    if (this.qi >= this.step.questions.length) this.finish();
    else this.showQuestion();
  }

  _pick(e) {
    this.stage.updateMatrixWorld(true);
    return this.view.pick(e, this.hits)?.object.userData.pos ?? -1;
  }

  pointerMove(e) {
    this.hover = this.current?.solved ? -1 : this._pick(e);
    if (this.view.ctx?.canvas) this.view.ctx.canvas.style.cursor = this.hover >= 0 ? 'pointer' : '';
  }

  pointerDown(e) {
    const pos = this._pick(e);
    if (pos >= 0) this.answer(pos);
  }

  keyDown(e) {
    const n = Number(e.key);
    if (n >= 1 && n <= this.choices.length) this.answer(n - 1);
  }

  update(dt, t) {
    for (const c of this.choices) {
      c.appear += dt * 2.4;
      const pop = c.appear <= 0 ? 0.001 : Math.max(0.001, easeOutBack(c.appear));
      c.hoverT = damp(c.hoverT, this.hover === c.pos && c.state === 'idle' ? 1 : 0, 12, dt);
      let s = pop * (1 + 0.14 * c.hoverT);
      let y = Math.sin(t * 1.6 + c.pos * 1.3) * 0.12 + c.hoverT * 0.18;
      let x = 0;
      const prop = c.holder.children[0];
      c.holder.rotation.y = Math.sin(t * 0.8 + c.pos) * 0.45;
      if (prop) animateQuizProp(prop, dt, t);

      if (c.state === 'right') {
        c.jump = Math.min(1, c.jump + dt * 1.4);
        y += Math.sin(c.jump * Math.PI) * 0.9;
        c.holder.rotation.y += c.jump * Math.PI * 2;
        s *= 1 + 0.18 * Math.min(1, c.jump * 3);
      } else if (c.state === 'wrong') {
        c.shake = Math.max(0, c.shake - dt * 2.5);
        x = Math.sin(c.shake * 40) * 0.18 * c.shake;
        s *= 0.85;
        c.holder.rotation.z = damp(c.holder.rotation.z, 0.35, 6, dt);
      } else if (c.state === 'fade') {
        s *= 0.7;
      }
      c.holder.position.set(x, y, 0);
      c.group.scale.setScalar(s);
    }
  }

  stop() {
    this.speak(null);
    this._clearChoices();
    this.stage.removeFromParent();
    disposeObject(this.stage); // les objets du quiz sont partagés (cache) : seuls les restes non partagés sont libérés
    this.hitGeo.dispose();
    this.hitMat.dispose();
    if (this.view.hero) this.view.hero.root.visible = true;
    super.stop();
  }
}
