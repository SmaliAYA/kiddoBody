import { EventBus } from '../core/EventBus.js';
import { StationActivity } from './StationActivity.js';
import { SCENARIOS } from '../config/scenarios.js';
import { MODES } from './modes/index.js';

/**
 * Chef d'orchestre d'une partie : crée l'activité (score / étapes), prépare l'organe vedette,
 * et à chaque étape installe le bon mode de jeu dans la vue 3D.
 * `hud` doit offrir : setStep, setScore, say, setCounter, setControls.   Événement émis : 'finish'.
 */
export class ActivityController extends EventBus {
  constructor({ view, hud, sfx = () => {}, speak = () => {} }) {
    super();
    this.view = view;
    this.hud = hud;
    this.sfx = sfx;
    this.speak = speak;
    this.activity = null;
    this.stationId = null;
  }

  begin(stationId) {
    this.stationId = stationId;
    this._detach?.();
    this.view.clearMode();
    this.view.setPaused(false);
    const scenario = SCENARIOS[stationId];
    this.view.setHero(scenario.kind);

    const activity = new StationActivity(stationId);
    this.activity = activity;
    const offs = [
      activity.on('step', ({ index, step }) => this._enter(index, step)),
      activity.on('score', ({ score }) => this.hud.setScore(score)),
      activity.on('finish', (result) => { this.view.clearMode(); this.emit('finish', { stationId, ...result }); }),
    ];
    this._detach = () => offs.forEach((off) => off());
    activity.start();
    return activity;
  }

  _enter(index, step) {
    this.view.clearMode();
    this.hud.say('');
    this.hud.setStep(index, step, this.activity.steps);
    const Mode = MODES[step.mode];
    if (!Mode) throw new Error(`Mode de jeu inconnu : ${step.mode}`);
    this.view.setMode(new Mode({ view: this.view, activity: this.activity, hud: this.hud, sfx: this.sfx, speak: this.speak, step }));
  }

  restart() { return this.begin(this.stationId); }

  stop() {
    this._detach?.();
    this._detach = null;
    this.view.clearMode();
    this.view.setPaused(false);
  }
}
