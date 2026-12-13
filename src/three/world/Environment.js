import * as THREE from 'three';
import { dynamicMaterial } from './ProceduralObjects.js';
import { QUALITY } from '../../app/core/Quality.js';

const cssColor = (hex) => `#${new THREE.Color(hex).getHexString()}`;

/** Vertical gradient used as scene background (a texture generated at runtime, no file needed). */
export function createSkyTexture(top, horizon) {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, cssColor(top));
  grad.addColorStop(0.62, cssColor(horizon));
  grad.addColorStop(1, cssColor(horizon));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft hemisphere light + one shadow-casting sun. `extent` = half-size of the area that receives shadows. */
export function addDaylight(scene, { extent = 40, mapSize = 2048, sunPosition = [28, 44, 18], intensity = 2.4 } = {}) {
  const hemi = new THREE.HemisphereLight(0xd6f1ff, 0x8fbf7a, 1.25);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d2, intensity);
  sun.position.set(...sunPosition);
  // Ombre unique, carte limitée par le niveau de qualité (2048 → 1024 : 4× moins de mémoire et de remplissage).
  sun.castShadow = QUALITY.shadows;
  const size = Math.min(mapSize, QUALITY.shadowMapSize);
  sun.shadow.mapSize.set(size, size);
  const cam = sun.shadow.camera;
  cam.left = -extent; cam.right = extent; cam.top = extent; cam.bottom = -extent;
  cam.near = 1; cam.far = Math.max(60, sunPosition[1] * 2.6);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  return { hemi, sun };
}

export function createSunDisc(radius = 6, color = 0xffd45e) {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radius, 1),
    new THREE.MeshBasicMaterial({ color, fog: false }),
  );
  mesh.userData.noDispose = false;
  return mesh;
}

/**
 * Low-poly terrain: a displaced grid converted to non-indexed triangles,
 * so every face has its own flat colour (that is what gives the faceted "low poly" look).
 *  heightAt(x, z) → y        colorAt(x, y, z, rnd) → THREE.Color
 */
export function createTerrain({ size, segments, heightAt, colorAt, rnd = Math.random }) {
  const grid = new THREE.PlaneGeometry(size, size, segments, segments);
  grid.rotateX(-Math.PI / 2);
  const p = grid.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));

  const geo = grid.toNonIndexed();
  grid.dispose();
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const c = colorAt(cx, cy, cz, rnd);
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }));
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Flat ribbon (river, stream) following x = xAt(z). Call mesh.userData.animate(t) every frame
 * to make the surface ripple.
 */
export function createRibbon({ xAt, z0, z1, halfWidth, step = 2, y = 0, material }) {
  const rows = Math.ceil((z1 - z0) / step) + 1;
  const positions = new Float32Array(rows * 2 * 3);
  const index = [];
  const baseZ = [];
  for (let i = 0; i < rows; i++) {
    const z = z0 + i * step;
    const x = xAt(z);
    baseZ.push(z);
    positions.set([x - halfWidth, y, z, x + halfWidth, y, z], i * 6);
    if (i < rows - 1) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material ?? dynamicMaterial(0x3cc7c2, { transparent: true, opacity: 0.9, roughness: 0.25 }));
  mesh.receiveShadow = true;
  mesh.userData.animate = (t) => {
    const attr = geo.attributes.position;
    for (let i = 0; i < rows; i++) {
      attr.setY(i * 2, y + Math.sin(baseZ[i] * 0.45 + t * 1.7) * 0.05);
      attr.setY(i * 2 + 1, y + Math.sin(baseZ[i] * 0.45 + t * 1.7 + 1.7) * 0.05);
    }
    attr.needsUpdate = true;
  };
  return mesh;
}

/** Big rippling sea plane. mesh.userData.animate(t) updates the waves on the CPU (≈1.7k vertices). */
export function createSea({ size = 220, segments = 40, color = 0x35b8c9 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const base = Float32Array.from(geo.attributes.position.array);
  const mesh = new THREE.Mesh(geo, dynamicMaterial(color, { roughness: 0.35, transparent: true, opacity: 0.95 }));
  mesh.receiveShadow = true;
  mesh.userData.animate = (t) => {
    const attr = geo.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      attr.setY(i, Math.sin(x * 0.22 + t * 0.9) * 0.16 + Math.cos(z * 0.19 + t * 0.7) * 0.14);
    }
    attr.needsUpdate = true; // flat shading derives normals in the shader, no need to recompute them
  };
  return mesh;
}

/** Drift clouds along +x and wrap them around. Each cloud needs userData.speed. */
export function driftClouds(clouds, dt, limit = 120) {
  for (const cloud of clouds) {
    cloud.position.x += cloud.userData.speed * dt;
    if (cloud.position.x > limit) cloud.position.x = -limit;
  }
}
