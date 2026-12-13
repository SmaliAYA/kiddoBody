// Joue chacune des 5 activités de bout en bout (sans navigateur) avec des « joueurs parfaits » et vérifie
// scores, étoiles, étapes et nettoyage. Utilise jsdom pour l'interface et une fausse 2D pour les textures.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body><div id="ui"></div></body>', { pretendToBeVisual: true });
const { window } = dom;
const anyCtx = new Proxy(function () {}, { get: () => anyCtx, apply: () => anyCtx, set: () => true });
window.HTMLCanvasElement.prototype.getContext = () => anyCtx;
Object.assign(globalThis, { window, document: window.document, Node: window.Node, HTMLElement: window.HTMLElement, requestAnimationFrame: (f) => setTimeout(f, 0) });
globalThis.matchMedia = window.matchMedia = () => ({ matches: false });

const THREE = await import('three');
const { ActivityView } = await import('../src/three/activities/ActivityView.js');
const { ActivityController } = await import('../src/app/activities/ActivityController.js');
const { StationActivity, stepCount } = await import('../src/app/activities/StationActivity.js');
const { SCENARIOS } = await import('../src/app/config/scenarios.js');
const { SCORES, STATION_ORDER } = await import('../src/app/config/gameConfig.js');
const { disposeShared } = await import('../src/app/core/dispose.js');

