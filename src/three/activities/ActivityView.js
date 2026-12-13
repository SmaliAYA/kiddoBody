import * as THREE from 'three';
import { BaseView } from '../core/BaseView.js';
import { disposeObject } from '../../app/core/dispose.js';
import { PALETTE } from '../../app/config/gameConfig.js';
import { damp, easeOutBack } from '../../app/utils/math.js';
import { mulberry32 } from '../../app/utils/noise.js';
import { addDaylight, createSkyTexture, driftClouds } from '../world/Environment.js';
import { createCloud, lowPoly } from '../world/ProceduralObjects.js';
import { createOrganModel } from '../world/OrganModels.js';
import { Confetti, SparkleBurst } from '../world/Particles.js';
import { QUALITY } from '../../app/core/Quality.js';

/** Taille (en unités de scène) de l'organe vedette selon son type, et orientation de départ. */
const HERO_SIZE = { heart: 4.6, respiratory: 5.6, brain: 4.8, arm: 5.6, digestive: 5.8, circulatory: 6.8, alveoli: 3.4 };
const HERO_YAW = { arm: Math.PI / 2 }; // le bras se plie vers l'avant : on le regarde de profil

/**
 * Scène 3D commune à toutes les activités : un organe vedette qui flotte au centre (`slot`),
 * un modeste décor, des particules, et la délégation des clics / touches au mode en cours.
 */
export class ActivityView extends BaseView {
  constructor() {
    super({ fov: 45, far: 300 });
    this.slot = new THREE.Group();
    this.slot.position.set(0, 3.5, 0);
    this.inset = new THREE.Group();
    this.inset.position.set(7.4, 3.5, 0);
    this.hero = null;
    this.heroKind = null;
    this.baseYaw = 0;
    this.mode = null;
    this.paused = false;
    this.requiredWidth = 9;
    this.clouds = [];
    this.onSfx = null;
    this.insetModel = null;
    this.insetT = 0;
    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._look = new THREE.Vector3(0, 3.5, 0);
    this._build();
    this._frame();
  }

