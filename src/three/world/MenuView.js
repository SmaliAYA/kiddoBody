import * as THREE from 'three';
import { BaseView } from '../core/BaseView.js';
import { PALETTE } from '../../app/config/gameConfig.js';
import { mulberry32 } from '../../app/utils/noise.js';
import { damp } from '../../app/utils/math.js';
import { addDaylight, createSkyTexture } from './Environment.js';
import { lowPoly, put, box, cyl, ico } from './ProceduralObjects.js';
import { createBodyHologram } from './OrganModels.js';
import { Confetti } from './Particles.js';
import {
  createTable, createBeaker, createFlask, createMicroscope, createShelf, createBalloon, createWindow,
  createPoster, posterHeart, posterStar, posterDrop,
} from './LabProps.js';

function checkerTexture(a = '#ffffff', b = '#d9f0ff', repeat = [11, 9]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = a; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = b; ctx.fillRect(0, 0, 64, 64); ctx.fillRect(64, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

/** La salle de labo colorée derrière le menu principal. */
export class MenuView extends BaseView {
  constructor() {
    super({ fov: 50, far: 200 });
    this.balloons = [];
    this.pointer = new THREE.Vector2();
    this.parallax = new THREE.Vector2();
    this.focusX = 2.4;
    this._look = new THREE.Vector3();
    this._onPointer = (e) => this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    this._build();
  }

  _build() {
    const { scene } = this;
    const rnd = mulberry32(12);
    scene.background = createSkyTexture(PALETTE.skyTop, PALETTE.skyHorizon);
    addDaylight(scene, { extent: 22, mapSize: 2048, sunPosition: [-8, 18, 14], intensity: 2.0 });

    // Sol à damier (texture générée par code) et murs pastel.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wallMat = lowPoly(0xc9f0e6);
    const lowerMat = lowPoly(0x8fdccf);
    scene.add(put(box(46, 14, 0.5), wallMat, { pos: [0, 7, -15], receive: true }));
    scene.add(put(box(46, 3, 0.7), lowerMat, { pos: [0, 1.5, -14.85], receive: true }));
    scene.add(put(box(46, 0.25, 0.8), lowPoly(0xffc94a), { pos: [0, 3.1, -14.8] }));
    [-23, 23].forEach((x) => scene.add(put(box(0.5, 14, 40), lowPoly(0xfff0c9), { pos: [x, 7, 3], receive: true })));

    // Fenêtre sur un ciel dégradé, étagère de bocaux, affiches.
    const skyWin = createSkyTexture(0x8ed8ff, 0xfff3d6);
    const win = createWindow({ w: 5.4, h: 4.2, skyTexture: skyWin });
    win.position.set(-9, 3.6, -14.6);
    scene.add(win);
    const shelf = createShelf({ w: 5.2, h: 4.2, rows: 3 });
    shelf.position.set(14, 0, -14);
    scene.add(shelf);
    [[-3, posterHeart], [1.2, posterStar], [5.4, posterDrop]].forEach(([x, draw]) => {
      const p = createPoster(draw, 2.4);
      p.position.set(x, 8.6, -14.65);
      scene.add(p);
    });

    // Tables avec béchers, fioles et microscope.
    const tableA = createTable({ w: 6.4, d: 2.4 });
    tableA.position.set(-9, 0, -10);
    scene.add(tableA);
    const top = tableA.userData.top;
    [[-2.2, 0x4ab3e8], [-1.2, 0xff6f91]].forEach(([x, c], i) => {
      const item = i ? createFlask(c, 1.2) : createBeaker(c, 1.2);
      item.position.set(x, top, 0.2);
      tableA.add(item);
    });
    const mic = createMicroscope(1.3);
    mic.position.set(1.4, top, 0);
    mic.rotation.y = -0.4;
    tableA.add(mic);

    const tableB = createTable({ w: 5.2, d: 2.2 });
    tableB.position.set(11, 0, -10);
    scene.add(tableB);
    [[-1.6, 0x7ed9a0], [-0.4, 0xffc94a], [1.0, 0x8f7cf0]].forEach(([x, c], i) => {
      const item = i % 2 ? createFlask(c, 1.1) : createBeaker(c, 1.1);
      item.position.set(x, tableB.userData.top, 0);
      tableB.add(item);
    });

    // Héros : l'enfant hologramme avec tous ses organes vivants.
    const pedestal = put(cyl(2.1, 2.4, 0.5, 20), lowPoly(0xffffff, { emissive: 0x7fe3ff, emissiveIntensity: 0.25 }), { pos: [3.6, 0.25, -5], receive: true });
    scene.add(pedestal);
    // Même enfant hologramme que dans le labo : ici tous ses organes sont réveillés (le cœur bat, les poumons respirent…).
    this.hero = createBodyHologram({ detail: 0.4, height: 6.2 });
    this.hero.root.position.set(3.6, 0.5, -5);
    this.hero.setAll(1);
    scene.add(this.hero.root);

    // Ballons qui flottent.
    const colors = [0xff6f91, 0x4ab3e8, 0xffc94a, 0x8f7cf0, 0x7ed9a0, 0xff9f6b];
    colors.forEach((c, i) => {
      const b = createBalloon(c, 1.1);
      b.position.set(-4 + i * 3.1 + (rnd() - 0.5), 5 + rnd() * 2.5, -4 - rnd() * 6);
      b.userData.phase = rnd() * 6;
      b.userData.base = b.position.y;
      scene.add(b);
      this.balloons.push(b);
    });

    this.confetti = new Confetti({ count: 150, size: new THREE.Vector3(34, 12, 18), center: new THREE.Vector3(0, 0, -4), seed: 4 });
    scene.add(this.confetti.points);
  }

  resize(width, height) {
    super.resize(width, height);
    this.focusX = width / Math.max(1, height) < 1.1 ? 3.6 : 2.4; // en portrait, on cadre l'enfant
  }

  onEnter(ctx) {
    super.onEnter(ctx);
    window.addEventListener('pointermove', this._onPointer);
  }

  onExit() {
    super.onExit();
    window.removeEventListener('pointermove', this._onPointer);
  }

  update(dt, t) {
    this.parallax.x = damp(this.parallax.x, this.pointer.x, 3, dt);
    this.parallax.y = damp(this.parallax.y, this.pointer.y, 3, dt);
    this.camera.position.set(Math.sin(t * 0.1) * 2.2 + this.parallax.x * 1.2, 4.7 + Math.sin(t * 0.18) * 0.25 - this.parallax.y * 0.5, 14);
    this._look.set(this.focusX + this.parallax.x * 0.8, 3.5, -5);
    this.camera.lookAt(this._look);

    this.hero.animateAll(dt, t);
    this.hero.root.rotation.y = Math.sin(t * 0.45) * 0.4;
    this.balloons.forEach((b) => {
      b.position.y = b.userData.base + Math.sin(t * 0.8 + b.userData.phase) * 0.35;
      b.rotation.z = Math.sin(t * 0.6 + b.userData.phase) * 0.06;
    });
    this.confetti.update(t);
  }
}
