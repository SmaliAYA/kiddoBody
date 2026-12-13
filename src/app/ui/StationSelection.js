import { h, icon } from './dom.js';
import { STATIONS, STATION_ORDER, PLAYABLE_STATIONS } from '../config/gameConfig.js';
import { starRow, statusChip } from './Dialogs.js';

/**
 * HUD of the island map: back button, global score/progress, one clickable label per station zone
 * (pinned to the 3D zone every frame) and the briefing panel of the selected station.
 */
export class StationSelection {
  constructor(game) {
    this.game = game;
    this.selectedId = null;
    this.labels = new Map();
    this._lastPos = new Map();

    // Top bar
    this.scoreValue = h('strong', {}, '0');
    this.starsValue = h('strong', {}, '0 / 12');
    this.barFill = h('div', { class: 'progress-fill' });
    this.progressText = h('span', {}, '0 / 4 organes');
    this.bar = h('div', { class: 'progress-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Corps réveillé' }, this.barFill);

    this.diplomaBtn = h('button', { class: 'btn btn-sun btn-small', type: 'button', hidden: true, onClick: () => game.openDiploma() }, icon('star'), 'Mon diplôme');
    const topbar = h('header', { class: 'hud' },
      h('button', { class: 'btn btn-ghost btn-small', type: 'button', 'data-sound': 'back', onClick: () => game.goTo('menu') }, icon('back'), 'Menu'),
      this.diplomaBtn,
      h('div', { class: 'hud-stats panel' },
        h('div', { class: 'stat' }, h('span', {}, 'Score'), this.scoreValue),
        h('div', { class: 'stat' }, h('span', {}, 'Étoiles'), this.starsValue),
        h('div', { class: 'stat stat-progress' }, h('span', {}, 'Corps réveillé'), this.bar, this.progressText)));

    // Zone labels
    this.labelLayer = h('div', { class: 'labels' });
    for (const id of STATION_ORDER) {
      const label = h('button', { class: 'zone-label', type: 'button', 'data-id': id, style: { '--accent': STATIONS[id].accent }, onClick: () => this.select(id) });
      this.labels.set(id, label);
      this.labelLayer.append(label);
    }

    // Briefing panel
    this.panel = h('aside', { class: 'briefing panel', 'aria-label': 'Fiche de l’organe', 'aria-live': 'polite' });
    this.hint = h('p', { class: 'map-hint' }, 'Touche une station du labo pour la découvrir. Glisse pour tourner, pince ou molette pour zoomer.');

    this.el = h('section', { class: 'screen map', hidden: true, 'aria-label': 'Carte du labo' }, topbar, this.labelLayer, this.panel, this.hint);
    game.uiRoot.append(this.el);
  }

  // ── lifecycle ─────────────────────────────────────────────────────────────
  show({ select } = {}) {
    this.el.hidden = false;
    this.hubView = this.game.hubView;
    this.hubView.onSelect = (id) => this.select(id);
    this.hubView.onHover = (id) => this.labels.forEach((l, key) => l.classList.toggle('is-hover', key === id));
    this.hubView.onFrame = () => this._placeLabels();
    this.select(select ?? this.game.progress.suggestedStationId, { silent: true });
    requestAnimationFrame(() => this.el.classList.add('is-active'));
  }

  hide() {
    this.el.classList.remove('is-active');
    this.el.hidden = true;
    if (this.hubView) { this.hubView.onSelect = this.hubView.onHover = this.hubView.onFrame = null; }
  }

  // ── content ───────────────────────────────────────────────────────────────
  select(id, { silent = false } = {}) {
    if (!silent && id !== this.selectedId) this.game.audio.play('select');
    this.selectedId = id;
    this.game.hubView.setSelected(id);
    this.refresh();
  }

  deselect() {
    this.selectedId = null;
    this.game.hubView.setSelected(null);
    this.refresh();
  }