  _build() {
    const { scene } = this;
    const rnd = mulberry32(55);
    scene.background = createSkyTexture(PALETTE.skyTop, PALETTE.skyHorizon);
    scene.fog = new THREE.Fog(PALETTE.skyHorizon, 40, 110);
    addDaylight(scene, { extent: 14, mapSize: 1024, sunPosition: [6, 16, 12], intensity: 1.9 });

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.6, 0.8, 24), lowPoly(0xdff2ff));
    floor.position.y = -0.9;
    floor.receiveShadow = true;
    scene.add(floor);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(11, 0.18, 6, 48), new THREE.MeshBasicMaterial({ color: PALETTE.sun }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.5;
    scene.add(rim);
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.y = -0.47;
    scene.add(this.glow);

    for (let i = 0; i < 5; i++) {
      const c = createCloud(2.4 + rnd() * 1.6, 80 + i);
      c.position.set((rnd() - 0.5) * 90, 8 + rnd() * 16, -22 - rnd() * 20);
      c.userData.speed = 0.6 + rnd() * 0.8;
      scene.add(c);
      this.clouds.push(c);
    }
    this.confetti = new Confetti({ count: 90, size: new THREE.Vector3(30, 12, 10), center: new THREE.Vector3(0, 0, -3), seed: 21 });
    scene.add(this.confetti.points);
    this.burst = new SparkleBurst(80);
    scene.add(this.burst.points);
    scene.add(this.slot, this.inset);
  }

  // ── organe vedette ────────────────────────────────────────────────────────
  setHero(kind) {
    if (this.hero) { this.slot.remove(this.hero.root); this.hero.dispose(); this.hero = null; }
    this.hero = createOrganModel(kind, { detail: QUALITY.tier === 'low' ? 0.6 : 1, size: HERO_SIZE[kind] ?? 5 });
    this.hero.setBlend(1);
    this.heroKind = kind;
    this.baseYaw = HERO_YAW[kind] ?? 0;
    this.slot.rotation.y = this.baseYaw;
    this.slot.add(this.hero.root);
    return this.hero;
  }

  /** Petite vue à droite (ex. les alvéoles quand on touche le bouton « alvéoles »). */
  showInset(kind) {
    this.hideInset();
    this.insetModel = createOrganModel(kind, { detail: QUALITY.tier === 'low' ? 0.5 : 0.8, size: 3.6 });
    this.insetModel.setBlend(1);
    this.inset.add(this.insetModel.root);
    this.insetT = 0;
  }

  hideInset() {
    if (!this.insetModel) return;
    this.inset.remove(this.insetModel.root);
    this.insetModel.dispose();
    this.insetModel = null;
  }

  // ── modes ─────────────────────────────────────────────────────────────────
  setMode(mode) {
    this.clearMode();
    this.mode = mode;
    mode.start();
  }

  clearMode() {
    if (!this.mode) return;
    this.mode.stop();
    this.mode = null;
    this.hideInset();
    this.requiredWidth = 9;
    this.hero && (this.hero.root.visible = true);
    this._frame();
  }

  setPaused(v) { this.paused = v; }

  /** Clic / toucher : renvoie la première intersection avec `objects`. */
  pick(e, objects) {
    const rect = this.ctx.canvas.getBoundingClientRect();
    this._ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    this.slot.updateMatrixWorld(true);
    return this.raycaster.intersectObjects(objects, false)[0] ?? null;
  }

  /** Cadre la caméra pour que `requiredWidth` unités tiennent en largeur (téléphones en portrait). */
  _frame() {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const byWidth = this.requiredWidth / (2 * half * Math.max(0.3, this.camera.aspect));
    const byHeight = 10.5 / (2 * half);
    this.camera.position.set(0, 4.4, Math.max(11, byWidth, byHeight));
    this.camera.lookAt(this._look);
  }

  setRequiredWidth(w) { this.requiredWidth = w; this._frame(); }

  resize(width, height) { super.resize(width, height); this._frame(); }

  // ── cycle de vie ──────────────────────────────────────────────────────────
  onEnter(ctx) {
    super.onEnter(ctx);
    const canvas = ctx.canvas;
    this._down = (e) => { if (!this.paused) this.mode?.pointerDown(e); };
    this._move = (e) => { if (!this.paused) this.mode?.pointerMove(e); };
    this._kd = (e) => { if (!this.paused && !e.repeat) this.mode?.keyDown(e); };
    this._ku = (e) => { if (!this.paused) this.mode?.keyUp(e); };
    canvas.addEventListener('pointerdown', this._down);
    canvas.addEventListener('pointermove', this._move);
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this._frame();
  }

  onExit() {
    const canvas = this.ctx?.canvas;
    if (canvas && this._down) {
      canvas.removeEventListener('pointerdown', this._down);
      canvas.removeEventListener('pointermove', this._move);
      window.removeEventListener('keydown', this._kd);
      window.removeEventListener('keyup', this._ku);
      canvas.style.cursor = '';
    }
    this._down = null;
    super.onExit();
  }

  update(dt, t) {
    if (!this.paused) {
      this.hero?.animate(dt, t, true);
      this.insetModel?.animate(dt, t, true);
      this.mode?.update(dt, t);
      this.mode?._tick(dt);
      this.slot.rotation.y = damp(this.slot.rotation.y, this.baseYaw + Math.sin(t * 0.4) * 0.16, 4, dt);
      this.slot.position.y = 3.5 + Math.sin(t * 1.1) * 0.08;
    }
    if (this.insetModel) {
      this.insetT = Math.min(1, this.insetT + dt * 2);
      this.inset.scale.setScalar(Math.max(0.001, easeOutBack(this.insetT)));
      this.inset.rotation.y = Math.sin(t * 0.7) * 0.4;
    }
    driftClouds(this.clouds, dt, 60);
    this.confetti.update(t);
    this.burst.update(dt);
  }

  sparkle(position, color = PALETTE.sun) {
    const p = position.clone();
    this.slot.localToWorld(p);
    this.burst.emit(p, color);
  }

  dispose() {
    this.clearMode();
    this.hero?.dispose();
    super.dispose();
  }
}