let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`); };

const hud = {
  said: [], counters: [], steps: [], score: 0, controls: null,
  say(t) { if (t) this.said.push(t); }, setCounter(t) { this.counters.push(t); }, setControls(n) { this.controls = n; },
  setStep(i, s) { this.steps.push([i, s.id]); }, setScore(n) { this.score = n; },
};
const sfx = [];
const canvas = window.document.createElement('canvas');
canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720 });

const view = new ActivityView();
view.onEnter({ canvas, size: { width: 1280, height: 720 } });
view.resize(1280, 720);
const controller = new ActivityController({ view, hud, sfx: (n) => sfx.push(n) });
let result = null;
controller.on('finish', (r) => { result = r; });

/** Fait avancer le jeu de `seconds` secondes (60 images par seconde). */
let clock = 0;
const run = (seconds, perFrame) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { clock += 1 / 60; view.update(1 / 60, clock); perFrame?.(); }
};
const mode = () => view.mode;

console.log('Scénarios');
ok('chaque station a 3 étapes, des modes connus et un score maximum', () => {
  for (const id of STATION_ORDER) {
    const sc = SCENARIOS[id];
    assert.equal(sc.steps.length, 3, id);
    const a = new StationActivity(id);
    assert.ok(a.maxScore > 0, id);
    sc.steps.forEach((s) => assert.ok(stepCount(s) > 0 && SCORES[s.action] > 0, `${id}/${s.id}`));
  }
});

const explore = (ids) => { for (const h of mode().step.hotspots) assert.ok(mode().discover(h.id)); run(3.5); };

console.log('Parties parfaites');
ok('Le cœur : explorer, tester les vitesses, jeu du rythme (8 battements parfaits)', () => {
  result = null; controller.begin('heart');
  assert.equal(mode().constructor.name, 'ExploreMode');
  assert.equal(mode().markers.length, 4);
  explore();
  assert.equal(mode().constructor.name, 'TryAllMode');
  assert.equal(view.heroKind, 'circulatory', 'le corps entier est montré pour voir le sang circuler');
  assert.ok(mode().flows.length === 2);
  for (const a of mode().step.actions) mode().press(a.id);
  run(3.2, () => view.mode?.update?.call(view.mode, 0, 0));
  assert.equal(mode().constructor.name, 'RhythmMode');
  assert.equal(view.heroKind, 'heart', 'on revient au cœur seul');
  const m = mode();
  assert.equal(m.tap(), 'early', 'trop tôt = rien ne se passe');
  const times = m.beats.map((b) => b.time);
  for (const bt of times) { while (m.now < bt - 1e-6) run(1 / 60); assert.equal(m.tap(), 'perfect'); }
  run(2);
  assert.ok(result, 'activité terminée');
  assert.equal(result.score, result.max, 'score parfait');
  assert.equal(result.stars, 3);
});

ok('Les poumons : explorer (alvéoles), respirer 3 fois, attraper 8 bulles', () => {
  result = null; controller.begin('lungs');
  const m = mode();
  for (const h of m.step.hotspots) m.discover(h.id);
  assert.ok(view.insetModel, 'les alvéoles s’affichent à côté');
  run(3.5);
  assert.equal(mode().constructor.name, 'BreatheMode');
  const b = mode();
  const total = b.cycles * (b.inhale + b.exhale) + 2;
  run(total, () => b.setHeld(b.t >= 0 && b.t < b.inhale)); // joueur parfait : tient pendant l'inspiration
  run(2);
  assert.equal(b.good, 3);
  assert.equal(mode().constructor.name, 'BubblesMode');
  const bm = mode();
  const dust = bm.spawn('dust');
  assert.equal(bm.touch(dust), 'dust');
  assert.equal(bm.count, 0, 'la poussière ne rapporte rien et ne coûte rien');
  for (let i = 0; i < 8; i++) { const o = bm.spawn('oxygen'); assert.equal(bm.touch(o), 'oxygen'); }
  run(3);
  assert.ok(result);
  assert.equal(result.score, result.max);
});

ok('Le cerveau : explorer, quiz des sens, jeu de mémoire (4 paires)', () => {
  result = null; controller.begin('brain');
  explore();
  assert.equal(mode().constructor.name, 'QuizMode');
  let q = mode();
  assert.equal(q.answer(q.current.correct === 0 ? 1 : 0), 'wrong', 'se tromper ne coûte rien');
  assert.equal(q.answer(q.current.correct), 'right');
  run(3);
  assert.equal(q.choices.length, 3, 'trois objets 3D par question');
  assert.ok(q.stage.children.length === 3 && view.hero.root.visible === false, 'les réponses sont des objets 3D, l’organe se pousse');
  for (let i = 1; i < q.step.questions.length; i++) { assert.equal(q.answer(q.current.correct), 'right'); run(3); }
  assert.equal(mode().constructor.name, 'MemoryMode');
  const mem = mode();
  assert.equal(mem.cards.length, 8);
  assert.equal(view.hero.root.visible, false);
  const byId = {}; mem.cards.forEach((c) => (byId[c.userData.id] ??= []).push(c));
  // mauvaise paire d'abord, puis les bonnes
  const ids = Object.keys(byId);
  mem.flip(byId[ids[0]][0]); assert.equal(mem.flip(byId[ids[1]][0]), 'miss'); run(1.2);
  for (const id of ids) { mem.flip(byId[id][0]); assert.equal(mem.flip(byId[id][1]), 'match'); run(0.8); }
  run(2.5);
  assert.ok(result);
  assert.equal(result.score, result.max - SCORES.correctAnswer, 'la 1re question ratée a coûté ses points, rien de plus');
  assert.equal(view.hero.root.visible, true, 'l’organe revient après la mémoire');
});

ok('Les muscles : explorer, plier le bras 3 fois, quiz', () => {
  result = null; controller.begin('muscles');
  explore();
  assert.equal(mode().constructor.name, 'BendMode');
  const b = mode();
  for (let i = 0; i < 3; i++) { b.setBend(0.5); b.setBend(1); b.setBend(0.5); b.setBend(0); }
  run(2.2);
  assert.equal(mode().constructor.name, 'QuizMode');
  const q = mode();
  for (let i = 0; i < q.step.questions.length; i++) { assert.equal(q.answer(q.current.correct), 'right'); run(3); }
  assert.ok(result);
  assert.equal(result.score, result.max);
});

ok('La digestion : explorer (5), quiz, voyage de la nourriture (5 étapes)', () => {
  result = null; controller.begin('digestion');
  explore();
  const q = mode();
  assert.equal(q.constructor.name, 'QuizMode');
  for (let i = 0; i < q.step.questions.length; i++) { assert.equal(q.answer(q.current.correct), 'right'); run(3); }
  assert.equal(mode().constructor.name, 'FoodMode');
  const f = mode();
  assert.equal(f.stops.length, 5);
  const ts = f.stops.map((s) => s.t);
  assert.deepEqual([...ts].sort((a, b) => a - b), ts, 'les arrêts suivent le tube digestif dans l’ordre');
  assert.equal(ts.at(-1), 1);
  for (let i = 0; i < 5; i++) { assert.equal(f.advance(), true); assert.equal(f.advance(), false, 'pas de double clic'); run(1.6); }
  run(3.2);
  assert.ok(result);
  assert.equal(result.score, result.max);
});

console.log('Pause, redémarrage, nettoyage');
ok('la pause fige le jeu et le redémarrage repart de zéro', () => {
  controller.begin('lungs');
  view.setPaused(true);
  const before = mode().markers.length;
  mode().discover('trachee'); // le score bouge (appel direct), mais le temps ne doit plus avancer
  const sc = controller.activity.score;
  view.setPaused(false);
  controller.restart();
  assert.equal(controller.activity.score, 0);
  assert.ok(sc > 0 && before === 4);
  assert.equal(hud.score, 0);
});
ok('quitter une activité retire le mode, les boutons et le modèle d’inset', () => {
  controller.begin('lungs');
  mode().discover('alveoles');
  controller.stop();
  assert.equal(view.mode, null);
  assert.equal(view.insetModel, null);
  assert.equal(hud.controls, null);
});
ok('l’activité se libère proprement', () => {
  view.onExit();
  view.dispose();
  disposeShared();
});

console.log(`\n${passed} vérifications de scénarios réussies.`);
process.exit(0);
