// ─────────────────────────────────────────────────────────────────────────────
// Configuration centrale : tous les réglages et tous les textes du jeu sont ici.
// Public visé : enfants de 5 à 8 ans → phrases courtes, ton joyeux, jamais de points négatifs.
// ─────────────────────────────────────────────────────────────────────────────

export const STORAGE_KEY = 'kiddobody3d.save.v1';

/** Points gagnés par action (utilisé par ScoreManager dès l'étape 2). Aucune pénalité pour les petits. */
export const SCORES = {
  correctAnswer: 10,
  perfectRhythm: 15,
  memoryPair: 10,
  foodDelivered: 10,
};

/** Part du score maximum nécessaire pour gagner 1, 2 ou 3 étoiles (la première est offerte dès que l'activité est terminée). */
export const STAR_THRESHOLDS = [0, 0.55, 0.85];

export const PALETTE = {
  skyTop: 0x8ed8ff,
  skyHorizon: 0xfdf3ff,
  heart: 0xff6f91,
  lungs: 0x4ab3e8,
  brain: 0x8f7cf0,
  stomach: 0xffa94d,
  sun: 0xffc94a,
  mint: 0xbdeee0,
  skin: 0xffd2b0,
};

export const STATION_ORDER = ['heart', 'lungs', 'brain', 'muscles', 'digestion'];

/** Les cinq stations du labo. `requires` = organes à découvrir avant de pouvoir ouvrir celle-ci. */
export const STATIONS = {
  heart: {
    id: 'heart',
    order: 1,
    name: 'Le cœur',
    tagline: 'Il fait boum-boum !',
    description:
      'Le cœur est un muscle qui pousse le sang dans tout ton corps, comme une petite pompe. Viens l’écouter battre !',
    objectives: [
      'Touche les parties du cœur pour les découvrir',
      'Vois comment ton cœur bat plus vite quand tu cours',
      'Joue au jeu du rythme : boum-boum !',
    ],
    fact: 'Ton cœur est à peu près gros comme ton poing, et il ne se repose jamais, même quand tu dors.',
    accent: '#ff6f91',
    requires: [],
  },
  lungs: {
    id: 'lungs',
    order: 2,
    name: 'Les poumons',
    tagline: 'Ils respirent pour toi !',
    description:
      'Tes poumons se gonflent quand tu inspires et se dégonflent quand tu souffles. Ils apportent à ton corps l’air dont il a besoin.',
    objectives: [
      'Touche le tuyau d’air, les poumons et les alvéoles',
      'Respire doucement avec les poumons',
      'Attrape les bulles d’oxygène',
    ],
    fact: 'Tu respires environ 20 à 25 fois par minute, sans même y penser !',
    accent: '#4ab3e8',
    requires: [],
  },
  brain: {
    id: 'brain',
    order: 3,
    name: 'Le cerveau',
    tagline: 'Le chef d’orchestre !',
    description:
      'Ton cerveau commande tout : bouger, penser, rêver, se souvenir. Il est bien protégé par ton crâne.',
    objectives: [
      'Découvre les parties du cerveau',
      'Associe chaque sens à son rôle',
      'Joue au jeu de mémoire',
    ],
    fact: 'Ton cerveau travaille même quand tu dors : c’est lui qui fabrique tes rêves.',
    accent: '#8f7cf0',
    requires: [],
  },
  muscles: {
    id: 'muscles',
    order: 4,
    name: 'Les muscles',
    tagline: 'Ils te font bouger !',
    description:
      'Tes muscles tirent sur tes os pour te faire courir, sauter et sourire. Quand ils travaillent, ils se raccourcissent et deviennent plus gros.',
    objectives: [
      'Touche les muscles et les os du bras',
      'Plie ton bras et regarde le biceps travailler',
      'Réponds au quiz des muscles',
    ],
    fact: 'Tu as plus de 600 muscles dans ton corps. Même sourire en fait travailler plusieurs !',
    accent: '#2fbf8f',
    requires: [],
  },
  digestion: {
    id: 'digestion',
    order: 5,
    name: 'La digestion',
    tagline: 'Le grand voyage de la nourriture',
    description:
      'Quand tu manges, la nourriture voyage de la bouche jusqu’à l’intestin. Ton corps garde ce qui lui fait du bien.',
    objectives: [
      'Touche la bouche, l’estomac, le foie et les intestins',
      'Choisis les aliments qui donnent de l’énergie',
      'Accompagne la nourriture dans son voyage',
    ],
    fact: 'L’intestin d’un enfant mesure plusieurs mètres de long, tout enroulé dans le ventre !',
    accent: '#ffa94d',
    requires: ['heart', 'lungs', 'brain', 'muscles'],
  },
};

export const DEFAULT_SETTINGS = {
  muted: false,
  music: 0.55,
  sfx: 0.8,
  graphics: 'auto', // 'auto' | 'low' | 'high' (pris en compte au prochain chargement de la page)
};

export const HOW_TO_PLAY = {
  controls: [
    { keys: ['Clic', 'Touche'], label: 'Choisir un organe, toucher les boutons dorés' },
    { keys: ['Espace'], label: 'Aider pour respirer et battre le rythme' },
    { keys: ['Glisser'], label: 'Tourner autour du labo' },
    { keys: ['Molette', 'Pince'], label: 'Zoomer et dézoomer' },
    { keys: ['Échap'], label: 'Fermer une fenêtre' },
  ],
  goals: [
    'Choisis un organe dans le labo.',
    'Fais les trois étapes : touche, joue, réponds.',
    'Gagne jusqu’à 3 étoiles pour chaque organe.',
    'Découvre les cinq organes pour réveiller tout le corps !',
  ],
};

/** Les stations dont l'activité est jouable (étape 3 : toutes). */
export const PLAYABLE_STATIONS = ['heart', 'lungs', 'brain', 'muscles', 'digestion'];
