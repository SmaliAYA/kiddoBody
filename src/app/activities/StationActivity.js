import { EventBus } from '../core/EventBus.js';
import { ScoreManager } from '../systems/ScoreManager.js';
import { SCENARIOS } from '../config/scenarios.js';
import { SCORES, STAR_THRESHOLDS } from '../config/gameConfig.js';

/** Nombre d'actions récompensées d'une étape (sert à calculer le score maximum). */
export function stepCount(step) {
  return step.count ?? step.hotspots?.length ?? step.actions?.length ?? step.questions?.length ?? step.pairs?.length ?? step.stops?.length ?? 0;
}

/**
 * Logique pure d'une activité (aucun rendu) : étapes, score, étoiles.
 * Les « modes » (explorer, quiz, rythme…) appellent award() et completeStep() ; l'interface écoute les événements.
 *   events : 'step' {index, step}  ·  'score' {score, delta, action}  ·  'finish' {score, max, stars}
 */
export class StationActivity extends EventBus {
  constructor(stationId, scenario = SCENARIOS[stationId], scoring = new ScoreManager()) {
    super();
    if (!scenario) throw new Error(`Pas de scénario pour « ${stationId} »`);
    this.stationId = stationId;
    this.scenario = scenario;
    this.scoring = scoring;
    this.index = 0;
    this.finished = false;
  }

  get steps() { return this.scenario.steps; }
  get step() { return this.steps[this.index]; }
  get score() { return this.scoring.score; }

  get maxScore() {
    return this.steps.reduce((sum, s) => sum + stepCount(s) * SCORES[s.action], 0);
  }

  /** 1 étoile dès que tout est terminé, 2 et 3 selon la part du score maximum. */
  get stars() {
    if (!this.finished) return 0;
    const ratio = this.maxScore ? this.score / this.maxScore : 1;
    return ratio >= STAR_THRESHOLDS[2] ? 3 : ratio >= STAR_THRESHOLDS[1] ? 2 : 1;
  }

  start() {
    this.scoring.reset();
    this.index = 0;
    this.finished = false;
    this.emit('score', { score: 0, delta: 0, action: null });
    this.emit('step', { index: 0, step: this.step });
  }

  /** Ajoute les points d'une action (par défaut celle de l'étape en cours). Renvoie le gain. */
  award(action = this.step.action) {
    if (this.finished) return 0;
    const delta = this.scoring.add(action);
    this.emit('score', { score: this.score, delta, action });
    return delta;
  }

  completeStep() {
    if (this.finished) return;
    if (this.index < this.steps.length - 1) {
      this.index += 1;
      this.emit('step', { index: this.index, step: this.step });
    } else {
      this.finished = true;
      this.emit('finish', { score: this.score, max: this.maxScore, stars: this.stars });
    }
  }
}
