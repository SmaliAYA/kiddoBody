import * as THREE from 'three';
import { clamp, easeOutBack, damp } from '../../app/utils/math.js';
import { dynamicMaterial, lowPoly, put, cyl, ico, createRing, createStarMesh } from './ProceduralObjects.js';
import { createOrganModel, STATION_KIND } from './OrganModels.js';

const ZONE_RADIUS = 6; // rayon de conception ; toute la zone est réduite par StationZone.SCALE

const GROUND = { heart: 0xffd3de, lungs: 0xcfeaff, brain: 0xe2d9ff, muscles: 0xcdf3e3, digestion: 0xffe3b8 };
const ACCENT = { heart: 0xff6f91, lungs: 0x4ab3e8, brain: 0x8f7cf0, muscles: 0x2fbf8f, digestion: 0xffa94d };
const ORGAN_SIZE = { heart: 3.9, lungs: 4.6, brain: 4.0, muscles: 4.8, digestion: 5.0 };
const GREY_GROUND = new THREE.Color(0xdde5ea);

/**
 * Une station du labo : un socle avec l'organe.
 *   - pas découvert : l'organe est un « fantôme » gris qui flotte, immobile
 *   - découvert     : couleurs vives, il bat / respire / s'illumine, des petites bulles tournent autour, une étoile apparaît
 *   - verrouillé    : bulle de verre + cadenas
 */
export class StationZone {
  static SCALE = 0.86;

