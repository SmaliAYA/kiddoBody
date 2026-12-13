# KiddoBody 3D – Mon corps, mes découvertes !

Labo d'anatomie 3D pour enfants de 5 à 8 ans (Three.js + Vite). **Jeu complet : 5 organes, 15 étapes jouables.**

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 4 suites sans navigateur (logique, scènes 3D, interface, parcours complet)
npm run build
```

## Les organes (bibliothèque `src/three/world/organsLib.js`) dans les scénarios (`src/app/config/scenarios.js`)
| Station | Organe 3D utilisé | Étape 1 | Étape 2 | Étape 3 |
|---|---|---|---|---|
| Le cœur | `createHeart`, `createCirculatorySystem` | toucher 4 parties | vitesse du cœur + sang qui circule | jeu du rythme |
| Les poumons | `createRespiratorySystem`, `createAlveoli` | 4 parties (+ alvéoles) | respiration guidée (air animé) | bulles d'oxygène |
| Le cerveau | `createBrain` | 3 parties | quiz des sens (objets 3D) | jeu de mémoire |
| Les muscles | `createArm` / `createMuscle` | 4 parties | plier le bras (curseur) | quiz (objets 3D) |
| La digestion | `createDigestiveSystem` (bouche, estomac, foie, intestins) | 5 parties | quiz « mange malin » (objets 3D) | voyage de la nourriture (`foodPath`) |

Le corps hologramme (menu et labo) utilise `createBodyShell` + `createInternalOrgans` + deux bras : chaque organe s'allume quand sa station est découverte.

## Ajouter ou modifier un scénario
Tout est dans `scenarios.js` (textes, coordonnées des boutons dorés, questions). 9 modes de jeu réutilisables : `explore`, `tryAll`, `rhythm`, `breathe`, `bubbles`, `quiz`, `memory`, `bend`, `food` (dossier `src/activities/modes/`).

## Autres
Digestion débloquée après les 4 autres organes · aucune pénalité de points · pause (Échap) / recommencer / résultats / diplôme · sauvegarde LocalStorage · outil de test en `npm run dev` (Réglages → Simuler).

## Quiz en 3D (sans réponses écrites)
Les trois quiz (sens, muscles, « mange malin ») ont **3 questions** chacun. Les réponses ne sont plus des boutons
de texte : trois **objets 3D** flottent sur des socles colorés et l'enfant touche le bon (ou appuie sur 1, 2, 3).
La question est lue à voix haute (voix française du navigateur, bouton haut-parleur pour réécouter, muette si le son est coupé).
Objets disponibles (`src/three/world/QuizProps.js`) :
- **anatomie** (modèles de la bibliothèque KiddoBody, `organsLib.js` + `organsSenses.js`) : `eye nose ear mouth hand skeleton heart brain lungs stomach arm` — animés (pupille, mâchoire, doigts, battement, respiration) ;
- **objets du quotidien** : `balloon pillow ball tv candy banana lollipop glass soda syrup soap`.
Dans `scenarios.js` : `choices: [c('eye', 'Les yeux'), c('ear', 'Les oreilles'), …]`, la première est la bonne réponse.

## Performances GPU
- Niveau de qualité choisi au démarrage (`src/app/core/Quality.js`) : **jolis** ou **légers** (téléphone, tablette, rendu logiciel).
  Réglages → Graphismes pour forcer, ou `?quality=low` / `?quality=high` dans l'adresse.
- 60 images/s maximum (même sur écran 120/144 Hz), résolution adaptative si ça saccade, pixel ratio plafonné à 1,5.
- Ombres simples 1024 px (aucune en mode léger), recalculées une image sur deux ; les organes ne s'auto-ombrent plus.
- Matériau « physique » (clearcoat) seulement sur l'organe vedette ; partout ailleurs MeshStandardMaterial. Le « sheen » est retiré.
- Les organes ne sont plus tous forcés en transparent (corrige l'ordre de dessin et les organes qui clignotent).
- Volumes cliquables invisibles (plus dessinés), géométries partagées, détail des tubes réduit dans les petites vues,
  contexte WebGL de test libéré.

## Organes des sens (organsSenses.js + sdf.js)
Œil (entier et en coupe), nez (et sa structure), oreille (et l'oreille interne), bouche (28 dents, langue, palais), main articulée (et son squelette).
Construits par champs de distance (`sdf.js`) ; la finesse du maillage suit le niveau de détail, et les matériaux suivent la qualité graphique
(pas de « sheen », matériau physique seulement pour l'objet vedette en qualité haute).
Disponibles dans `OrganModels.FACTORIES` : `eye eyeCutaway nose noseStructure ear earAnatomy hand handSkeleton mouthAnatomy`.
Aperçu de tous les organes : `npm run dev` puis ouvrir `/preview.html`.

## Où est three.js ?
- `src/three/` : tous les fichiers qui importent three.js ; `src/app/` : aucun.
- `npm run check:three` vérifie la règle ; `npm run report:three` régénère **THREE_USAGE.md** (classes three.js utilisées, fichier par fichier).
