import { h, logoMark, wait } from './dom.js';

/** Real loading screen: the bar only moves when Game.init() actually finishes a step. */
export class LoadingScreen {
  constructor(root) {
    this.bar = h('div', { class: 'loader-fill' });
    this.track = h('div', { class: 'loader-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Chargement' }, this.bar);
    this.text = h('p', { class: 'loader-text' }, 'Allumage du laboratoire…');
    this.percent = h('span', { class: 'loader-percent' }, '0%');
    this.content = h('div', { class: 'loader-card' },
      h('div', { class: 'loader-brand' }, logoMark(), h('span', { class: 'loader-title' }, 'KiddoBody 3D')),
      this.track,
      h('div', { class: 'loader-row' }, this.text, this.percent));
    this.el = h('section', { class: 'loading', 'aria-live': 'polite' }, this.content);
    root.append(this.el);
  }

  set(progress, label) {
    const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
    this.bar.style.width = `${pct}%`;
    this.track.setAttribute('aria-valuenow', String(pct));
    this.percent.textContent = `${pct}%`;
    if (label) this.text.textContent = label;
  }

  async hide() {
    this.el.classList.add('is-hidden');
    await wait(450);
    this.el.remove();
  }

  /** Friendly fatal error (no WebGL, crash during start-up, lost graphics context…). */
  showError(title, message) {
    this.el.classList.remove('is-hidden');
    this.content.replaceChildren(
      h('div', { class: 'loader-brand' }, logoMark(), h('span', { class: 'loader-title' }, 'KiddoBody 3D')),
      h('h2', { class: 'loader-error-title' }, title),
      h('p', { class: 'loader-error-text' }, message),
      h('button', { class: 'btn', type: 'button', onClick: () => location.reload() }, 'Recharger le jeu'),
    );
    if (!this.el.isConnected) document.body.append(this.el);
  }
}