  constructor(id, position) {
    this.id = id;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.inner = new THREE.Group();
    this.inner.scale.setScalar(StationZone.SCALE);
    this.group.add(this.inner);

    this.groundMat = dynamicMaterial(GREY_GROUND, { roughness: 1 });
    this.groundColor = new THREE.Color(GROUND[id]);
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(ZONE_RADIUS, ZONE_RADIUS + 0.35, 0.5, 16), this.groundMat);
    ground.position.y = 0.1;
    ground.receiveShadow = true;
    this.inner.add(ground);
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(ZONE_RADIUS + 0.1, 0.16, 6, 40), new THREE.MeshBasicMaterial({ color: ACCENT[id] }));
    this.rim.rotation.x = Math.PI / 2;
    this.rim.position.y = 0.34;
    this.inner.add(this.rim);

    // Socle blanc + disque coloré.
    this.inner.add(put(cyl(1.7, 2.1, 1.0, 14), lowPoly(0xfdfdff), { pos: [0, 0.75, 0], receive: true }));
    this.inner.add(put(cyl(1.5, 1.5, 0.12, 14), lowPoly(ACCENT[id], { emissive: ACCENT[id], emissiveIntensity: 0.25 }), { pos: [0, 1.28, 0], cast: false }));

    // L'organe vient de la bibliothèque (version allégée : il est petit à l'écran).
    this.organ = createOrganModel(STATION_KIND[id], { detail: 0.35, size: ORGAN_SIZE[id] });
    this.organBase = 3.7;
    this.organ.root.position.y = this.organBase;
    this.inner.add(this.organ.root);

    // Bulles décoratives qui tournent autour de l'organe une fois découvert.
    this.bubbles = [];
    for (let i = 0; i < 5; i++) {
      const b = put(ico(0.3 + (i % 2) * 0.1, 1), lowPoly(ACCENT[id], { opacity: 0.8, emissive: ACCENT[id], emissiveIntensity: 0.3 }), { cast: false });
      b.userData.phase = (i / 5) * Math.PI * 2;
      this.inner.add(b);
      this.bubbles.push(b);
    }

    this.star = createStarMesh(0.8);
    this.star.visible = false;
    this.inner.add(this.star);

    this.ring = createRing(ZONE_RADIUS + 0.7, 0.13);
    this.ring.position.y = 0.35;
    this.ring.visible = false;
    this.inner.add(this.ring);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(ZONE_RADIUS + 0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xcfe6ff, flatShading: true, transparent: true, opacity: 0.6, roughness: 0.2, depthWrite: false }),
    );
    this.dome.position.y = 0.2;
    this.dome.visible = false;
    this.inner.add(this.dome);

    this.padlock = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.7), lowPoly(0xffc94a, { metalness: 0.3, roughness: 0.5 }));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 5, 10, Math.PI), lowPoly(0xe9eef0, { metalness: 0.5, roughness: 0.4 }));
    shackle.position.y = 0.6;
    this.padlock.add(body, shackle);
    this.padlock.position.y = 3.4;
    this.padlock.visible = false;
    this.inner.add(this.padlock);

    // Volume invisible mais « cliquable » : toute la station est facile à viser, même pour un petit doigt.
    this.hit = new THREE.Mesh(
      new THREE.CylinderGeometry(ZONE_RADIUS + 0.4, ZONE_RADIUS + 0.4, 7.5, 12),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    this.hit.position.y = 3.6;
    this.hit.visible = false; // le Raycaster le touche quand même, mais le GPU ne le dessine plus (gros cylindre = beaucoup de pixels)
    this.hit.userData.zoneId = id;
    this.inner.add(this.hit);

    this.blend = 0;
    this.targetBlend = 0;
    this.animating = false;
    this.hoverT = 0;
    this.hovered = false;
    this.selected = false;
    this.locked = false;
    this._applyBlend();
  }

  get restored() { return this.targetBlend === 1; }
  get accent() { return ACCENT[this.id]; }

  setHover(v) { this.hovered = v; }
  setSelected(v) { this.selected = v; this.ring.visible = v; }
  setLocked(v) { this.locked = v; this.dome.visible = v; this.padlock.visible = v; }

  setRestored(restored, animate = false) {
    const target = restored ? 1 : 0;
    if (target === this.targetBlend) return;
    this.targetBlend = target;
    this.animating = animate;
    if (!animate) { this.blend = target; this._applyBlend(); }
  }

  _applyBlend() {
    const b = this.blend;
    this.groundMat.color.lerpColors(GREY_GROUND, this.groundColor, clamp(b * 1.3, 0, 1));
    this.organ.setBlend(b);
    const bubbleS = clamp((b - 0.3) / 0.5, 0, 1);
    this.bubbles.forEach((x) => { x.visible = bubbleS > 0; x.scale.setScalar(Math.max(easeOutBack(bubbleS), 0.0001)); });
    const starS = clamp((b - 0.55) / 0.45, 0, 1);
    this.star.visible = starS > 0;
    this.star.scale.setScalar(Math.max(easeOutBack(starS), 0.0001));
  }

  /** Position monde de l'organe (pour déclencher les étincelles). */
  organWorldPosition(target = new THREE.Vector3()) { return this.organ.root.getWorldPosition(target); }

  /** Position monde au-dessus de la zone, pour épingler l'étiquette HTML. */
  labelPosition(target = new THREE.Vector3()) {
    return target.set(this.group.position.x, this.group.position.y + 6.9, this.group.position.z);
  }

  update(dt, t) {
    if (this.blend !== this.targetBlend) {
      if (this.animating) {
        const dir = Math.sign(this.targetBlend - this.blend);
        this.blend += (dir * dt) / 1.6;
        if ((dir > 0 && this.blend >= this.targetBlend) || (dir < 0 && this.blend <= this.targetBlend)) {
          this.blend = this.targetBlend;
          this.animating = false;
        }
      } else {
        this.blend = this.targetBlend;
      }
      this._applyBlend();
    }

    const lift = this.hovered || this.selected ? 1 : 0;
    this.hoverT = damp(this.hoverT, lift, 10, dt);
    this.inner.position.y = this.hoverT * 0.45;
    this.inner.scale.setScalar(StationZone.SCALE * (1 + this.hoverT * 0.035));

    const awake = this.blend > 0.5;
    this.organ.root.position.y = this.organBase + Math.sin(t * 1.4 + this.id.length) * 0.12;
    this.organ.root.rotation.y = (STATION_KIND[this.id] === 'arm' ? Math.PI / 2 : 0) + Math.sin(t * 0.5) * 0.45;
    this.organ.animate(dt, t, awake);

    if (this.bubbles[0].visible) {
      this.bubbles.forEach((b) => {
        const a = t * 0.8 + b.userData.phase;
        b.position.set(Math.cos(a) * 3.6, this.organBase + Math.sin(a * 1.7) * 0.8, Math.sin(a) * 3.6);
      });
    }
    if (this.star.visible) {
      this.star.position.set(0, 6.4 + Math.sin(t * 2) * 0.15, 0);
      this.star.rotation.y = t * 1.2;
    }
    if (this.ring.visible) {
      this.ring.rotation.z += dt * 0.6;
      this.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.02);
    }
    if (this.padlock.visible) {
      this.padlock.position.y = 3.4 + Math.sin(t * 2) * 0.18;
      this.padlock.rotation.y = Math.sin(t * 1.2) * 0.35;
    }
  }
}
