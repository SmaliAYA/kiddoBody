import * as THREE from 'three';
import { disposeScene } from '../../app/core/dispose.js';

/**
 * A "view" is one self-contained 3D screen (menu background, island map, a station…).
 * SceneManager owns the renderer and just asks the active view to update and render itself.
 */
export class BaseView {
  constructor({ fov = 55, near = 0.1, far = 400 } = {}) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(fov, 1, near, far);
    this.active = false;
  }

  /** Éclairage d'ambiance partagé (reflets des organes brillants) : fourni par SceneManager. */
  setEnvironment(texture, intensity = 0.55) {
    this.scene.environment = texture ?? null;
    this.scene.environmentIntensity = intensity;
  }

  /** Called once the view becomes the active one. `ctx` = { renderer, canvas, size }. */
  onEnter(ctx) { this.ctx = ctx; this.active = true; }
  onExit() { this.active = false; }
  update(/* dt, t */) {}

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.onExit();
    disposeScene(this.scene);
  }
}
