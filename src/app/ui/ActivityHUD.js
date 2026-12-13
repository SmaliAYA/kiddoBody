import { h, icon } from './dom.js';
import { STATIONS } from '../config/gameConfig.js';

/**
 * Interface des activités : barre du haut (pause, étapes, score), carte d'instruction en bas,
 * bulle de commentaire et zone de commandes propre à chaque mode (boutons, curseur, quiz…).
 */
export class ActivityHUD {
  constructor(game) {
    this.game = game;
    this.score = h('strong', {}, '0');
    this.pills = h('ol', { class: 'step-pills' });
    this.title = h('h2', {});
    this.text = h('p', {});
    this.counter = h('p', { class: 'activity-counter', 'aria-live': 'polite' });
    this.controls = h('div', { class: 'activity-controls' });
    this.bubble = h('p', { class: 'say-bubble', role: 'status', 'aria-live': 'polite' });
    this.stationName = h('span', { class: 'activity-station' });

    this.el = h('section', { class: 'screen activity', hidden: true, 'aria-label': 'Activité' },
      h('header', { class: 'hud activity-top' },
        h('button', { class: 'btn btn-ghost btn-small', type: 'button', onClick: () => game.pauseActivity() }, icon('sliders'), 'Pause'),
        h('div', { class: 'hud-stats panel' }, this.stationName, this.pills, h('div', { class: 'stat' }, h('span', {}, 'Points'), this.score))),
      h('div', { class: 'activity-bottom' },
        this.bubble,
        this.controls,
        h('div', { class: 'instruction panel' }, this.title, this.text, this.counter)));
    game.uiRoot.append(this.el);
    this._sayTimer = null;
    this._lastCounter = '';

    // Échap = pause. On agit au « keyup » pour ne pas se mélanger avec la fermeture d'une fenêtre (qui se fait au keydown).
    this._escWasOpen = false;
    this._kd = (e) => { if (e.key === 'Escape') this._escWasOpen = game.modals.isOpen; };
    this._ku = (e) => { if (e.key === 'Escape' && this.visible && !this._escWasOpen && !game.modals.isOpen) game.pauseActivity(); };
    window.addEventListener('keydown', this._kd, true);
    window.addEventListener('keyup', this._ku);
    this.visible = false;
  }

  // ── interface utilisée par les modes et le contrôleur ─────────────────────
  setScore(n) { this.score.textContent = String(n); }

  setStep(index, step, steps) {
    this.pills.replaceChildren(...steps.map((s, i) => h('li', { class: i < index ? 'is-done' : i === index ? 'is-current' : '' },
      h('span', { class: 'pill-num' }, i < index ? icon('check') : i + 1), h('span', { class: 'pill-label' }, s.title))));
    this.title.textContent = step.title;
    this.text.textContent = step.text;
    this.setCounter('');
    this.setControls(null);
  }

  say(text) {
    clearTimeout(this._sayTimer);
    this.bubble.textContent = text;
    this.bubble.classList.toggle('is-on', Boolean(text));
    if (text) this._sayTimer = setTimeout(() => this.bubble.classList.remove('is-on'), Math.min(9000, 3500 + text.length * 45));
  }

  setCounter(text) {
    if (text === this._lastCounter) return;
    this._lastCounter = text;
    this.counter.textContent = text;
  }

  setControls(node) { this.controls.replaceChildren(...(node ? [node] : [])); }

  // ── cycle de vie d'écran ──────────────────────────────────────────────────
  show({ station } = {}) {
    this.visible = true;
    this.stationName.textContent = STATIONS[station]?.name ?? '';
    this.el.style.setProperty('--accent', STATIONS[station]?.accent ?? '#3fa9ea');
    this.el.hidden = false;
    this.setScore(0);
    requestAnimationFrame(() => this.el.classList.add('is-active'));
    this.game.startActivity(station);
  }

  hide() {
    this.visible = false;
    this.el.classList.remove('is-active');
    this.el.hidden = true;
    clearTimeout(this._sayTimer);
    this.game.stopActivity();
  }

  dispose() {
    window.removeEventListener('keydown', this._kd, true);
    window.removeEventListener('keyup', this._ku);
  }
}
