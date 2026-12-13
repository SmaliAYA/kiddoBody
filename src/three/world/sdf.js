// KiddoBody — petit moteur de modélisation par champs de distance (SDF).
// On décrit une forme par une fonction f(x,y,z) = distance signée (négatif = dedans),
// on fusionne les formes avec smin() (union douce), puis sdfGeometry() la transforme en maillage lisse.
// Avantage : formes organiques (nez, oreille, main…) sans fichier externe, trous et creux faciles.
import * as THREE from 'three';

/* ---------- opérations ---------- */
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const union = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };
export const subtract = (a, b, k = 0.01) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const intersect = (a, b, k = 0.01) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k);
export const mirrorX = (f) => (x, y, z) => f(Math.abs(x), y, z);
export const offset = (f, r) => (x, y, z) => f(x, y, z) - r;
export const scaleXYZ = (f, sx, sy, sz) => { const m = Math.min(sx, sy, sz); return (x, y, z) => f(x / sx, y / sy, z / sz) * m; };

/* ---------- primitives ---------- */
export const sphere = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
export function ellipsoid(c, r, e = [0, 0, 0]) {
  const a = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e[0], e[1], e[2])).transpose().elements;
  const mn = Math.min(r[0], r[1], r[2]);
  return (x, y, z) => {
    x -= c[0]; y -= c[1]; z -= c[2];
    const px = a[0] * x + a[4] * y + a[8] * z, py = a[1] * x + a[5] * y + a[9] * z, pz = a[2] * x + a[6] * y + a[10] * z;
    const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    const k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
    return k1 < 1e-9 ? -mn : k0 * (k0 - 1) / k1;
  };
}
// capsule à rayon variable (os, doigts, bourrelets…)
export const capsule = (A, B, ra, rb = ra) => {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => {
    const px = x - A[0], py = y - A[1], pz = z - A[2];
    let t = (px * dx + py * dy + pz * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
  };
};
// tube le long d'une suite de points (hélix de l'oreille, lèvres, tendons…) ; rf(t) = rayon selon t∈[0,1]
export function pathTube(pts, rf = 0.02, subdiv = 3) {
  const P = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const c = P.length > 2 ? new THREE.CatmullRomCurve3(P) : new THREE.LineCurve3(P[0], P[1]);
  const n = Math.max(2, (P.length - 1) * subdiv), q = c.getPoints(n), r = typeof rf === 'function' ? rf : () => rf;
  const segs = [], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) segs.push(capsule(q[i].toArray(), q[i + 1].toArray(), r(i / n), r((i + 1) / n)));
  for (let i = 0; i <= n; i++) { const e = r(i / n); ['x', 'y', 'z'].forEach((a, k) => { mn[k] = Math.min(mn[k], q[i][a] - e); mx[k] = Math.max(mx[k], q[i][a] + e); }); }
  return (x, y, z) => {                                         // boîte englobante : loin de la forme, on renvoie une borne inférieure (rapide)
    const bd = Math.hypot(Math.max(mn[0] - x, 0, x - mx[0]), Math.max(mn[1] - y, 0, y - mx[1]), Math.max(mn[2] - z, 0, z - mx[2]));
    if (bd > 0.1) return bd;
    let d = 1e9; for (let i = 0; i < segs.length; i++) { const v = segs[i](x, y, z); if (v < d) d = v; } return d;
  };
}
export const roundBox = (c, h, r = 0) => (x, y, z) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
// tore (cercle de rayon R, épaisseur r) centré en c, d'axe 'z' par défaut
export const torus = (c, R, r, axis = 'z') => (x, y, z) => {
  x -= c[0]; y -= c[1]; z -= c[2];
  if (axis === 'x') [x, z] = [z, x]; else if (axis === 'y') [y, z] = [z, y];
  return Math.hypot(Math.hypot(x, y) - R, z) - r;
};

