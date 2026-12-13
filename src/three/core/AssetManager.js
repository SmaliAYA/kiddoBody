import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Optional external assets. NOTHING is required: every entry has a procedural fallback,
 * so the game works with an empty /public folder.
 *
 * To use a downloaded model (Kenney, Quaternius, Poly Haven… check each licence!):
 *   1. drop the .glb in /public/models
 *   2. add its name below, e.g.  character: 'models/character.glb'
 *   3. call  assets.loadModel('character', () => buildProceduralCharacter())
 */
export const ASSET_MANIFEST = {
  models: {},   // { key: 'models/file.glb' }
  textures: {}, // { key: 'textures/file.jpg' }
};

export class AssetManager {
  constructor(onProgress = () => {}) {
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (_url, loaded, total) => onProgress(loaded, total);
    this.gltf = new GLTFLoader(this.manager);
    this.textures = new THREE.TextureLoader(this.manager);
    this.cache = new Map();
    this.failed = new Set();
  }

  _url(path) { return `${import.meta.env?.BASE_URL ?? './'}${path}`; }

  /** Resolve with a clone of the GLB scene, or with `fallback()` when the file is missing or broken. */
  async loadModel(key, fallback) {
    const path = ASSET_MANIFEST.models[key];
    if (!path || this.failed.has(key)) return fallback();
    try {
      if (!this.cache.has(key)) this.cache.set(key, await this.gltf.loadAsync(this._url(path)));
      return this.cache.get(key).scene.clone(true);
    } catch (err) {
      console.warn(`[AssetManager] model "${key}" unavailable, using procedural fallback.`, err);
      this.failed.add(key);
      return fallback();
    }
  }

  async loadTexture(key, fallback) {
    const path = ASSET_MANIFEST.textures[key];
    if (!path || this.failed.has(key)) return fallback();
    try {
      if (!this.cache.has(key)) {
        const tex = await this.textures.loadAsync(this._url(path));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        this.cache.set(key, tex);
      }
      return this.cache.get(key);
    } catch (err) {
      console.warn(`[AssetManager] texture "${key}" unavailable, using procedural fallback.`, err);
      this.failed.add(key);
      return fallback();
    }
  }

  /** Try every entry of the manifest once. Resolves even when files are missing. */
  async preload() {
    const jobs = [
      ...Object.keys(ASSET_MANIFEST.models).map((k) => this.loadModel(k, () => null)),
      ...Object.keys(ASSET_MANIFEST.textures).map((k) => this.loadTexture(k, () => null)),
    ];
    await Promise.all(jobs);
    return { models: Object.keys(ASSET_MANIFEST.models).length, failed: this.failed.size };
  }

  dispose() {
    this.cache.forEach((v) => { if (v.isTexture) v.dispose(); });
    this.cache.clear();
  }
}
