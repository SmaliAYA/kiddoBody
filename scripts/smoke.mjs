// Test « sans navigateur » : logique de jeu + construction et animation des scènes 3D.
import assert from 'node:assert/strict';

// ── faux DOM minimal ─────────────────────────────────────────────────────────
const listeners = new Map();
const anyCtx = new Proxy(function () {}, { get: () => anyCtx, apply: () => anyCtx, set: () => true });
const fakeCanvas = () => ({
  width: 0, height: 0, style: {}, clientWidth: 1280, clientHeight: 720,
  getContext: () => anyCtx,
  addEventListener(t, f) { (listeners.get(t) ?? listeners.set(t, new Set()).get(t)).add(f); },
  removeEventListener(t, f) { listeners.get(t)?.delete(f); },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  getRootNode() { return this; }, ownerDocument: { addEventListener() {}, removeEventListener() {} },
  setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false,
});
globalThis.document = { createElement: () => fakeCanvas() };
globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };

const memory = new Map();
const storage = { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, String(v)), removeItem: (k) => memory.delete(k) };

const { SaveManager, sanitizeState } = await import('../src/app/systems/SaveManager.js');
const { ProgressManager } = await import('../src/app/systems/ProgressManager.js');
const { ScoreManager } = await import('../src/app/systems/ScoreManager.js');
const { SCORES, STORAGE_KEY } = await import('../src/app/config/gameConfig.js');