/* ---------- maillage : surface nets + projection + normales par gradient ---------- */
export function sdfGeometry(f, min, max, res = 64, opt = {}) {
  const sx = max[0] - min[0], sy = max[1] - min[1], sz = max[2] - min[2], h = Math.max(sx, sy, sz) / res;
  const nx = Math.ceil(sx / h) + 1, ny = Math.ceil(sy / h) + 1, nz = Math.ceil(sz / h) + 1;
  const val = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[id(i, j, k)] = f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, cell = new Int32Array(cx * cy * cz).fill(-1);
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8), P = []; let nv = 0;
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = val[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      ax += C[a][0] + t * (C[b][0] - C[a][0]); ay += C[a][1] + t * (C[b][1] - C[a][1]); az += C[a][2] + t * (C[b][2] - C[a][2]); n++;
    }
    P.push(min[0] + (i + ax / n) * h, min[1] + (j + ay / n) * h, min[2] + (k + az / n) * h);
    cell[i + cx * (j + cy * k)] = nv++;
  }
  const cid = (i, j, k) => cell[i + cx * (j + cy * k)], quads = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s0 = val[id(i, j, k)] < 0;
    if (i < cx && j >= 1 && j < cy && k >= 1 && k < cz && (val[id(i + 1, j, k)] < 0) !== s0) quads.push(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k));
    if (j < cy && i >= 1 && i < cx && k >= 1 && k < cz && (val[id(i, j + 1, k)] < 0) !== s0) quads.push(cid(i - 1, j, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i - 1, j, k));
    if (k < cz && i >= 1 && i < cx && j >= 1 && j < cy && (val[id(i, j, k + 1)] < 0) !== s0) quads.push(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k));
  }
  // projection sur la surface + normales (gradient du SDF)
  const e = h * 0.5, N = new Float32Array(P.length), grad = (x, y, z, o) => {
    o[0] = f(x + e, y, z) - f(x - e, y, z); o[1] = f(x, y + e, z) - f(x, y - e, z); o[2] = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l;
  }, g = [0, 0, 0];
  for (let i = 0; i < nv; i++) {
    let x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    for (let it = 0; it < 2; it++) { const d = f(x, y, z); grad(x, y, z, g); const s = Math.max(-h, Math.min(h, d)); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; }
    grad(x, y, z, g); P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z; N[3 * i] = g[0]; N[3 * i + 1] = g[1]; N[3 * i + 2] = g[2];
  }
  // triangles, orientés selon la normale du SDF, diagonale la plus courte
  const index = [], d2 = (a, b) => (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2;
  for (let q = 0; q < quads.length; q += 4) {
    let [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const wx = P[3 * c] - P[3 * a], wy = P[3 * c + 1] - P[3 * a + 1], wz = P[3 * c + 2] - P[3 * a + 2];
    const nxg = uy * wz - uz * wy, nyg = uz * wx - ux * wz, nzg = ux * wy - uy * wx;
    const dot = nxg * (N[3 * a] + N[3 * c]) + nyg * (N[3 * a + 1] + N[3 * c + 1]) + nzg * (N[3 * a + 2] + N[3 * c + 2]);
    if (dot < 0) [a, b, c, d] = [a, d, c, b];
    if (d2(a, c) <= d2(b, d)) index.push(a, b, c, a, c, d); else index.push(a, b, d, b, c, d);
  }
  // UV (projection plane, pour les bump maps)
  const uv = new Float32Array(nv * 2), ax = opt.uv || 'xy', sc = opt.uvScale || 1 / Math.max(sx, sy, sz) * 2;
  for (let i = 0; i < nv; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    const [u, w] = ax === 'xz' ? [x + 0.3 * y, z] : ax === 'yz' ? [z + 0.3 * x, y] : [x + 0.37 * z, y - 0.21 * z];
    uv[2 * i] = u * sc; uv[2 * i + 1] = w * sc;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}
