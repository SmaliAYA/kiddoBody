# Utilisation de three.js dans KiddoBody 3D

_Rapport généré par `node scripts/three-usage.mjs`._

## Organisation
- **`src/three/`** : les 26 fichiers qui importent three.js (rendu, scènes, organes 3D, mini-jeux en 3D).
- **`src/app/`** : les 26 fichiers qui n'importent **pas** three.js (jeu, interface, sauvegarde, sons, scénarios, maths).
- `src/main.js` : point d'entrée.

Règle : un fichier qui importe `three` va dans `src/three/`, sinon dans `src/app/`.
`npm run check:three` vérifie cette règle (elle fait aussi partie de `npm test`).

À savoir : quelques fichiers de `src/app/` *pilotent* la 3D sans importer three. Par exemple `Game.js` crée les vues,
`BreatheMode.js` et `TryAllMode.js` héritent de `Mode.js`, `dispose.js` libère la mémoire GPU, `Quality.js` lit la carte graphique via WebGL brut.

## Classes three.js utilisées (nombre d'occurrences)
- **Maths** : `Vector3` (69), `MathUtils` (6), `Vector2` (4), `Matrix4` (3), `Box3` (2), `Euler` (1)
- **Objets** : `Group` (55), `Mesh` (39), `Points` (3), `InstancedMesh` (2), `LineSegments` (1)
- **Géométries** : `SphereGeometry` (25), `TorusGeometry` (14), `CylinderGeometry` (12), `BufferAttribute` (11), `CatmullRomCurve3` (8), `BufferGeometry` (7), `CapsuleGeometry` (7), `LineCurve3` (7), `CircleGeometry` (6), `BoxGeometry` (5), `PlaneGeometry` (5), `IcosahedronGeometry` (4), `ConeGeometry` (4), `Float32BufferAttribute` (3), `Shape` (1), `ExtrudeGeometry` (1), `TubeGeometry` (1), `RingGeometry` (1)
- **Matériaux et textures** : `MeshStandardMaterial` (24), `MeshBasicMaterial` (19), `DoubleSide` (10), `SRGBColorSpace` (9), `CanvasTexture` (8), `RepeatWrapping` (3), `PointsMaterial` (3), `FrontSide` (3), `MeshPhysicalMaterial` (2), `AdditiveBlending` (1), `LineBasicMaterial` (1)
- **Rendu et scène** : `Color` (19), `Raycaster` (2), `Fog` (2), `Scene` (1), `PerspectiveCamera` (1), `WebGLRenderer` (1), `ACESFilmicToneMapping` (1), `PMREMGenerator` (1)
- **Chargement** : `LoadingManager` (1), `TextureLoader` (1)
- **Lumières et ombres** : `PCFShadowMap` (1), `HemisphereLight` (1), `DirectionalLight` (1)

## Fichier par fichier
| Fichier | Rôle | Modules importés | Classes three.js |
|---|---|---|---|
| `activities/ActivityView.js` | Scène 3D des activités : organe vedette, caméra, sélection à la souris. | `three` | CircleGeometry, CylinderGeometry, Fog, Group, MathUtils, Mesh, MeshBasicMaterial, Raycaster, TorusGeometry, Vector2, Vector3 |
| `activities/modes/BendMode.js` | Mini-jeu en 3D. | `three` | MathUtils, Vector3 |
| `activities/modes/BubblesMode.js` | Mini-jeu en 3D. | `three` | Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3 |
| `activities/modes/ExploreMode.js` | Mini-jeu en 3D. | `three` | Group, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry |
| `activities/modes/FoodMode.js` | Mini-jeu en 3D. | `three` | Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3 |
| `activities/modes/MemoryMode.js` | Mini-jeu en 3D. | `three` | BoxGeometry, Group, Mesh, MeshStandardMaterial |
| `activities/modes/Mode.js` | Classe de base des mini-jeux (groupe 3D, minuteries). | `three` | Group |
| `activities/modes/QuizMode.js` | Mini-jeu en 3D. | `three` | Color, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 |
| `activities/modes/RhythmMode.js` | Mini-jeu en 3D. | `three` | MathUtils, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 |
| `core/AssetManager.js` | Chargement des textures et modèles (dossier public/). | `three`<br>`three/addons/loaders/GLTFLoader.js`<br>(GLTFLoader) | LoadingManager, RepeatWrapping, SRGBColorSpace, TextureLoader |
| `core/BaseView.js` | Classe de base d’une vue 3D : scène, caméra, conversion souris → rayon. | `three` | PerspectiveCamera, Scene |
| `core/SceneManager.js` | Le seul WebGLRenderer, la boucle de rendu (60 i/s max), la résolution adaptative, les ombres. | `three`<br>`three/addons/environments/RoomEnvironment.js`<br>(RoomEnvironment) | ACESFilmicToneMapping, PCFShadowMap, PMREMGenerator, SRGBColorSpace, WebGLRenderer |
| `world/CardIcons.js` | Textures dessinées sur canvas (cartes du jeu de mémoire). | `three` | CanvasTexture, SRGBColorSpace |
| `world/Environment.js` | Sol, ciel, lumière du soleil et ombre. | `three` | BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace |
| `world/FlowParticles.js` | Particules qui suivent un trajet (sang, air, nourriture). | `three` | BufferAttribute, BufferGeometry, Points, PointsMaterial, Vector3 |
| `world/HubView.js` | Le laboratoire : 5 stations, caméra orbitale, clics sur les zones. | `three`<br>`three/addons/controls/OrbitControls.js`<br>(OrbitControls) | CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Fog, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, TorusGeometry, Vector2, Vector3 |
| `world/LabProps.js` | Décor du laboratoire. | `three` | CanvasTexture, Group, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace |
| `world/MenuView.js` | Scène 3D du menu (corps hologramme). | `three` | CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector2, Vector3 |
| `world/OrganModels.js` | Pont organes ↔ jeu : fantôme/couleur, animations, mise à l’échelle, liste des modèles. | `three` | Box3, Color, Group, Vector3 |
| `world/organsLib.js` | Bibliothèque d’organes procéduraux (cœur, poumons, cerveau, digestion, bras…). | `three`<br>`three/addons/utils/BufferGeometryUtils.js`<br>(mergeVertices, mergeGeometries) | BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, DoubleSide, Float32BufferAttribute, FrontSide, Group, IcosahedronGeometry, LineCurve3, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 |
| `world/organsSenses.js` | Organes des sens : œil, nez, oreille, bouche (dents, langue), main articulée. | `three` | BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, FrontSide, Group, LineBasicMaterial, LineCurve3, LineSegments, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RingGeometry, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector3 |
| `world/Particles.js` | Confettis et étincelles. | `three` | AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Points, PointsMaterial, SRGBColorSpace, Vector3 |
| `world/ProceduralObjects.js` | Petits objets et matériaux low-poly partagés (cache). | `three` | BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, TorusGeometry |
| `world/QuizProps.js` | Objets 3D des réponses du quiz (organes de la bibliothèque + objets du quotidien). | `three` | BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, SphereGeometry, TorusGeometry |
| `world/sdf.js` | Mini-moteur de formes lisses (champs de distance → maillage), utilisé par organsSenses. | `three` | BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, Float32BufferAttribute, LineCurve3, Matrix4, Vector3 |
| `world/StationZones.js` | Une station du labo (socle, dôme, organe fantôme ou vivant). | `three` | BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3 |
