import * as THREE from 'three';
import { disposeObject } from '../../../app/core/dispose.js';

/**
 * Un « mode » = une façon de jouer une étape (explorer, quiz, rythme…).
 * ctx = { view, activity, hud, sfx, step }. Un mode ajoute ses objets 3D à view.slot (repère de l'organe),
 * pilote l'interface via hud.say / hud.setCounter / hud.setControls, et appelle finish() quand c'est fini.
 */
export class Mode {
  constructor(ctx) {
    this.ctx = ctx;
    this.view = ctx.view;
    this.activity = ctx.activity;
    this.hud = ctx.hud;
    this.step = ctx.step;
    this.sfx = ctx.sfx ?? (() => {});
    this.speak = ctx.speak ?? (() => {}); // lit un texte à voix haute (null = se taire)
    this.group = new THREE.Group();
    this.view.slot.add(this.group);
    this.done = false;
    this.timers = [];
  }

  start() {}
  update(/* dt, t */) {}
  pointerDown(/* e */) {}
  pointerMove(/* e */) {}
  keyDown(/* e */) {}
  keyUp(/* e */) {}

  /** Appelle fn dans `seconds` secondes de jeu (s'arrête pendant la pause, annulé quand le mode s'arrête). */
  later(seconds, fn) { this.timers.push({ left: seconds, fn }); }
  _tick(dt) {
    for (const t of this.timers) t.left -= dt;
    const due = this.timers.filter((t) => t.left <= 0);
    this.timers = this.timers.filter((t) => t.left > 0);
    due.forEach((t) => t.fn());
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.activity.completeStep();
  }

  stop() {
    this.timers.length = 0;
    this.group.removeFromParent();
    disposeObject(this.group);
    this.hud.setControls(null);
    this.hud.setCounter('');
  }
}
