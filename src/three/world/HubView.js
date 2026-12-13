import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BaseView } from '../core/BaseView.js';
import { PALETTE, STATION_ORDER } from '../../app/config/gameConfig.js';
import { mulberry32 } from '../../app/utils/noise.js';
import { damp } from '../../app/utils/math.js';
import { addDaylight, createSkyTexture, createSunDisc, driftClouds } from './Environment.js';
import { StationZone } from './StationZones.js';
import { Confetti, SparkleBurst } from './Particles.js';
import { lowPoly, jitterGeometry, createCloud, put, cyl, capsule, dynamicMaterial } from './ProceduralObjects.js';
import { createBodyHologram } from './OrganModels.js';

const RING = 11.6;
/** Les 5 stations sont posées en pentagone (la première en haut, puis dans le sens des aiguilles d'une montre). */
const ZONE_POSITIONS = Object.fromEntries(STATION_ORDER.map((id, i) => {
  const a = -Math.PI / 2 + (i * Math.PI * 2) / STATION_ORDER.length;
  return [id, new THREE.Vector3(Math.cos(a) * RING, 0.7, Math.sin(a) * RING)];
}));
const CENTER = new THREE.Vector3(0, 2.6, 0);
const PLATFORM = 19.5;

/**
 * Le labo flottant : quatre stations autour d'un enfant « hologramme ».
 * Chaque organe découvert s'allume aussi à l'intérieur du corps au centre.
 */
export class HubView extends BaseView {
  constructor(progress) {
    super({ fov: 45, far: 500 });
    this.progress = progress;
    this.zones = new Map();
    this.hitMeshes = [];
    this.clouds = [];
    this.hoverId = null;
    this.selectedId = null;
    this.focusId = null;
    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._v = new THREE.Vector3();
    this._down = null;
    this._lastBlend = {};
    this.animateOnEnter = false;

    /** Rappels branchés par l'interface. */
    this.onHover = null;
    this.onSelect = null;
    this.onFrame = null;

    this._build();
    this.camera.position.set(0, 31, 42);
    this.camera.lookAt(CENTER);
  }

