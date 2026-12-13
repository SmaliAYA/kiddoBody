import { SCORES } from '../config/gameConfig.js';

/** Score of the station currently being played. All point values come from gameConfig.SCORES. */
export class ScoreManager {
  constructor(table = SCORES) {
    this.table = table;
    this.score = 0;
    this.history = [];
  }

  reset() { this.score = 0; this.history.length = 0; }

  /** Apply the value of a named action and return the signed delta. The score never goes below zero. */
  add(action) {
    const value = this.table[action];
    if (typeof value !== 'number') throw new Error(`Unknown scoring action "${action}"`);
    const before = this.score;
    this.score = Math.max(0, this.score + value);
    const delta = this.score - before;
    this.history.push({ action, delta });
    return delta;
  }
}
