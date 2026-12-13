// Parcours complet de l'application (sans carte graphique) : menu → labo → activité → résultats → labo → diplôme.
// Le vrai moteur de rendu est remplacé par un faux « SceneManager » ; tout le reste est réel.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body><canvas id="scene"></canvas><div id="ui"></div><div id="fade"></div></body>', { pretendToBeVisual: true });
const { window } = dom;
const anyCtx = new Proxy(function () {}, { get: () => anyCtx, apply: () => anyCtx, set: () => true });
window.HTMLCanvasElement.prototype.getContext = () => anyCtx;
Object.assign(globalThis, { window, document: window.document, Node: window.Node, HTMLElement: window.HTMLElement, requestAnimationFrame: (f) => setTimeout(f, 0) });
globalThis.matchMedia = window.matchMedia = () => ({ matches: true }); // pas d'attente dans les fondus
const canvas = window.document.getElementById('scene');
canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720 });

const { Game } = await import('../src/app/core/Game.js');
const { SaveManager } = await import('../src/app/systems/SaveManager.js');
const { ProgressManager } = await import('../src/app/systems/ProgressManager.js');
const { MenuView } = await import('../src/three/world/MenuView.js');
const { HubView } = await import('../src/three/world/HubView.js');
const { ActivityView } = await import('../src/three/activities/ActivityView.js');

const mem = new Map();
const game = new Game({ canvas, uiRoot: document.getElementById('ui'), fadeEl: document.getElementById('fade') });
game.save = new SaveManager({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
game.progress = new ProgressManager(game.save);
const played = [];
game.audio = { play: (n) => played.push(n), muted: false, unlock() {}, toggleMuted() {}, setMuted() {}, applySettings() {}, ctx: null };
game.hubView = new HubView(game.progress);
game.activityView = new ActivityView();
const views = { menu: new MenuView(), hub: game.hubView, activity: game.activityView };
game.scenes = {
  current: null, stop() {}, start() {},
  switchTo(name) { this.current?.onExit(); this.current = views[name]; this.current.onEnter({ canvas, size: {} }); },
};
game._buildUI();
game.screen = 'menu';
game.scenes.switchTo('menu');
game.menu.show();

let n = 0; const ok = (name) => { n++; console.log(`  ✓ ${name}`); };
const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const settled = async () => { for (let i = 0; i < 400 && game.transitioning; i++) await tick(5); await tick(5); };
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
let clock = 0;
const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) { clock += 1 / 60; game.scenes.current.update(1 / 60, clock); } };
const mode = () => game.activityView.mode;

await game.goTo('hub');
assert.equal(game.screen, 'hub'); assert.equal(game.scenes.current, game.hubView);
assert.equal(game.menu.el.hidden, true); assert.equal(game.stationSelection.el.hidden, false);
ok('Menu → labo (écrans et scènes échangés)');

// Une station verrouillée ne démarre pas
game.startStation('digestion'); await tick();
assert.equal(game.screen, 'hub');
ok('La digestion verrouillée ne peut pas être lancée');

game.startStation('heart'); await tick(); await settled();
assert.equal(game.screen, 'activity'); assert.equal(game.scenes.current, game.activityView);
assert.equal(mode().constructor.name, 'ExploreMode');
assert.match(game.activityHud.title.textContent, /Découvre le cœur/);
assert.equal(game.activityHud.pills.children.length, 3);
ok('Labo → activité du cœur : étape 1 installée dans la scène et dans l’interface');

// pause : le jeu se fige, « Reprendre » le relance
game.pauseActivity(); await tick();
assert.equal(game.activityView.paused, true);
assert.ok(document.querySelector('.modal-backdrop.is-open'));
click([...document.querySelectorAll('.modal .btn')].find((b) => b.textContent.includes('Reprendre'))); await tick(250);
assert.equal(game.activityView.paused, false);
ok('Pause puis Reprendre');

// partie parfaite du cœur
for (const hs of mode().step.hotspots) mode().discover(hs.id);
run(3.5);
for (const a of mode().step.actions) mode().press(a.id);
run(3.2);
const m = mode();
for (const b of m.beats) { while (m.now < b.time - 1e-6) run(1 / 60); m.tap(); }
run(2);
await tick(30);
assert.ok(game.save.isCompleted('heart'));
assert.equal(game.save.stationData('heart').stars, 3);
const results = document.querySelector('.modal-backdrop.is-open .results');
assert.ok(results, 'les résultats s’affichent');
assert.match(document.querySelector('.modal-backdrop.is-open').textContent, /Incroyable/);
ok('Activité terminée : sauvegarde (3 étoiles) + écran de résultats');

// Rejouer remet tout à zéro
click([...document.querySelectorAll('.modal-backdrop.is-open .btn')].find((b) => b.textContent.includes('Rejouer'))); await tick(250);
assert.equal(game.controller.activity.score, 0);
assert.equal(mode().constructor.name, 'ExploreMode');
ok('Rejouer repart de la première étape avec un score de 0');

game.pauseActivity(); await tick();
click([...document.querySelectorAll('.modal-backdrop.is-open .btn')].find((b) => b.textContent.includes('Quitter'))); await tick(); await settled();
assert.equal(game.screen, 'hub');
assert.equal(game.hubView.zones.get('heart').restored, true);
assert.ok(game.hubView.zones.get('heart').blend < 1, 'le cœur s’illumine en revenant dans le labo');
assert.equal(game.hubView.burst.active, true);
run(3);
assert.equal(game.hubView.zones.get('heart').blend, 1);
assert.equal(game.hubView.organsInBody.heart.blend, 1);
ok('Quitter ramène au labo où le cœur s’illumine (aussi dans le corps)');

// On boucle les 4 autres organes avec l'outil de développement, puis le diplôme apparaît
assert.equal(game.save.isUnlocked('digestion'), false);
for (let i = 0; i < 4; i++) game.devCompleteNext();
assert.equal(game.progress.completedCount, 5);
assert.equal(game.pendingDiploma, true);
assert.equal(game.stationSelection.diplomaBtn.hidden, false);
await game.goTo('menu'); await game.goTo('hub'); await settled(); await tick(30);
assert.match(document.querySelector('.modal-backdrop.is-open')?.textContent ?? '', /Diplôme du petit docteur/);
assert.equal(game.pendingDiploma, false);
ok('Les 5 organes découverts → diplôme du petit docteur');

game.modals.closeAll(); await tick(250);
game.save.resetProgress(); await tick();
assert.equal(game.progress.completedCount, 0);
assert.equal(game.hubView.zones.get('heart').blend, 0);
assert.equal(game.stationSelection.diplomaBtn.hidden, true);
ok('Effacer la progression remet le labo à zéro');

console.log(`\n${n} vérifications de parcours réussies.`);
process.exit(0);