  _build() {
    const { scene } = this;
    const rnd = mulberry32(31);

    scene.background = createSkyTexture(PALETTE.skyTop, PALETTE.skyHorizon);
    scene.fog = new THREE.Fog(PALETTE.skyHorizon, 70, 170);
    const { sun } = addDaylight(scene, { extent: 30, mapSize: 2048, sunPosition: [18, 34, 18], intensity: 2.1 });
    sun.target.position.set(0, 0, 0);
    const disc = createSunDisc(7);
    disc.position.set(-70, 60, -120);
    scene.add(disc);

    this._buildPlatform();
    this._buildBody();

    for (const id of STATION_ORDER) {
      const zone = new StationZone(id, ZONE_POSITIONS[id]);
      scene.add(zone.group);
      this.zones.set(id, zone);
      this.hitMeshes.push(zone.hit);
    }
    this._buildStones();

    this.burst = new SparkleBurst();
    scene.add(this.burst.points);
    this.confetti = new Confetti({ count: 130, size: new THREE.Vector3(44, 16, 44), center: new THREE.Vector3(0, 0, 0), seed: 8 });
    scene.add(this.confetti.points);

    for (let i = 0; i < 7; i++) {
      const cloud = createCloud(2.6 + rnd() * 1.6, 60 + i);
      cloud.position.set((rnd() - 0.5) * 170, -6 + rnd() * 34, (rnd() - 0.5) * 120 - 20);
      cloud.userData.speed = 0.8 + rnd();
      scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  _buildPlatform() {
    const { scene } = this;
    // Dessous : un gros cône pointé vers le bas, comme une île flottante.
    const under = new THREE.Mesh(jitterGeometry(new THREE.ConeGeometry(PLATFORM, 11, 14, 2), 1.0, 4), lowPoly(0xe6f0fa));
    under.rotation.x = Math.PI;
    under.position.y = -5.7;
    under.castShadow = true;
    scene.add(under);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM + 0.9, PLATFORM + 0.3, 1.0, 24), lowPoly(0xbdeee0));
    base.position.y = -0.1;
    base.receiveShadow = true;
    scene.add(base);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM - 0.3, PLATFORM - 0.3, 0.3, 24), lowPoly(0xdff2ff));
    floor.position.y = 0.5;
    floor.receiveShadow = true;
    scene.add(floor);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.12, 28), lowPoly(0xffffff));
    inner.position.y = 0.7;
    inner.receiveShadow = true;
    scene.add(inner);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.12, 6, 40), new THREE.MeshBasicMaterial({ color: PALETTE.sun }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.78;
    scene.add(ring);

    // Barrière : 44 poteaux colorés dessinés en une seule fois (InstancedMesh + couleur par instance).
    const count = 44;
    const post = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.34, 0.8, 2, 6), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6 }), count);
    const palette = [0xff6f91, 0x4ab3e8, 0xffc94a, 0x8f7cf0, 0x7ed9a0].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      m.makeTranslation(Math.cos(a) * (PLATFORM - 0.1), 1.35, Math.sin(a) * (PLATFORM - 0.1));
      post.setMatrixAt(i, m);
      post.setColorAt(i, palette[i % palette.length]);
    }
    post.instanceMatrix.needsUpdate = true;
    post.instanceColor.needsUpdate = true;
    post.castShadow = true;
    scene.add(post);
    this.posts = post;
  }

  _buildBody() {
    const pedestal = put(cyl(2.0, 2.3, 0.5, 20), lowPoly(0xffffff, { emissive: 0x7fe3ff, emissiveIntensity: 0.25 }), { pos: [0, 1.0, 0], receive: true });
    this.scene.add(pedestal);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.06, 24), new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.7 }));
    glow.position.y = 1.27;
    this.scene.add(glow);

    // Enfant hologramme fait avec la bibliothèque d'organes : chaque organe s'allume quand sa station est découverte.
    this.hologram = createBodyHologram({ detail: 0.4, height: 5.6 });
    this.hologram.root.position.y = 1.3;
    this.hologram.setAll(0);
    this.scene.add(this.hologram.root);
    this.body = this.hologram.root;
    this.organsInBody = this.hologram.parts;
  }

  /** Cailloux plats qui relient les stations dans l'ordre (un seul InstancedMesh). */
  _buildStones() {
    const geo = new THREE.CylinderGeometry(0.34, 0.4, 0.14, 6);
    const stones = [];
    for (let i = 0; i < STATION_ORDER.length; i++) {
      const a = ZONE_POSITIONS[STATION_ORDER[i]];
      const b = ZONE_POSITIONS[STATION_ORDER[(i + 1) % STATION_ORDER.length]];
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      dir.normalize();
      const start = 5.8, end = len - 5.8;
      const n = Math.max(1, Math.floor((end - start) / 0.9));
      for (let k = 0; k <= n; k++) stones.push(new THREE.Vector3().copy(a).addScaledVector(dir, start + ((end - start) * k) / n));
    }
    const mesh = new THREE.InstancedMesh(geo, lowPoly(0xffffff), stones.length);
    const m = new THREE.Matrix4();
    stones.forEach((p, i) => { m.makeTranslation(p.x, 0.72, p.z); mesh.setMatrixAt(i, m); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // ── état venant de l'interface / de la sauvegarde ─────────────────────────
  /** Synchronise chaque station avec la progression. Avec animate=true, l'organe qui vient d'être découvert s'illumine. */
  applyProgress(animate = false) {
    for (const id of STATION_ORDER) {
      const zone = this.zones.get(id);
      const status = this.progress.status(id);
      const was = zone.restored;
      zone.setLocked(status === 'locked');
      zone.setRestored(status === 'completed', animate);
      if (animate && !was && zone.restored) this.burst.emit(zone.organWorldPosition(this._v), zone.accent);
    }
    if (!animate) this._syncBody(true);
  }

  _syncBody(force = false) {
    for (const id of STATION_ORDER) {
      const b = this.zones.get(id).blend;
      if (force || this._lastBlend[id] !== b) {
        this.organsInBody[id].setBlend(b);
        this._lastBlend[id] = b;
      }
    }
  }

  setSelected(id) {
    this.selectedId = id;
    this.zones.forEach((z, key) => z.setSelected(key === id));
    this.focusId = id;
  }

  /** Position de l'étiquette HTML d'une station, en pixels CSS (null si derrière la caméra). */
  project(id, width, height) {
    const zone = this.zones.get(id);
    if (!zone) return null;
    zone.labelPosition(this._v).project(this.camera);
    if (this._v.z > 1) return null;
    return { x: (this._v.x * 0.5 + 0.5) * width, y: (-this._v.y * 0.5 + 0.5) * height };
  }

  // ── cycle de vie ──────────────────────────────────────────────────────────
  onEnter(ctx) {
    super.onEnter(ctx);
    const canvas = ctx.canvas;
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.08, enablePan: false,
      minDistance: 24, maxDistance: 62, minPolarAngle: 0.45, maxPolarAngle: 1.22,
      rotateSpeed: 0.7, zoomSpeed: 0.8,
    });
    this.controls.target.copy(CENTER);
    this.controls.update();

    this._onMove = (e) => this._handleMove(e);
    this._onDown = (e) => { this._down = { x: e.clientX, y: e.clientY }; };
    this._onUp = (e) => this._handleUp(e);
    this._onLeave = () => this._setHover(null);
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerdown', this._onDown);
    canvas.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('pointerleave', this._onLeave);
    const animate = this.animateOnEnter; // vrai si une activité vient d'être terminée : l'organe s'illumine sous les yeux de l'enfant
    this.animateOnEnter = false;
    this.applyProgress(animate);
  }

  onExit() {
    const canvas = this.ctx?.canvas;
    if (canvas && this._onMove) {
      canvas.removeEventListener('pointermove', this._onMove);
      canvas.removeEventListener('pointerdown', this._onDown);
      canvas.removeEventListener('pointerup', this._onUp);
      canvas.removeEventListener('pointerleave', this._onLeave);
      canvas.style.cursor = '';
    }
    this._onMove = null;
    this.controls?.dispose();
    this.controls = null;
    this._setHover(null);
    super.onExit();
  }

  _pick(e) {
    const rect = this.ctx.canvas.getBoundingClientRect();
    this._ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.hitMeshes, false)[0];
    return hit?.object.userData.zoneId ?? null;
  }

  _handleMove(e) {
    if (e.buttons !== 0) return; // on glisse = on tourne, on ne survole pas
    this._setHover(this._pick(e));
  }

  _handleUp(e) {
    const down = this._down;
    this._down = null;
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return; // c'était un glissement
    const id = this._pick(e);
    if (id) this.onSelect?.(id);
  }

  _setHover(id) {
    if (id === this.hoverId) return;
    this.hoverId = id;
    this.zones.forEach((z, key) => z.setHover(key === id));
    if (this.ctx?.canvas) this.ctx.canvas.style.cursor = id ? 'pointer' : '';
    this.onHover?.(id);
  }

  update(dt, t) {
    this.zones.forEach((z) => z.update(dt, t));
    this._syncBody();
    for (const id of STATION_ORDER) this.organsInBody[id].animate(dt, t, this.zones.get(id).blend > 0.5);
    this.body.rotation.y = Math.sin(t * 0.4) * 0.35;
    driftClouds(this.clouds, dt, 90);
    this.confetti.update(t);
    this.burst.update(dt);

    if (this.controls) {
      const goal = this.focusId ? this._v.copy(ZONE_POSITIONS[this.focusId]).multiplyScalar(0.45).setY(CENTER.y) : CENTER;
      this.controls.target.x = damp(this.controls.target.x, goal.x, 4, dt);
      this.controls.target.z = damp(this.controls.target.z, goal.z, 4, dt);
      this.controls.update();
    }
    this.camera.updateMatrixWorld();
    this.onFrame?.(this);
  }
}
