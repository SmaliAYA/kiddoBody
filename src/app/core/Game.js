import { SaveManager } from '../systems/SaveManager.js';
import { ProgressManager } from '../systems/ProgressManager.js';
import { STATIONS, PLAYABLE_STATIONS } from '../config/gameConfig.js';
import { RESULT_MESSAGES } from '../config/scenarios.js';
import { AssetManager } from '../../three/core/AssetManager.js';
import { AudioManager } from './AudioManager.js';
import { SceneManager } from '../../three/core/SceneManager.js';
import { disposeShared } from './dispose.js';
import { applyQuality } from './Quality.js';
import { MenuView } from '../../three/world/MenuView.js';
import { HubView } from '../../three/world/HubView.js';
import { disposeParticleTexture } from '../../three/world/Particles.js';
import { disposeOrganTextures } from '../../three/world/organsLib.js';
import { ActivityView } from '../../three/activities/ActivityView.js';
import { ActivityController } from '../activities/ActivityController.js';
import { LoadingScreen } from '../ui/LoadingScreen.js';
import { ModalManager } from '../ui/Modal.js';
import { ToastManager } from '../ui/Toast.js';
import { Menu } from '../ui/Menu.js';
import { StationSelection } from '../ui/StationSelection.js';
import { ActivityHUD } from '../ui/ActivityHUD.js';
import { openSettings, starRow } from '../ui/Dialogs.js';
import { h, icon, nextFrame, wait, prefersReducedMotion } from '../ui/dom.js';

/**
 * Racine de l'application : crée tous les systèmes, déroule le chargement et gère la navigation
 * entre les trois écrans : menu ⇄ labo (choix de l'organe) ⇄ activité.
 */