let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`); };
const statuses = (p) => p.stationIds.map((id) => p.status(id));

console.log('Logique du jeu');
ok('nouvelle sauvegarde : 4 organes ouverts, la digestion verrouillée', () => {
  const p = new ProgressManager(new SaveManager(storage));
  assert.deepEqual(statuses(p), ['available', 'available', 'available', 'available', 'locked']);
  assert.equal(p.totalScore, 0);
});
ok('la digestion s’ouvre seulement quand les quatre autres organes sont découverts', () => {
  const save = new SaveManager(storage);
  assert.deepEqual(save.completeStation('heart', { score: 120, stars: 2 }).unlockedNext, []);
  assert.deepEqual(save.completeStation('lungs', { score: 90, stars: 3 }).unlockedNext, []);
  assert.deepEqual(save.completeStation('brain', { score: 70, stars: 1 }).unlockedNext, []);
  assert.equal(save.isUnlocked('digestion'), false);
  assert.deepEqual(save.completeStation('muscles', { score: 60, stars: 2 }).unlockedNext, ['digestion']);
  assert.equal(save.isUnlocked('digestion'), true);
});
ok('la progression est sauvegardée et rechargée', () => {
  const p = new ProgressManager(new SaveManager(storage));
  assert.deepEqual(statuses(p), ['completed', 'completed', 'completed', 'completed', 'available']);
  assert.equal(p.totalScore, 340);
  assert.equal(p.totalStars, 8);
  assert.equal(p.bodyHealth, 0.8);
});
ok('un moins bon résultat ne baisse jamais le record ni les étoiles', () => {
  const save = new SaveManager(storage);
  save.completeStation('heart', { score: 10, stars: 1 });
  assert.equal(save.stationData('heart').bestScore, 120);
  assert.equal(save.stationData('heart').stars, 2);
});
ok('les réglages de son survivent à « tout effacer »', () => {
  const save = new SaveManager(storage);
  save.setSetting('muted', true);
  save.resetProgress();
  const again = new SaveManager(storage);
  assert.equal(again.settings.muted, true);
  assert.equal(new ProgressManager(again).completedCount, 0);
});
ok('données abîmées ou trafiquées : retour à un état sûr', () => {
  storage.setItem(STORAGE_KEY, '{pas du json');
  assert.equal(new SaveManager(storage).state.unlocked.length, 4);
  const s = sanitizeState({ stations: { heart: { completed: true, stars: 99, bestScore: -5 }, digestion: { completed: true, stars: 3, bestScore: 999 } }, settings: { music: 7 } });
  assert.equal(s.stations.heart.stars, 3);
  assert.equal(s.stations.heart.bestScore, 0);
  assert.equal(s.stations.digestion.completed, false, 'pas de digestion « terminée » sans les prérequis');
  assert.equal(s.settings.music, 1);
});
ok('un stockage en panne ne fait jamais planter le jeu', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const save = new SaveManager(broken);
  save.completeStation('heart', { score: 10, stars: 1 });
  assert.ok(save.isCompleted('heart'));
});
ok('les points viennent de la config, sans jamais être négatifs', () => {
  assert.ok(Object.values(SCORES).every((v) => v > 0));
  const sm = new ScoreManager();
  assert.equal(sm.add('correctAnswer'), SCORES.correctAnswer);
  assert.equal(sm.add('perfectRhythm'), SCORES.perfectRhythm);
  assert.throws(() => sm.add('nope'));
});

console.log('Scènes 3D');
memory.clear();
const THREE = await import('three');
const { MenuView } = await import('../src/three/world/MenuView.js');
const { HubView } = await import('../src/three/world/HubView.js');
const { disposeShared } = await import('../src/app/core/dispose.js');

const stats = (scene) => { let meshes = 0, instanced = 0, tris = 0; scene.traverse((o) => {
  if (o.isMesh) { meshes++; if (o.isInstancedMesh) instanced++; const g = o.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); }
}); return { meshes, instanced, tris: Math.round(tris) }; };
const assertFinite = (scene, label) => scene.traverse((o) => {
  if (!o.isMesh || o.isInstancedMesh) return;
  const arr = o.geometry.attributes.position.array;
  for (let i = 0; i < arr.length; i += 31) assert.ok(Number.isFinite(arr[i]), `${label}: NaN dans un buffer de positions`);
});

const menu = new MenuView();
ok('le labo du menu se construit (salle, tables, ballons, enfant hologramme, confettis)', () => {
  const s = stats(menu.scene);
  console.log(`      ${s.meshes} meshes, ${s.instanced} instanciés, ~${s.tris} triangles`);
  assert.ok(s.meshes > 150);
  assertFinite(menu.scene, 'menu');
});
ok('le menu s’anime 600 images sans erreur (cœur, poumons, bras, ballons)', () => {
  menu.onEnter({ canvas: fakeCanvas(), size: {} });
  let maxPulse = 0;
  for (let i = 0; i < 600; i++) {
    menu.update(1 / 60, i / 60);
    maxPulse = Math.max(maxPulse, menu.hero.parts.heart.phase);
  }
  assert.ok(maxPulse >= 0, 'animation sans erreur');
  assert.ok(Number.isFinite(menu.camera.position.x));
  menu.onExit();
});

const save = new SaveManager(storage);
const progress = new ProgressManager(save);
const hub = new HubView(progress);
ok('le labo flottant se construit : 5 stations en pentagone, enfant hologramme, barrière instanciée', () => {
  assert.equal(hub.zones.size, 5);
  assert.equal(hub.hitMeshes.length, 5);
  assert.equal(hub.posts.count, 44);
  assert.deepEqual(Object.keys(hub.organsInBody), ['heart', 'lungs', 'brain', 'digestion', 'muscles']);
  assertFinite(hub.scene, 'hub');
  const s = stats(hub.scene);
  console.log(`      ${s.meshes} meshes, ${s.instanced} instanciés, ~${s.tris} triangles`);
});
ok('les stations reflètent verrouillé / à découvrir / découvert', () => {
  hub.onEnter({ canvas: fakeCanvas(), size: {} });
  assert.equal(hub.zones.get('heart').locked, false);
  assert.equal(hub.zones.get('digestion').locked, true);
  assert.equal(hub.zones.get('digestion').dome.visible, true);
  save.completeStation('heart', { score: 100, stars: 3 });
  hub.applyProgress(true);
  assert.equal(hub.zones.get('heart').restored, true);
  hub.update(1 / 60, 0);
  assert.equal(hub.burst.active, true, 'les étincelles partent à la découverte');
  for (let i = 0; i < 300; i++) hub.update(1 / 60, i / 60);
  assert.equal(hub.zones.get('heart').blend, 1);
  assert.equal(hub.burst.active, false);
  assert.equal(hub.organsInBody.heart.blend, 1, 'le cœur dans le corps est allumé');
  assert.equal(hub.organsInBody.lungs.blend, 0, 'les poumons restent fantômes');
  assert.ok(hub.organsInBody.lungs.mats[0].m.opacity < 0.6);
  assertFinite(hub.scene, 'hub après animation');
});
ok('une activité terminée hors du labo illumine l’organe à l’arrivée (animateOnEnter)', () => {
  hub.onExit();
  save.completeStation('lungs', { score: 50, stars: 1 });
  hub.animateOnEnter = true;
  hub.onEnter({ canvas: fakeCanvas(), size: {} });
  assert.equal(hub.zones.get('lungs').restored, true);
  assert.ok(hub.zones.get('lungs').blend < 1, 'l’illumination est animée, pas instantanée');
  assert.equal(hub.burst.active, true);
});
ok('l’illumination est réversible (effacer la progression)', () => {
  save.resetProgress();
  hub.applyProgress(false);
  assert.equal(hub.zones.get('heart').blend, 0);
  assert.equal(hub.zones.get('heart').star.visible, false);
});
ok('les étiquettes sont projetées à l’écran', () => {
  hub.setSelected('muscles');
  for (let i = 0; i < 30; i++) hub.update(1 / 60, i / 60);
  const p = hub.project('muscles', 1280, 720);
  assert.ok(p && p.x > 0 && p.x < 1280 && p.y > 0 && p.y < 720, JSON.stringify(p));
  assert.equal(hub.zones.get('muscles').ring.visible, true);
});
ok('le clic / survol désigne la bonne station', () => {
  hub.setSelected(null);
  hub.camera.position.set(0, 31, 42);
  hub.camera.lookAt(0, 2.6, 0);
  hub.camera.updateMatrixWorld();
  hub.scene.updateMatrixWorld(true);
  for (const id of ['heart', 'lungs', 'brain', 'muscles', 'digestion']) {
    const c = hub.zones.get(id).hit.getWorldPosition(new THREE.Vector3()).project(hub.camera);
    // léger décalage : viser pile l'axe du cylindre tombe sur l'arête commune de tous ses triangles
    const picked = hub._pick({ clientX: (c.x * 0.5 + 0.5) * 1280 + 9, clientY: (-c.y * 0.5 + 0.5) * 720 + 6 });
    assert.equal(picked, id, `attendu ${id}, obtenu ${picked}`);
  }
});
ok('les vues se libèrent proprement', () => {
  hub.onExit();
  menu.dispose();
  hub.dispose();
  disposeShared();
});

console.log(`\n${passed} vérifications réussies.`);
