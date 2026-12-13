import { EventBus } from '../core/EventBus.js';
import { STORAGE_KEY, STATION_ORDER, STATIONS, DEFAULT_SETTINGS } from '../config/gameConfig.js';

const clampInt = (v, min, max) => Math.min(max, Math.max(min, Number.isFinite(v) ? Math.round(v) : min));

/** Une station est ouverte quand tous les organes qu'elle exige sont découverts. */
const unlockedIds = (stations) => STATION_ORDER.filter((id) => STATIONS[id].requires.every((r) => stations[r].completed));

function defaultState() {
  const stations = {};
  for (const id of STATION_ORDER) stations[id] = { completed: false, stars: 0, bestScore: 0 };
  return { version: 1, totalScore: 0, unlocked: unlockedIds(stations), stations, settings: { ...DEFAULT_SETTINGS } };
}

/** Rend n'importe quel objet lu depuis le stockage sûr : clés inconnues ignorées, nombres bornés, déblocages recalculés. */
export function sanitizeState(raw) {
  const state = defaultState();
  if (!raw || typeof raw !== 'object') return state;

  for (const id of STATION_ORDER) {
    const s = raw.stations?.[id];
    if (!s) continue;
    state.stations[id] = {
      completed: s.completed === true,
      stars: clampInt(s.stars, 0, 3),
      bestScore: clampInt(s.bestScore, 0, 100000),
    };
  }
  // Une station ne peut pas être « terminée » si ses prérequis ne le sont pas (données trafiquées ou abîmées).
  for (const id of STATION_ORDER) {
    if (!STATIONS[id].requires.every((r) => state.stations[r].completed)) state.stations[id] = { completed: false, stars: 0, bestScore: 0 };
  }
  state.unlocked = unlockedIds(state.stations);
  state.totalScore = STATION_ORDER.reduce((sum, id) => sum + state.stations[id].bestScore, 0);

  const s = raw.settings ?? {};
  state.settings = {
    muted: s.muted === true,
    music: typeof s.music === 'number' ? Math.min(1, Math.max(0, s.music)) : DEFAULT_SETTINGS.music,
    sfx: typeof s.sfx === 'number' ? Math.min(1, Math.max(0, s.sfx)) : DEFAULT_SETTINGS.sfx,
    graphics: ['auto', 'low', 'high'].includes(s.graphics) ? s.graphics : DEFAULT_SETTINGS.graphics,
  };
  return state;
}

/**
 * Sauvegarde dans localStorage. Toute panne (navigation privée, quota, JSON abîmé) retombe sur un état
 * en mémoire : le jeu ne plante jamais à cause du stockage.
 */
export class SaveManager extends EventBus {
  constructor(storage = globalThis.localStorage) {
    super();
    this.storage = storage;
    this.state = this._load();
  }

  _load() {
    try {
      const text = this.storage?.getItem(STORAGE_KEY);
      return sanitizeState(text ? JSON.parse(text) : null);
    } catch (err) {
      console.warn('[SaveManager] lecture impossible, on repart de zéro.', err);
      return defaultState();
    }
  }

  _persist() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('[SaveManager] sauvegarde impossible.', err);
    }
  }

  get settings() { return this.state.settings; }

  isUnlocked(id) { return this.state.unlocked.includes(id); }
  isCompleted(id) { return this.state.stations[id]?.completed === true; }
  stationData(id) { return this.state.stations[id]; }

  setSetting(key, value) {
    if (!(key in this.state.settings)) return;
    this.state.settings[key] = value;
    this._persist();
    this.emit('settings', this.state.settings);
  }

  /** Enregistre une station terminée, garde le meilleur résultat et renvoie les stations nouvellement ouvertes. */
  completeStation(id, { score = 0, stars = 1 } = {}) {
    const s = this.state.stations[id];
    if (!s) return null;
    const firstTime = !s.completed;
    const before = new Set(this.state.unlocked);
    s.completed = true;
    s.bestScore = Math.max(s.bestScore, clampInt(score, 0, 100000));
    s.stars = Math.max(s.stars, clampInt(stars, 0, 3));
    this.state.unlocked = unlockedIds(this.state.stations);
    this.state.totalScore = STATION_ORDER.reduce((sum, key) => sum + this.state.stations[key].bestScore, 0);
    const unlockedNext = this.state.unlocked.filter((u) => !before.has(u));
    this._persist();
    this.emit('change', { type: 'complete', id, firstTime, unlockedNext });
    return { firstTime, unlockedNext };
  }

  /** Efface la progression mais garde les réglages de son. */
  resetProgress() {
    const keep = this.state.settings;
    this.state = defaultState();
    this.state.settings = keep;
    this._persist();
    this.emit('change', { type: 'reset' });
  }
}
