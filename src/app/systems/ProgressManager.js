import { STATION_ORDER, STATIONS } from '../config/gameConfig.js';

/** Read-only, UI-friendly view of the player's progress (built on top of SaveManager). */
export class ProgressManager {
  constructor(save) { this.save = save; }

  get stationIds() { return STATION_ORDER; }
  station(id) { return STATIONS[id]; }

  status(id) {
    if (this.save.isCompleted(id)) return 'completed';
    if (this.save.isUnlocked(id)) return 'available';
    return 'locked';
  }

  stars(id) { return this.save.stationData(id)?.stars ?? 0; }
  bestScore(id) { return this.save.stationData(id)?.bestScore ?? 0; }
  get totalScore() { return this.save.state.totalScore; }

  get completedCount() { return STATION_ORDER.filter((id) => this.save.isCompleted(id)).length; }
  get totalCount() { return STATION_ORDER.length; }
  get percent() { return Math.round((this.completedCount / this.totalCount) * 100); }

  get totalStars() { return STATION_ORDER.reduce((sum, id) => sum + this.stars(id), 0); }
  get maxStars() { return STATION_ORDER.length * 3; }

  /** 0 → corps endormi, 1 → tous les organes sont découverts. */
  get bodyHealth() { return this.completedCount / this.totalCount; }

  /** First station that is unlocked but not finished yet (null when everything is done). */
  get nextStationId() { return STATION_ORDER.find((id) => this.status(id) === 'available') ?? null; }

  /** The station the "Play" button should highlight. */
  get suggestedStationId() { return this.nextStationId ?? STATION_ORDER[0]; }
}
