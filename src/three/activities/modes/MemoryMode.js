import * as THREE from 'three';
import { Mode } from './Mode.js';
import { mulberry32 } from '../../../app/utils/noise.js';
import { createCardTexture, createCardBackTexture } from '../../world/CardIcons.js';
import { easeOutCubic } from '../../../app/utils/math.js';

/** Jeu de mémoire : retourne deux cartes, trouve les paires identiques. */
export class MemoryMode extends Mode {
  start() {
    this.view.hero.root.visible = false;
    this.view.setRequiredWidth(11);
    const ids = this.step.pairs;
    const rnd = mulberry32(5);
    const deck = [...ids, ...ids].map((id) => ({ id, r: rnd() })).sort((a, b) => a.r - b.r).map((c) => c.id);

    const back = new THREE.MeshStandardMaterial({ map: createCardBackTexture('#8f7cf0'), roughness: 0.5 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    this.cards = [];
    this.hits = [];
    const cols = 4;
    deck.forEach((id, i) => {
      const face = new THREE.MeshStandardMaterial({ map: createCardTexture(id), roughness: 0.5 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.1), [edge, edge, edge, edge, back, face]);
      mesh.castShadow = true;
      const pivot = new THREE.Group();
      pivot.add(mesh);
      pivot.position.set((i % cols - (cols - 1) / 2) * 2.15, (0.5 - Math.floor(i / cols)) * 2.8, 2);
      mesh.userData = { card: pivot };
      pivot.userData = { id, mesh, flipped: false, matched: false, angle: 0, target: 0 };
      this.group.add(pivot);
      this.cards.push(pivot);
      this.hits.push(mesh);
    });
    this.open = [];
    this.pairs = 0;
    this.busy = false;
    this.total = ids.length;
    this.hud.setCounter(`Paires : 0 / ${this.total}`);
    this.hud.say('Retourne deux cartes pour trouver les paires.');
  }

  pointerMove(e) {
    const over = this.view.pick(e, this.hits);
    if (this.view.ctx?.canvas) this.view.ctx.canvas.style.cursor = over ? 'pointer' : '';
  }

  pointerDown(e) {
    const hit = this.view.pick(e, this.hits);
    if (hit) this.flip(hit.object.userData.card);
  }

  /** Retourne une carte (clic réel ou test). Renvoie 'match' | 'miss' | 'first' | null. */
  flip(card) {
    const u = card.userData;
    if (this.busy || u.flipped || u.matched || this.done) return null;
    u.flipped = true;
    u.target = Math.PI;
    this.sfx('flip');
    this.open.push(card);
    if (this.open.length < 2) return 'first';
    const [a, b] = this.open;
    this.busy = true;
    if (a.userData.id === b.userData.id) {
      this.later(0.6, () => {
        a.userData.matched = b.userData.matched = true;
        this.open = [];
        this.busy = false;
        this.pairs += 1;
        this.activity.award();
        this.sfx('collect');
        this.view.sparkle(a.position, 0xffc94a);
        this.view.sparkle(b.position, 0xffc94a);
        this.hud.setCounter(`Paires : ${this.pairs} / ${this.total}`);
        this.hud.say('Une paire ! Bravo !');
        if (this.pairs === this.total) this.later(1.6, () => this.finish());
      });
      return 'match';
    }
    this.later(1.0, () => {
      [a, b].forEach((c) => { c.userData.flipped = false; c.userData.target = 0; });
      this.open = [];
      this.busy = false;
    });
    this.hud.say('Pas la même carte… regarde bien où elles sont !');
    return 'miss';
  }

  update(dt) {
    for (const c of this.cards) {
      const u = c.userData;
      u.angle += (u.target - u.angle) * Math.min(1, dt * 10);
      c.rotation.y = u.angle;
      c.position.z = 2 + Math.sin(Math.min(1, u.angle / Math.PI) * Math.PI) * 0.5;
      if (u.matched) c.scale.setScalar(1 + 0.04 * Math.sin(performance.now() / 300));
    }
  }

  stop() {
    this.cards.forEach((c) => c.userData.mesh.material.forEach?.((m) => m.map?.dispose()));
    if (this.view.hero) this.view.hero.root.visible = true;
    super.stop();
  }
}
