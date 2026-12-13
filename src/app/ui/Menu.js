import { h, icon, logoMark } from './dom.js';
import { openHowToPlay, openStations, openSettings } from './Dialogs.js';

/** Menu principal : la salle de labo 3D est dessinée derrière par MenuView. */
export class Menu {
  constructor(game) {
    this.game = game;
    const button = (label, iconName, onClick, variant = '', extra = {}) =>
      h('button', { class: `btn menu-btn ${variant}`.trim(), type: 'button', onClick, ...extra }, icon(iconName), h('span', {}, label));

    this.playBtn = button('Jouer', 'play', () => game.goTo('hub'), 'btn-play', { 'data-autofocus': '' });
    this.el = h('section', { class: 'screen menu', hidden: true, 'aria-label': 'Menu principal' },
      h('div', { class: 'menu-inner' },
        h('header', { class: 'logo' },
          logoMark(),
          h('h1', { class: 'logo-word' }, 'KiddoBody'),
          h('span', { class: 'logo-badge' }, '3D')),
        h('p', { class: 'tagline' }, 'Mon corps, mes découvertes !'),
        h('nav', { class: 'menu-buttons', 'aria-label': 'Menu principal' },
          this.playBtn,
          button('Les organes', 'flag', () => openStations(game), 'btn-sun'),
          button('Comment jouer ?', 'book', () => openHowToPlay(game), 'btn-ghost'),
          button('Réglages', 'sliders', () => openSettings(game), 'btn-ghost')),
        this.progressLine = h('p', { class: 'menu-progress' })));
    game.uiRoot.append(this.el);
  }

  refresh() {
    const { progress } = this.game;
    this.progressLine.textContent = progress.completedCount
      ? `${progress.completedCount} organe${progress.completedCount > 1 ? 's' : ''} sur ${progress.totalCount} découvert${progress.completedCount > 1 ? 's' : ''} · ${progress.totalStars} étoiles`
      : 'Le labo t’attend. Prêt pour l’aventure ?';
  }

  show() {
    this.refresh();
    this.el.hidden = false;
    requestAnimationFrame(() => { this.el.classList.add('is-active'); this.playBtn.focus({ preventScroll: true }); });
  }

  hide() {
    this.el.classList.remove('is-active');
    this.el.hidden = true;
  }
}
