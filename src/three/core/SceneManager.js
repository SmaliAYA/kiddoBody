import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { QUALITY } from '../../app/core/Quality.js';

const FRAME_BUDGET = 1 / 60;   // jamais plus de 60 images/s, même sur un écran 120/144 Hz (2× moins de travail GPU)
const SHADOW_EVERY = 2;        // l'ombre est recalculée une image sur deux : invisible à l'œil, moitié moins de passes
const ADAPT_WINDOW = 1.5;      // secondes mesurées avant d'ajuster la résolution

/**
 * Owns the single WebGLRenderer and the render loop. Views are registered by name and
 * swapped with switchTo(); the UI layer decides when (and wraps it in a fade transition).
 *
 * Économie GPU :
 *   - pixel ratio plafonné (QUALITY.maxPixelRatio) et ADAPTATIF : s'il y a des saccades, la résolution baisse,
 *     puis remonte quand tout va bien ;
 *   - 60 images/s maximum ;
 *   - ombres PCF simples (pas « soft »), carte 1024 (ou aucune en qualité légère), mises à jour 1 image sur 2 ;
 *   - le rendu s'arrête quand l'onglet est caché.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // L'anticrénelage multiplie le coût de chaque pixel : inutile quand l'écran est déjà très dense.
      antialias: QUALITY.antialias && dpr < 1.75,
      powerPreference: QUALITY.tier === 'low' ? 'low-power' : 'high-performance',
      stencil: false,
      depth: true,
    });
    this.maxRatio = Math.min(dpr, QUALITY.maxPixelRatio);
    this.minRatio = Math.min(this.maxRatio, QUALITY.minPixelRatio);
    this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.shadowMap.enabled = QUALITY.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Ambiance lumineuse partagée (reflets doux sur les organes brillants). Petite taille = moins de mémoire GPU.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    pmrem.dispose();

    this.views = new Map();
    this.current = null;
    this.size = { width: 1, height: 1 };
    this._last = 0;
    this._acc = 0;
    this._since = 0;
    this._elapsed = 0;
    this._frame = 0;
    this._adapt = { time: 0, frames: 0, slow: 0, cooldown: 0 };
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  register(name, view) {
    this.views.set(name, view);
    view.setEnvironment(this.envTexture);
    view.resize(this.size.width, this.size.height);
    return view;
  }

  get(name) { return this.views.get(name); }

  switchTo(name) {
    const next = this.views.get(name);
    if (!next) throw new Error(`Unknown view "${name}"`);
    if (this.current === next) return next;
    this.current?.onExit();
    this.current = next;
    next.resize(this.size.width, this.size.height);
    next.onEnter({ renderer: this.renderer, canvas: this.canvas, size: this.size });
    this.renderer.shadowMap.needsUpdate = true;
    return next;
  }

  start() {
    this._last = performance.now();
    this.renderer.setAnimationLoop((now) => this._tick(now));
  }

  stop() { this.renderer.setAnimationLoop(null); }

  _tick(now) {
    const raw = Math.max(0, (now - this._last) / 1000);
    this._last = now;
    if (document.hidden) return;
    // Plafond à 60 images/s : on accumule le temps et on saute les images en trop (marche aussi en 75, 90, 120, 144 Hz).
    this._acc += raw;
    this._since += raw;
    if (this._acc < FRAME_BUDGET * 0.92) return;
    this._acc = Math.min(FRAME_BUDGET, Math.max(0, this._acc - FRAME_BUDGET));
    // Delta time, clamped so a background tab or a hiccup never teleports objects.
    const dt = Math.min(0.1, this._since);
    this._since = 0;
    this._elapsed += dt;
    const view = this.current;
    if (!view) return;
    view.update(dt, this._elapsed);
    this._frame += 1;
    if (this.renderer.shadowMap.enabled && this._frame % SHADOW_EVERY === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(view.scene, view.camera);
    this._adaptResolution(dt);
  }

  /** Résolution dynamique : si la moyenne passe sous ~45 images/s, on baisse un peu ; au-dessus de ~58, on remonte. */
  _adaptResolution(dt) {
    const a = this._adapt;
    a.time += dt;
    a.frames += 1;
    if (a.cooldown > 0) a.cooldown -= dt;
    if (a.time < ADAPT_WINDOW) return;
    const fps = a.frames / a.time;
    a.time = 0;
    a.frames = 0;
    if (a.cooldown > 0) return;
    let next = this.ratio;
    if (fps < 45) next = Math.max(this.minRatio, this.ratio - 0.15);
    else if (fps > 58) next = Math.min(this.maxRatio, this.ratio + 0.1);
    if (Math.abs(next - this.ratio) < 0.01) return;
    this.ratio = next;
    this.renderer.setPixelRatio(next);
    this.renderer.setSize(this.size.width, this.size.height, false);
    a.cooldown = 2;
  }

  resize() {
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.size.width = width;
    this.size.height = height;
    this.renderer.setSize(width, height, false);
    this.views.forEach((v) => v.resize(width, height));
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    this.views.forEach((v) => v.dispose());
    this.views.clear();
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
