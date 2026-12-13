import * as THREE from 'three';
import { lowPoly, dynamicMaterial, put, box, cyl, cone, ico, capsule } from './ProceduralObjects.js';

/** Décor du laboratoire (tables, béchers, microscope, étagère, ballons, fenêtre, affiches). */

export function createTable({ w = 6, d = 2.2, h = 1.5 } = {}) {
  const g = new THREE.Group();
  g.add(put(box(w, 0.2, d), lowPoly(0xf4d7a6), { pos: [0, h, 0], receive: true }));
  g.add(put(box(w - 0.1, 0.12, d - 0.1), lowPoly(0x7fd0c6), { pos: [0, h - 0.16, 0] }));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(put(box(0.18, h, 0.18), lowPoly(0xffffff), { pos: [sx * (w / 2 - 0.2), h / 2, sz * (d / 2 - 0.2)] })));
  g.userData.top = h + 0.1;
  return g;
}

export function createBeaker(liquid = 0x4ab3e8, scale = 1) {
  const g = new THREE.Group();
  g.add(put(cyl(0.3, 0.3, 0.7, 10), lowPoly(0xe8f7ff, { opacity: 0.38, roughness: 0.1 }), { pos: [0, 0.35, 0], cast: false }));
  g.add(put(cyl(0.27, 0.27, 0.42, 10), lowPoly(liquid, { emissive: liquid, emissiveIntensity: 0.15 }), { pos: [0, 0.22, 0], cast: false }));
  g.add(put(cyl(0.33, 0.33, 0.05, 10), lowPoly(0xffffff, { opacity: 0.6 }), { pos: [0, 0.71, 0], cast: false }));
  g.scale.setScalar(scale);
  return g;
}

export function createFlask(liquid = 0xff6f91, scale = 1) {
  const g = new THREE.Group();
  g.add(put(cone(0.42, 0.75, 10), lowPoly(0xe8f7ff, { opacity: 0.38, roughness: 0.1 }), { pos: [0, 0.38, 0], cast: false }));
  g.add(put(cone(0.33, 0.45, 10), lowPoly(liquid, { emissive: liquid, emissiveIntensity: 0.15 }), { pos: [0, 0.22, 0], cast: false }));
  g.add(put(cyl(0.11, 0.11, 0.4, 8), lowPoly(0xe8f7ff, { opacity: 0.45 }), { pos: [0, 0.9, 0], cast: false }));
  g.scale.setScalar(scale);
  return g;
}

export function createMicroscope(scale = 1) {
  const g = new THREE.Group();
  const white = lowPoly(0xffffff);
  const blue = lowPoly(0x4ab3e8);
  g.add(put(box(0.9, 0.12, 0.7), blue, { pos: [0, 0.06, 0] }));
  g.add(put(capsule(0.1, 0.9), white, { pos: [0, 0.7, -0.2], rot: [-0.25, 0, 0] }));
  g.add(put(cyl(0.12, 0.12, 0.7, 8), white, { pos: [0, 1.0, 0.1], rot: [0.35, 0, 0] }));
  g.add(put(cyl(0.08, 0.08, 0.3, 8), lowPoly(0x2b2340), { pos: [0, 1.38, -0.02], rot: [0.35, 0, 0] }));
  g.add(put(cyl(0.06, 0.06, 0.5, 8), lowPoly(0x2b2340), { pos: [0, 0.55, 0.28] }));
  g.add(put(box(0.6, 0.06, 0.45), blue, { pos: [0, 0.38, 0.22] }));
  g.scale.setScalar(scale);
  return g;
}

