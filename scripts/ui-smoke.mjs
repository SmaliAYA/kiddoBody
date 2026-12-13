// UI wiring test in jsdom: menu buttons, dialogs, settings, mission briefing. No GPU needed.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body><div id="ui"></div></body>', { pretendToBeVisual: true });
const { window } = dom;
Object.assign(globalThis, { window, document: window.document, Node: window.Node, HTMLElement: window.HTMLElement, requestAnimationFrame: (f) => setTimeout(f, 0) });
globalThis.matchMedia = () => ({ matches: true });
const anyCtx = new Proxy(function () {}, { get: () => anyCtx, apply: () => anyCtx, set: () => true });
window.matchMedia = globalThis.matchMedia;

const { SaveManager } = await import('../src/app/systems/SaveManager.js');
const { ProgressManager } = await import('../src/app/systems/ProgressManager.js');
const { ModalManager } = await import('../src/app/ui/Modal.js');
const { ToastManager } = await import('../src/app/ui/Toast.js');
const { Menu } = await import('../src/app/ui/Menu.js');
const { StationSelection } = await import('../src/app/ui/StationSelection.js');


const mem = new Map();
const save = new SaveManager({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
const progress = new ProgressManager(save);
const uiRoot = document.getElementById('ui');
const played = [];
const audio = { play: (n) => played.push(n), applySettings() {}, setMuted(m) { save.setSetting('muted', m); }, get muted() { return save.settings.muted; } };
const nav = [];
const started = [];
const selected = [];
const game = {
  uiRoot, save, progress, audio,
  modals: new ModalManager(uiRoot, audio), toasts: new ToastManager(uiRoot),
  goTo: (s, o) => nav.push([s, o?.select]),
  startStation: (id) => started.push(id),
  hubView: { setSelected: (id) => selected.push(id), project: () => ({ x: 100, y: 100 }) },
};
const tick = () => new Promise((r) => setTimeout(r, 10));
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
let n = 0; const ok = (name) => { n++; console.log(`  ✓ ${name}`); };

const menu = new Menu(game);
menu.show(); await tick();
assert.equal(menu.el.hidden, false);
assert.deepEqual([...menu.el.querySelectorAll('.menu-btn')].map((b) => b.textContent.trim()), ['Jouer', 'Les organes', 'Comment jouer ?', 'Réglages']);
ok('le menu affiche Jouer / Les organes / Comment jouer ? / Réglages');

click(menu.el.querySelector('.btn-play'));
assert.deepEqual(nav.pop(), ['hub', undefined]);
ok('Jouer ouvre le labo');

click([...menu.el.querySelectorAll('.menu-btn')][2]); await tick();
assert.ok(document.querySelector('.modal kbd'));
assert.match(document.querySelector('.modal').textContent, /\+10 points/);
document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick();
assert.equal(game.modals.isOpen, false);
ok('Comment jouer : commandes + points, se ferme avec Échap');

click([...menu.el.querySelectorAll('.menu-btn')][1]); await tick();
const rows = [...document.querySelectorAll('.station-row')];
assert.equal(rows.length, 5);
assert.deepEqual(rows.map((r) => r.dataset.status), ['available', 'available', 'available', 'available', 'locked']);
click(rows[4]); await tick();
assert.deepEqual(nav.pop(), ['hub', 'digestion']);
assert.equal(game.modals.isOpen, false);
ok('La liste des organes affiche 4 lignes ; une ligne ouvre le labo sur cet organe');

click([...menu.el.querySelectorAll('.menu-btn')][3]); await tick();
const sw = document.querySelector('#set-mute');
sw.checked = true; sw.dispatchEvent(new window.Event('change'));
assert.equal(save.settings.muted, true);
const music = document.querySelector('#set-music');
music.value = '20'; music.dispatchEvent(new window.Event('input'));
assert.equal(save.settings.music, 0.2);
ok('Réglages : l’interrupteur et le volume sont enregistrés');

save.completeStation('heart', { score: 90, stars: 2 });
const resetBtn = [...document.querySelectorAll('.modal-backdrop.is-open .modal .btn')].find((b) => b.textContent.includes('Effacer la progression'));
click(resetBtn); await tick();
const openDialogs = () => [...document.querySelectorAll('.modal-backdrop.is-open .modal')];
const dialogs = openDialogs();
assert.equal(dialogs.length, 2, 'confirmation dialog must open on top of settings');
assert.equal(progress.completedCount, 1, 'nothing is erased before confirming');
click([...dialogs[1].querySelectorAll('.btn')].find((b) => b.textContent.includes('Non, je garde'))); await tick();
assert.equal(progress.completedCount, 1);
click(openDialogs()[0].querySelector('.btn-danger')); await tick();
click(openDialogs().pop().querySelector('.btn-danger')); await tick();
assert.equal(progress.completedCount, 0);
assert.equal(save.settings.muted, true, 'sound preferences survive a reset');
ok('Effacer demande confirmation : Non garde tout, Oui efface');
game.modals.closeAll(); await tick();

const sel = new StationSelection(game);
sel.show(); await tick();
const panel = sel.panel;
assert.match(panel.textContent, /Le cœur/);
assert.ok(panel.querySelector('.fact').textContent.includes('poing'));
const startBtn = panel.querySelector('.btn-play-station');
assert.equal(startBtn.disabled, false, 'le cœur est jouable');
click(startBtn);
assert.deepEqual(started.pop(), 'heart');
ok('Fiche du premier organe : activités, fait éducatif, légende');

sel.select('digestion'); await tick();
assert.match(panel.textContent, /Découvre d’abord : le cœur, les poumons, le cerveau, les muscles/);
assert.equal(sel.labels.get('digestion').dataset.status, 'locked');
assert.ok(panel.querySelector('.btn-play-station').disabled, 'verrouillé = Commencer désactivé');
assert.equal(selected.at(-1), 'digestion');
ok('L’organe verrouillé explique quoi découvrir d’abord');

save.completeStation('heart', { score: 100, stars: 3 }); sel.refresh();
assert.equal(sel.labels.get('lungs').dataset.status, 'available');
assert.equal(sel.labels.get('heart').dataset.status, 'completed');
assert.equal(sel.barFill.style.width, '20%');
assert.match(sel.scoreValue.textContent, /100/);
ok('HUD et étiquettes reflètent la découverte (score, 20 %)');

sel.deselect(); assert.equal(sel.hint.hidden, false); assert.equal(selected.at(-1), null);
click(sel.el.querySelector('.hud .btn')); assert.deepEqual(nav.pop(), ['menu', undefined]);
ok('La fiche se ferme ; Menu ramène au menu principal');

for (const id of ['lungs', 'brain', 'muscles', 'digestion']) save.completeStation(id, { score: 50, stars: 3 });
sel.refresh();
assert.equal(sel.diplomaBtn.hidden, false, 'le bouton diplôme apparaît quand tout est découvert');
ok('Le bouton « Mon diplôme » apparaît quand les 5 organes sont découverts');

const { ActivityHUD } = await import('../src/app/ui/ActivityHUD.js');
const calls = { start: [], stop: 0, pause: 0 };
game.startActivity = (id) => calls.start.push(id);
game.stopActivity = () => { calls.stop++; };
game.pauseActivity = () => { calls.pause++; };
const hud = new ActivityHUD(game);
hud.show({ station: 'lungs' }); await tick();
assert.deepEqual(calls.start, ['lungs']);
assert.equal(hud.stationName.textContent, 'Les poumons');
const steps = [{ title: 'Découvre', text: 'Touche les boutons dorés.' }, { title: 'Respire', text: 'Maintiens.' }, { title: 'Bulles', text: 'Attrape.' }];
hud.setStep(1, steps[1], steps);
assert.deepEqual([...hud.pills.children].map((li) => li.className), ['is-done', 'is-current', '']);
assert.equal(hud.title.textContent, 'Respire');
hud.setScore(45); assert.equal(hud.score.textContent, '45');
hud.say('Bravo !'); assert.ok(hud.bubble.classList.contains('is-on')); hud.say(''); assert.ok(!hud.bubble.classList.contains('is-on'));
hud.setCounter('Bulles : 3 / 8'); assert.equal(hud.counter.textContent, 'Bulles : 3 / 8');
const btn = document.createElement('button'); hud.setControls(btn); assert.equal(hud.controls.firstChild, btn); hud.setControls(null); assert.equal(hud.controls.childNodes.length, 0);
ok('HUD d’activité : étapes, score, bulle de commentaire, compteur et zone de commandes');

const key = (type, k) => window.dispatchEvent(new window.KeyboardEvent(type, { key: k, bubbles: true }));
key('keydown', 'Escape'); key('keyup', 'Escape');
assert.equal(calls.pause, 1, 'Échap ouvre la pause');
game.modals.open({ title: 'x', body: document.createElement('p') }); await tick();
key('keydown', 'Escape'); document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); key('keyup', 'Escape'); await tick();
assert.equal(calls.pause, 1, 'Échap qui ferme une fenêtre ne rouvre pas la pause');
ok('Échap : pause en jeu, mais ne rouvre pas la pause quand il ferme une fenêtre');
hud.hide(); assert.equal(calls.stop, 1);
ok('Quitter l’écran d’activité arrête la partie');
hud.dispose();

console.log(`\n${n} vérifications d’interface réussies.`);
process.exit(0);