export class Game {
  constructor({ canvas, uiRoot, fadeEl }) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.fadeEl = fadeEl;
    this.screen = null;
    this.transitioning = false;
    this.pendingDiploma = false;
    this._cleanups = [];
  }

  // ── démarrage ─────────────────────────────────────────────────────────────
  async init() {
    this.loading = new LoadingScreen(this.uiRoot);
    const steps = [
      ['Récupération de ta progression…', () => {
        this.save = new SaveManager();
        this.progress = new ProgressManager(this.save);
      }],
      ['Vérification des graphismes…', () => this._checkWebGL()],
      ['Réglage des sons…', () => { this.audio = new AudioManager(this.save); }],
      ['Recherche des modèles 3D…', async () => {
        this.assets = new AssetManager();
        this.assetReport = await this.assets.preload();
      }],
      ['Allumage de l’écran 3D…', () => { this.scenes = new SceneManager(this.canvas); }],
      ['Installation du labo…', () => { this.scenes.register('menu', new MenuView()); }],
      ['Réveil des organes…', () => {
        this.hubView = new HubView(this.progress);
        this.scenes.register('hub', this.hubView);
      }],
      ['Préparation des activités…', () => {
        this.activityView = new ActivityView();
        this.activityView.onSfx = (n) => this.audio.play(n);
        this.scenes.register('activity', this.activityView);
      }],
      ['Préparation des boutons…', () => this._buildUI()],
    ];

    try {
      for (let i = 0; i < steps.length; i++) {
        this.loading.set(i / steps.length, steps[i][0]);
        await nextFrame(); // le navigateur peint la barre avant le travail (synchrone) de l'étape
        await steps[i][1]();
      }
      this.loading.set(1, 'C’est prêt !');
      await nextFrame();
    } catch (err) {
      console.error('[Game] démarrage impossible', err);
      this.loading.showError('Le jeu n’a pas pu démarrer', err?.message ?? 'Un problème est survenu pendant le chargement.');
      return false;
    }

    this.screen = 'menu';
    this.scenes.switchTo('menu');
    this.menu.show();
    this.scenes.start();
    await this.loading.hide();
    return true;
  }

  _checkWebGL() {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) throw new Error('WebGL n’est pas disponible dans ce navigateur. Essaie une version récente de Chrome, Edge, Firefox ou Safari, avec l’accélération matérielle activée.');
    // Le contexte de test sert aussi à choisir le niveau de qualité (carte graphique, appareil)…
    this.quality = applyQuality(this.save?.settings.graphics ?? 'auto', gl);
    // …puis il est rendu tout de suite : un contexte WebGL oublié garde de la mémoire GPU et compte dans la limite du navigateur.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probe.width = probe.height = 1;
  }

  _buildUI() {
    this.modals = new ModalManager(this.uiRoot, this.audio);
    this.toasts = new ToastManager(this.uiRoot);
    this.menu = new Menu(this);
    this.stationSelection = new StationSelection(this);
    this.activityHud = new ActivityHUD(this);
    this.controller = new ActivityController({ view: this.activityView, hud: this.activityHud, sfx: (n) => this.audio.play(n), speak: (t) => this.speak(t) });
    this._on(this.controller, 'finish', (result) => this._onActivityFinish(result));
    this.screens = {
      menu: { ui: this.menu, view: 'menu' },
      hub: { ui: this.stationSelection, view: 'hub' },
      activity: { ui: this.activityHud, view: 'activity' },
    };

    this.settingsBtn = h('button', { class: 'icon-btn corner-btn', type: 'button', 'aria-label': 'Réglages', onClick: () => openSettings(this) }, icon('sliders'));
    this.soundBtn = h('button', { class: 'icon-btn corner-btn', type: 'button', 'data-sound': 'none', onClick: () => { this.audio.unlock(); this.audio.toggleMuted(); } });
    this.uiRoot.append(h('div', { class: 'corner-controls' }, this.settingsBtn, this.soundBtn));
    this._syncSoundButton();

    this._on(this.save, 'settings', () => this._syncSoundButton());
    this._on(this.save, 'change', (e) => this._onProgressChanged(e));
    this._wireButtonSounds();
    this._wireAudioUnlock();

    // Un contexte WebGL perdu ne se récupère pas proprement : on le dit et on propose de recharger.
    const onLost = (e) => {
      e.preventDefault();
      this.scenes?.stop();
      this.loading?.showError('Les graphismes se sont arrêtés', 'Le navigateur a coupé la carte graphique. Recharge la page pour continuer : ta progression est sauvegardée.');
    };
    this.canvas.addEventListener('webglcontextlost', onLost);
    this._cleanups.push(() => this.canvas.removeEventListener('webglcontextlost', onLost));

    const onVisibility = () => {
      if (!this.audio?.ctx) return;
      if (document.hidden) { this.audio.ctx.suspend(); if (this.screen === 'activity') this.pauseActivity(); }
      else if (!this.audio.muted) this.audio.ctx.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    this._cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
  }

  _on(bus, type, fn) { this._cleanups.push(bus.on(type, fn)); }

  /** Lit une phrase à voix haute (voix française du navigateur), sauf si le son est coupé. `null` = se taire. */
  speak(text) {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    synth.cancel();
    if (!text || this.audio?.muted) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    u.rate = 0.92;
    u.pitch = 1.1;
    const voice = synth.getVoices?.().find((v) => v.lang?.toLowerCase().startsWith('fr'));
    if (voice) u.voice = voice;
    synth.speak(u);
  }

  _syncSoundButton() {
    const muted = this.audio.muted;
    this.soundBtn.replaceChildren(icon(muted ? 'soundOff' : 'soundOn'));
    this.soundBtn.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son');
    this.soundBtn.setAttribute('aria-pressed', String(muted));
  }

  /** Les navigateurs n'autorisent le son qu'après un geste : on le débloque au premier clic, toucher ou touche. */
  _wireAudioUnlock() {
    const unlock = () => this.audio.unlock();
    ['pointerdown', 'keydown'].forEach((type) => {
      window.addEventListener(type, unlock, { once: true, capture: true });
      this._cleanups.push(() => window.removeEventListener(type, unlock, { capture: true }));
    });
  }

  _wireButtonSounds() {
    const onClick = (e) => {
      const el = e.target.closest?.('button, .btn');
      if (!el || el.disabled) return;
      const name = el.dataset.sound;
      if (name === 'none') return;
      this.audio.play(name ?? 'click');
    };
    let lastHover = null;
    const onOver = (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest?.('.btn, .zone-label, .station-row');
      if (el && el !== lastHover && !el.disabled) this.audio.play('hover');
      lastHover = el ?? null;
    };
    document.addEventListener('click', onClick);
    document.addEventListener('pointerover', onOver);
    this._cleanups.push(() => { document.removeEventListener('click', onClick); document.removeEventListener('pointerover', onOver); });
  }

  // ── navigation ────────────────────────────────────────────────────────────
  async _fade(on) {
    this.fadeEl.classList.toggle('is-on', on);
    await wait(prefersReducedMotion() ? 0 : 320);
  }

  /** Transition en fondu entre les écrans. `opts.select` présélectionne un organe dans le labo. */
  async goTo(screen, opts = {}) {
    if (this.transitioning) return;
    if (screen === this.screen) {
      if (screen === 'hub' && opts.select) this.stationSelection.select(opts.select);
      return;
    }
    this.transitioning = true;
    this.modals.closeAll();
    try {
      await this._fade(true);
      this.screens[this.screen].ui.hide();
      const to = this.screens[screen];
      this.scenes.switchTo(to.view);
      to.ui.show(opts);
      this.screen = screen;
      await nextFrame();
      await this._fade(false);
    } finally {
      this.transitioning = false;
    }
    if (screen === 'hub' && this.pendingDiploma) { this.pendingDiploma = false; this.openDiploma(); }
  }

  // ── activités ─────────────────────────────────────────────────────────────
  /** Bouton « Commencer » d'une fiche d'organe. */
  startStation(id) {
    if (!PLAYABLE_STATIONS.includes(id) || !this.progress.save.isUnlocked(id)) {
      this.toasts.show('Bientôt !', `${STATIONS[id].name} n’est pas encore ouvert.`, { iconName: 'flag' });
      return;
    }
    this.goTo('activity', { station: id });
  }

  startActivity(id) { this.controller.begin(id); }
  stopActivity() { this.controller.stop(); }

  pauseActivity() {
    if (this.screen !== 'activity' || this.transitioning || this.modals.isOpen) return;
    const id = this.controller.stationId;
    this.activityView.setPaused(true);
    this.modals.open({
      title: 'Pause',
      body: h('p', { class: 'modal-text' }, 'Prends ton temps ! Que veux-tu faire ?'),
      onClose: () => this.activityView.setPaused(false),
      actions: [
        { label: 'Quitter', variant: 'ghost', sound: 'back', onClick: () => this.goTo('hub', { select: id }) },
        { label: 'Recommencer', variant: 'sun', icon: 'restart', onClick: () => this.controller.restart() },
        { label: 'Reprendre', icon: 'play' },
      ],
    });
  }

  _onActivityFinish({ stationId, score, max, stars }) {
    this.save.completeStation(stationId, { score, stars });
    this.audio.play('success');
    const s = STATIONS[stationId];
    this.modals.open({
      title: `Bravo ! ${s.name} : découvert !`,
      dismissible: false,
      body: h('div', { class: 'results' },
        h('div', { class: 'results-stars' }, starRow(stars)),
        h('p', { class: 'results-score' }, `${score} points sur ${max}`),
        h('p', { class: 'modal-text' }, RESULT_MESSAGES[stars])),
      actions: [
        { label: 'Rejouer', variant: 'ghost', icon: 'restart', onClick: () => this.controller.restart() },
        { label: 'Retour au labo', icon: 'flag', onClick: () => this.goTo('hub', { select: stationId }) },
      ],
    });
  }

  /** Le grand diplôme, quand les cinq organes sont découverts. */
  openDiploma() {
    const { progress } = this;
    const rows = progress.stationIds;
    this.audio.play('success');
    this.modals.open({
      title: 'Diplôme du petit docteur',
      wide: true,
      body: h('div', { class: 'diploma' },
        h('p', { class: 'diploma-lead' }, progress.completedCount === progress.totalCount
          ? 'Bravo ! Tu as réveillé tout le corps. Tu connais maintenant ton cœur, tes poumons, ton cerveau, tes muscles et ta digestion !'
          : 'Continue : il reste des organes à découvrir !'),
        h('ul', { class: 'diploma-list' }, rows.map((id) => h('li', {}, h('span', {}, STATIONS[id].name), starRow(progress.stars(id))))),
        h('p', { class: 'diploma-total' }, `${progress.totalScore} points · ${progress.totalStars} étoiles sur ${progress.maxStars}`)),
      actions: [{ label: 'Continuer à jouer', icon: 'star' }],
    });
  }

  // ── réactions à la progression ────────────────────────────────────────────
  _onProgressChanged(event) {
    const visible = this.scenes.current === this.hubView;
    if (visible) this.hubView.applyProgress(event.type === 'complete');
    else if (event.type === 'reset') this.hubView.applyProgress(false);
    else if (event.type === 'complete') this.hubView.animateOnEnter = true; // l'organe s'illuminera au retour dans le labo
    this.stationSelection.refresh();
    this.menu.refresh();
    if (event.type !== 'complete') return;

    const inActivity = this.screen === 'activity';
    const data = this.save.stationData(event.id);
    if (!inActivity) {
      this.audio.play('success');
      this.toasts.show(`Bravo ! ${STATIONS[event.id].name} : découvert !`, 'Il s’illumine dans le corps du labo.', { iconName: 'star', tone: 'leaf' });
    }
    const notes = [];
    if (event.firstTime && this.progress.completedCount === 1) notes.push(['Premier organe découvert !', 'Tu viens de commencer ton voyage dans le corps.', 'star']);
    if (data.stars === 3) notes.push(['Trois étoiles !', 'Tu es un champion !', 'star']);
    if (event.unlockedNext?.length) notes.push(['Nouvel organe débloqué', event.unlockedNext.map((id) => STATIONS[id].name).join(', '), 'flag']);
    notes.forEach(([title, text, ic], i) => setTimeout(() => {
      if (i === 0) this.audio.play('unlock');
      this.toasts.show(title, text, { iconName: ic });
    }, 900 + i * 1500));
    if (this.progress.completedCount === this.progress.totalCount && event.firstTime) this.pendingDiploma = true;
  }

  /** Outil de développement (Réglages → Outils) : découvre l'organe suivant avec un résultat aléatoire. */
  devCompleteNext() {
    const id = this.progress.nextStationId;
    if (!id) {
      this.toasts.show('Tout est découvert', 'Les cinq organes sont déjà découverts.', { iconName: 'star', tone: 'leaf' });
      return;
    }
    this.save.completeStation(id, { score: 80 + Math.floor(Math.random() * 70), stars: 1 + Math.floor(Math.random() * 3) });
  }

  dispose() {
    this._cleanups.forEach((fn) => fn());
    this._cleanups.length = 0;
    this.activityHud?.dispose();
    this.controller?.stop();
    this.modals?.dispose();
    this.scenes?.dispose();
    this.audio?.dispose();
    this.assets?.dispose();
    disposeShared();
    disposeParticleTexture();
    disposeOrganTextures();
    this.uiRoot.replaceChildren();
  }
}