export function createShelf({ w = 5, h = 4, rows = 3 } = {}) {
  const g = new THREE.Group();
  const wood = lowPoly(0xf4d7a6);
  g.add(put(box(0.18, h, 0.9), wood, { pos: [-w / 2, h / 2, 0] }));
  g.add(put(box(0.18, h, 0.9), wood, { pos: [w / 2, h / 2, 0] }));
  const colors = [0xff6f91, 0x4ab3e8, 0xffc94a, 0x8f7cf0, 0x7ed9a0];
  for (let r = 0; r <= rows; r++) {
    const y = (h / rows) * r + 0.05;
    g.add(put(box(w, 0.14, 0.9), wood, { pos: [0, y, 0] }));
    if (r < rows) {
      for (let i = 0; i < 5; i++) {
        const c = colors[(i + r) % colors.length];
        g.add(put(cyl(0.2, 0.2, 0.5 + (i % 2) * 0.15, 8), lowPoly(c), { pos: [-w / 2 + 0.7 + i * ((w - 1.4) / 4), y + 0.35, 0] }));
        g.add(put(cyl(0.12, 0.12, 0.1, 8), lowPoly(0xffffff), { pos: [-w / 2 + 0.7 + i * ((w - 1.4) / 4), y + 0.68 + (i % 2) * 0.15, 0] }));
      }
    }
  }
  return g;
}

export function createBalloon(color = 0xff6f91, scale = 1) {
  const g = new THREE.Group();
  g.add(put(ico(0.6, 1), lowPoly(color, { roughness: 0.3 }), { pos: [0, 0, 0], scale: [1, 1.2, 1] }));
  g.add(put(cone(0.1, 0.18, 5), lowPoly(color), { pos: [0, -0.78, 0], rot: [Math.PI, 0, 0], cast: false }));
  g.add(put(cyl(0.012, 0.012, 1.8, 3), lowPoly(0xffffff), { pos: [0, -1.7, 0], cast: false }));
  g.scale.setScalar(scale);
  return g;
}

/** Fenêtre : cadre blanc + vitre qui affiche le ciel (texture dégradée fournie par l'appelant). */
export function createWindow({ w = 5, h = 4, skyTexture } = {}) {
  const g = new THREE.Group();
  const frame = lowPoly(0xffffff);
  g.add(put(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: skyTexture, color: skyTexture ? 0xffffff : 0xbfe6ff, fog: false }), { pos: [0, h / 2, 0.01], cast: false }));
  g.add(put(box(w + 0.4, 0.2, 0.3), frame, { pos: [0, 0, 0.05] }));
  g.add(put(box(w + 0.4, 0.2, 0.3), frame, { pos: [0, h, 0.05] }));
  g.add(put(box(0.2, h, 0.3), frame, { pos: [-w / 2, h / 2, 0.05] }));
  g.add(put(box(0.2, h, 0.3), frame, { pos: [w / 2, h / 2, 0.05] }));
  g.add(put(box(0.14, h, 0.2), frame, { pos: [0, h / 2, 0.06] }));
  g.add(put(box(w, 0.14, 0.2), frame, { pos: [0, h / 2, 0.06] }));
  return g;
}

/** Affiche encadrée dont l'image est dessinée par du code (texture canvas). */
export function createPoster(draw, size = 2.2) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  g.add(put(box(size + 0.25, size + 0.25, 0.1), lowPoly(0xffc94a), { pos: [0, 0, 0] }));
  g.add(put(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex }), { pos: [0, 0, 0.06], cast: false }));
  return g;
}

export const posterHeart = (ctx) => {
  ctx.fillStyle = '#ffe3ea'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ff5a7d';
  ctx.beginPath(); ctx.moveTo(128, 205);
  ctx.bezierCurveTo(40, 140, 50, 60, 108, 68); ctx.bezierCurveTo(122, 70, 128, 82, 128, 90);
  ctx.bezierCurveTo(128, 82, 134, 70, 148, 68); ctx.bezierCurveTo(206, 60, 216, 140, 128, 205);
  ctx.fill();
};
export const posterStar = (ctx) => {
  ctx.fillStyle = '#e6f6ff'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffc94a'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 90, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(128 + Math.cos(a) * r, 130 + Math.sin(a) * r); }
  ctx.fill();
};
export const posterDrop = (ctx) => {
  ctx.fillStyle = '#efe9ff'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#8f7cf0'; ctx.beginPath(); ctx.moveTo(128, 50);
  ctx.bezierCurveTo(60, 130, 70, 210, 128, 210); ctx.bezierCurveTo(186, 210, 196, 130, 128, 50); ctx.fill();
};

export { dynamicMaterial };
