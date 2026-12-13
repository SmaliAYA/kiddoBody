import { h, icon } from './dom.js';
import { HOW_TO_PLAY, SCORES, STATIONS, STATION_ORDER } from '../config/gameConfig.js';

const SCORE_LABELS = {
  correctAnswer: 'Bonne réponse',
  perfectRhythm: 'Rythme parfait',
  memoryPair: 'Paire trouvée',
  foodDelivered: 'Aliment au bon endroit',
};

export function starRow(count, max = 3) {
  return h('span', { class: 'stars', role: 'img', 'aria-label': `${count} étoile${count > 1 ? 's' : ''} sur ${max}` },
    Array.from({ length: max }, (_, i) => h('span', { class: `star ${i < count ? 'is-on' : ''}` }, icon('star'))));
}

export function statusChip(status, stars = 0) {
  if (status === 'locked') return h('span', { class: 'chip chip-locked' }, icon('lock'), 'Verrouillé');
  if (status === 'completed') return h('span', { class: 'chip chip-done' }, icon('check'), stars ? starRow(stars) : 'Découvert');
  return h('span', { class: 'chip chip-ready' }, 'À découvrir');
}

export function openHowToPlay(game) {
  const controls = h('ul', { class: 'controls-list' }, HOW_TO_PLAY.controls.map((c) =>
    h('li', {}, h('span', { class: 'keys' }, c.keys.map((k) => h('kbd', {}, k))), h('span', {}, c.label))));
  const goals = h('ol', { class: 'goal-list' }, HOW_TO_PLAY.goals.map((g) => h('li', {}, g)));
  const scores = h('ul', { class: 'score-list' }, Object.entries(SCORES).map(([key, value]) =>
    h('li', {}, h('span', {}, SCORE_LABELS[key] ?? key), h('strong', { class: 'pos' }, `+${value} points`))));

  game.modals.open({
    title: 'Comment jouer ?',
    wide: true,
    body: h('div', { class: 'howto' },
      h('section', {}, h('h3', {}, 'Ton but'), goals),
      h('section', {}, h('h3', {}, 'Comment faire'), controls),
      h('section', {}, h('h3', {}, 'Les points (on n’en perd jamais !)'), scores)),
    actions: [{ label: 'J’ai compris', icon: 'check' }],
  });
}

export function openStations(game) {
  const { progress } = game;
  const rows = STATION_ORDER.map((id) => {
    const s = STATIONS[id];
    const status = progress.status(id);
    return h('li', {}, h('button', {
      class: 'station-row', type: 'button', 'data-status': status, style: { '--accent': s.accent },
      onClick: () => { handle.close(); game.goTo('hub', { select: id }); },
    },
    h('span', { class: 'station-num' }, s.order),
    h('span', { class: 'station-info' }, h('strong', {}, s.name), h('span', {}, s.tagline)),
    statusChip(status, progress.stars(id))));
  });

  const handle = game.modals.open({
    title: 'Les organes',
    wide: true,
    body: h('div', {},
      h('p', { class: 'modal-text' }, 'Cinq organes à découvrir. La digestion s’ouvre quand tu as découvert les quatre autres !'),
      h('ul', { class: 'station-list' }, rows)),
    actions: [
      { label: 'Fermer', variant: 'ghost', sound: 'back' },
      { label: 'Ouvrir le labo', icon: 'flag', onClick: () => game.goTo('hub') },
    ],
  });
  return handle;
}

export function openSettings(game) {
  const { save, audio, progress } = game;

  const mute = h('input', { type: 'checkbox', role: 'switch', id: 'set-mute', 'data-sound': 'none' });
  mute.checked = save.settings.muted;
  mute.addEventListener('change', () => audio.setMuted(mute.checked));

  const slider = (id, key, previewSound) => {
    const input = h('input', { type: 'range', id, min: '0', max: '100', step: '5', value: String(Math.round(save.settings[key] * 100)) });
    input.addEventListener('input', () => { save.setSetting(key, Number(input.value) / 100); audio.applySettings(); });
    if (previewSound) input.addEventListener('change', () => audio.play(previewSound));
    return input;
  };

  const progressSummary = () => `${progress.completedCount} organe${progress.completedCount > 1 ? 's' : ''} sur ${progress.totalCount} · ${progress.totalScore} points · ${progress.totalStars} étoiles`;
  const summary = h('p', { class: 'setting-hint' }, progressSummary());

  const resetBtn = h('button', {
    class: 'btn btn-danger btn-small', type: 'button',
    onClick: async () => {
      const yes = await game.modals.confirm({
        title: 'Tout effacer ?',
        message: 'Tes étoiles, tes points et les organes découverts seront effacés. Les réglages de son sont gardés. On ne peut pas revenir en arrière.',
        confirmLabel: 'Oui, tout effacer', cancelLabel: 'Non, je garde tout', danger: true,
      });
      if (yes) {
        save.resetProgress();
        game.toasts.show('Progression effacée', 'Le corps se rendort. À toi de le réveiller !', { iconName: 'restart', tone: 'coral' });
        summary.textContent = progressSummary();
      }
    },
  }, icon('restart'), 'Effacer la progression');

  const graphics = h('select', { id: 'set-gfx', class: 'setting-select' },
    [['auto', 'Automatique'], ['low', 'Légers (rapide)'], ['high', 'Jolis (carte graphique)']].map(([v, label]) => {
      const o = h('option', { value: v }, label);
      if ((save.settings.graphics ?? 'auto') === v) o.selected = true;
      return o;
    }));
  const gfxHint = h('span', {}, `En ce moment : ${game.quality === 'low' ? 'légers' : 'jolis'}`);
  graphics.addEventListener('change', () => {
    save.setSetting('graphics', graphics.value);
    gfxHint.textContent = 'Recharge la page pour appliquer le changement.';
  });

  const rows = [
    h('div', { class: 'setting-row' },
      h('label', { for: 'set-mute' }, h('strong', {}, 'Couper tous les sons'), h('span', {}, 'Musique, bruitages et ambiance')), mute),
    h('div', { class: 'setting-row' },
      h('label', { for: 'set-music' }, h('strong', {}, 'Musique et ambiance')), slider('set-music', 'music')),
    h('div', { class: 'setting-row' },
      h('label', { for: 'set-sfx' }, h('strong', {}, 'Bruitages')), slider('set-sfx', 'sfx', 'collect')),
    h('div', { class: 'setting-row' },
      h('label', { for: 'set-gfx' }, h('strong', {}, 'Graphismes'), gfxHint), graphics),
    h('div', { class: 'setting-row setting-row-stack' },
      h('div', {}, h('strong', {}, 'Progression enregistrée'), summary), resetBtn),
  ];

  if (import.meta.env?.DEV) {
    rows.push(h('div', { class: 'setting-row setting-row-stack dev-box' },
      h('div', {}, h('strong', {}, 'Outils de développement'), h('span', { class: 'setting-hint' }, 'Visible seulement avec npm run dev. Teste les déblocages et l’illumination des organes avant que les activités existent.')),
      h('button', {
        class: 'btn btn-sun btn-small', type: 'button',
        onClick: () => { game.devCompleteNext(); summary.textContent = progressSummary(); },
      }, 'Simuler : découvrir l’organe suivant')));
  }

  return game.modals.open({
    title: 'Réglages',
    body: h('div', { class: 'settings' }, rows),
    actions: [{ label: 'Terminé', icon: 'check' }],
  });
}
