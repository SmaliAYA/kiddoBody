// Vérifie la séparation three.js / reste du projet, et écrit THREE_USAGE.md (qui utilise quoi dans three.js).
//   src/three/ : TOUS les fichiers qui importent three (ou three/addons)
//   src/app/   : AUCUN import de three (logique du jeu, interface, sauvegarde, sons, configuration)
// Usage : node scripts/three-usage.mjs          → vérifie + écrit le rapport
//         node scripts/three-usage.mjs --check  → vérifie seulement (échoue si un fichier est au mauvais endroit)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(SRC).filter((f) => f.endsWith('.js')).map((f) => ({ abs: f, rel: relative(ROOT, f).split(sep).join('/') }));

const IMPORT_THREE = /from\s+['"](three(?:\/[^'"]*)?)['"]/g;
const errors = [];
const report = [];

for (const f of files) {
  const code = readFileSync(f.abs, 'utf8');
  const mods = [...code.matchAll(IMPORT_THREE)].map((m) => m[1]);
  const inThree = f.rel.startsWith('src/three/');
  const inApp = f.rel.startsWith('src/app/');
  if (inApp && mods.length) errors.push(`${f.rel} importe ${mods.join(', ')} → il doit aller dans src/three/`);
  if (inThree && !mods.length) errors.push(`${f.rel} n'importe pas three → il doit aller dans src/app/`);
  if (!inThree && !inApp && mods.length) errors.push(`${f.rel} importe three hors de src/three/`);
  if (!mods.length) continue;
  const api = {};
  for (const m of code.matchAll(/\bTHREE\.([A-Z]\w*)/g)) api[m[1]] = (api[m[1]] ?? 0) + 1;
  const addons = [...code.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]three\/addons\/[^'"]+['"]/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()));
  report.push({ file: f.rel, mods: [...new Set(mods)], api, addons, lines: code.split('\n').length });
}

if (errors.length) {
  console.error('✗ Séparation three.js non respectée :\n  ' + errors.join('\n  '));
  process.exit(1);
}
console.log(`✓ ${report.length} fichiers utilisent three.js (tous dans src/three/), ${files.length - report.length} fichiers sans three.js`);
if (process.argv.includes('--check')) process.exit(0);

// ── rapport ──
const total = {};
report.forEach((r) => Object.entries(r.api).forEach(([k, n]) => { total[k] = (total[k] ?? 0) + n; }));
const CATEGORY = [
  ['Rendu et scène', /^(WebGLRenderer|Scene|PerspectiveCamera|OrthographicCamera|Fog|Color|PMREMGenerator|Clock|Raycaster|Layers)$|ToneMapping$/],
  ['Chargement', /Loader$|LoadingManager/],
  ['Lumières et ombres', /Light$|Shadow/],
  ['Géométries', /Geometry$|Shape$|Path$|Curve3?$|BufferAttribute|Float32BufferAttribute/],
  ['Matériaux et textures', /Material$|Texture$|Side$|ColorSpace|Wrapping|Blending|Filter$/],
  ['Objets', /^(Mesh|Group|Object3D|Points|Line|LineSegments|InstancedMesh|Sprite)$/],
  ['Maths', /^(Vector[234]|Matrix[34]|Quaternion|Euler|Box3|Sphere|Plane|Ray|MathUtils|Spherical)$/],
];
const cat = (k) => (CATEGORY.find(([, re]) => re.test(k)) ?? ['Autres'])[0];
const byCat = {};
Object.entries(total).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => { (byCat[cat(k)] ??= []).push(`\`${k}\` (${n})`); });