  refresh() {
    const { progress } = this.game;
    this.scoreValue.textContent = String(progress.totalScore);
    this.starsValue.textContent = `${progress.totalStars} / ${progress.maxStars}`;
    this.barFill.style.width = `${progress.percent}%`;
    this.bar.setAttribute('aria-valuenow', String(progress.percent));
    this.diplomaBtn.hidden = progress.completedCount !== progress.totalCount;
    this.progressText.textContent = `${progress.completedCount} / ${progress.totalCount} organes`;

    for (const id of STATION_ORDER) {
      const label = this.labels.get(id);
      const status = progress.status(id);
      label.dataset.status = status;
      label.classList.toggle('is-selected', id === this.selectedId);
      label.setAttribute('aria-pressed', String(id === this.selectedId));
      label.setAttribute('aria-label', `${STATIONS[id].name}, ${{ locked: 'verrouillé', available: 'à découvrir', completed: 'découvert' }[status]}`);
      label.replaceChildren(
        h('span', { class: 'zone-num' }, STATIONS[id].order),
        h('span', { class: 'zone-name' }, STATIONS[id].name),
        statusChip(status, progress.stars(id)));
    }
    this._renderPanel();
  }

  _renderPanel() {
    const id = this.selectedId;
    this.panel.classList.toggle('is-open', Boolean(id));
    this.hint.hidden = Boolean(id);
    if (!id) { this.panel.replaceChildren(); return; }

    const { game } = this;
    const { progress } = game;
    const m = STATIONS[id];
    const status = progress.status(id);
    const needs = m.requires.map((r) => STATIONS[r].name.toLowerCase()).join(', ');
    const canStart = PLAYABLE_STATIONS.includes(id) && status !== 'locked';

    let caption = '';
    if (status === 'locked') caption = `Découvre d’abord : ${needs}.`;
    else if (!PLAYABLE_STATIONS.includes(id)) caption = 'Cette activité arrive bientôt.';

    this.panel.style.setProperty('--accent', m.accent);
    this.panel.replaceChildren(
      h('button', { class: 'icon-btn panel-close', type: 'button', 'aria-label': 'Fermer la fiche', onClick: () => this.deselect() }, icon('close')),
      h('div', { class: 'briefing-head' },
        h('span', { class: 'station-num' }, m.order),
        h('div', {}, h('h2', {}, m.name), h('p', { class: 'briefing-tagline' }, m.tagline))),
      h('div', { class: 'briefing-meta' },
        statusChip(status, progress.stars(id)),
        status === 'completed' ? h('span', { class: 'best' }, `Record : ${progress.bestScore(id)} pts`) : null),
      h('p', { class: 'briefing-text' }, m.description),
      h('h3', {}, 'Ce que tu vas faire'),
      h('ul', { class: 'objectives' }, m.objectives.map((o) => h('li', {}, o))),
      h('div', { class: 'fact' }, icon('bulb'), h('p', {}, h('strong', {}, 'Le savais-tu ? '), m.fact)),
      status === 'completed' ? h('div', { class: 'briefing-stars' }, starRow(progress.stars(id))) : null,
      h('button', {
        class: 'btn btn-play-station', type: 'button', disabled: !canStart,
        onClick: () => game.startStation(id),
      }, icon(status === 'locked' ? 'lock' : 'play'), status === 'completed' ? 'Rejouer' : 'Commencer'),
      caption ? h('p', { class: 'briefing-caption' }, caption) : null);
  }

  // ── per-frame label placement ─────────────────────────────────────────────
  _placeLabels() {
    const w = window.innerWidth, h2 = window.innerHeight;
    for (const [id, label] of this.labels) {
      const p = this.hubView.project(id, w, h2);
      if (!p) { label.style.visibility = 'hidden'; continue; }
      const last = this._lastPos.get(id);
      if (!last || Math.abs(last.x - p.x) > 0.4 || Math.abs(last.y - p.y) > 0.4) {
        label.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
        this._lastPos.set(id, p);
      }
      label.style.visibility = 'visible';
    }
  }
}
