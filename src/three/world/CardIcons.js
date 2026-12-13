import * as THREE from 'three';

/** Dessins des cartes du jeu de mémoire (canvas 256×256 générés par code, aucun fichier image). */
const BG = { heart: '#ffe3ea', lungs: '#dff1ff', brain: '#ece6ff', muscle: '#dcf7ea' };

const draw = {
  heart(ctx) {
    ctx.fillStyle = '#ff5a7d';
    ctx.beginPath(); ctx.moveTo(128, 210);
    ctx.bezierCurveTo(36, 142, 46, 56, 108, 64); ctx.bezierCurveTo(122, 66, 128, 80, 128, 90);
    ctx.bezierCurveTo(128, 80, 134, 66, 148, 64); ctx.bezierCurveTo(210, 56, 220, 142, 128, 210);
    ctx.fill();
  },
  lungs(ctx) {
    ctx.fillStyle = '#ff9bb4';
    ctx.beginPath(); ctx.ellipse(85, 140, 44, 70, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(171, 140, 44, 70, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffc2cf'; ctx.fillRect(120, 40, 16, 70);
  },
  brain(ctx) {
    ctx.fillStyle = '#b79cff';
    ctx.beginPath(); ctx.ellipse(128, 120, 84, 62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(116, 170, 24, 40);
    ctx.strokeStyle = '#7d63e6'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 62); ctx.lineTo(128, 176); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(78, 112); ctx.lineTo(110, 98); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(178, 112); ctx.lineTo(146, 98); ctx.stroke();
  },
  muscle(ctx) {
    ctx.fillStyle = '#2fbf8f';
    ctx.beginPath(); ctx.ellipse(120, 118, 70, 46, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd2b0'; ctx.fillRect(150, 150, 70, 30); ctx.fillRect(30, 70, 50, 30);
  },
};

export const CARD_IDS = Object.keys(draw);

export function createCardTexture(id) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = BG[id] ?? '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  draw[id]?.(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCardBackTexture(color = '#8f7cf0') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 170px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