const ROLE = {
  'src/three/core/SceneManager.js': 'Le seul WebGLRenderer, la boucle de rendu (60 i/s max), la résolution adaptative, les ombres.',
  'src/three/core/BaseView.js': 'Classe de base d’une vue 3D : scène, caméra, conversion souris → rayon.',
  'src/three/core/AssetManager.js': 'Chargement des textures et modèles (dossier public/).',
  'src/three/world/MenuView.js': 'Scène 3D du menu (corps hologramme).',
  'src/three/world/HubView.js': 'Le laboratoire : 5 stations, caméra orbitale, clics sur les zones.',
  'src/three/world/StationZones.js': 'Une station du labo (socle, dôme, organe fantôme ou vivant).',
  'src/three/world/organsLib.js': 'Bibliothèque d’organes procéduraux (cœur, poumons, cerveau, digestion, bras…).',
  'src/three/world/organsSenses.js': 'Organes des sens : œil, nez, oreille, bouche (dents, langue), main articulée.',
  'src/three/world/sdf.js': 'Mini-moteur de formes lisses (champs de distance → maillage), utilisé par organsSenses.',
  'src/three/world/OrganModels.js': 'Pont organes ↔ jeu : fantôme/couleur, animations, mise à l’échelle, liste des modèles.',
  'src/three/world/QuizProps.js': 'Objets 3D des réponses du quiz (organes de la bibliothèque + objets du quotidien).',
  'src/three/world/ProceduralObjects.js': 'Petits objets et matériaux low-poly partagés (cache).',
  'src/three/world/Environment.js': 'Sol, ciel, lumière du soleil et ombre.',
  'src/three/world/LabProps.js': 'Décor du laboratoire.',
  'src/three/world/Particles.js': 'Confettis et étincelles.',
  'src/three/world/FlowParticles.js': 'Particules qui suivent un trajet (sang, air, nourriture).',
  'src/three/world/CardIcons.js': 'Textures dessinées sur canvas (cartes du jeu de mémoire).',
  'src/three/activities/ActivityView.js': 'Scène 3D des activités : organe vedette, caméra, sélection à la souris.',
  'src/three/activities/modes/Mode.js': 'Classe de base des mini-jeux (groupe 3D, minuteries).',
};

let md = `# Utilisation de three.js dans KiddoBody 3D

_Rapport généré par \`node scripts/three-usage.mjs\`._

## Organisation
- **\`src/three/\`** : les ${report.length} fichiers qui importent three.js (rendu, scènes, organes 3D, mini-jeux en 3D).
- **\`src/app/\`** : les ${files.length - report.length} fichiers qui n'importent **pas** three.js (jeu, interface, sauvegarde, sons, scénarios, maths).
- \`src/main.js\` : point d'entrée.

Règle : un fichier qui importe \`three\` va dans \`src/three/\`, sinon dans \`src/app/\`.
\`npm run check:three\` vérifie cette règle (elle fait aussi partie de \`npm test\`).

À savoir : quelques fichiers de \`src/app/\` *pilotent* la 3D sans importer three. Par exemple \`Game.js\` crée les vues,
\`BreatheMode.js\` et \`TryAllMode.js\` héritent de \`Mode.js\`, \`dispose.js\` libère la mémoire GPU, \`Quality.js\` lit la carte graphique via WebGL brut.

## Classes three.js utilisées (nombre d'occurrences)
${Object.entries(byCat).map(([c, list]) => `- **${c}** : ${list.join(', ')}`).join('\n')}

## Fichier par fichier
| Fichier | Rôle | Modules importés | Classes three.js |
|---|---|---|---|
${report.sort((a, b) => a.file.localeCompare(b.file)).map((r) => `| \`${r.file.replace('src/three/', '')}\` | ${ROLE[r.file] ?? 'Mini-jeu en 3D.'} | ${r.mods.map((m) => `\`${m}\``).join('<br>')}${r.addons.length ? `<br>(${r.addons.join(', ')})` : ''} | ${Object.keys(r.api).sort().join(', ') || '—'} |`).join('\n')}
`;
writeFileSync(join(ROOT, 'THREE_USAGE.md'), md);
console.log('→ THREE_USAGE.md écrit');
