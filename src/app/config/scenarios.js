// ─────────────────────────────────────────────────────────────────────────────
// Scénarios des activités : 3 étapes par organe, tous les textes sont ici (français, 5-8 ans).
// Les coordonnées `at` sont celles de la bibliothèque d'organes (organsLib.js), converties
// automatiquement vers la scène : touche le bouton doré posé à cet endroit de l'organe.
// `count` + `action` servent à calculer le score maximum (donc les étoiles).
// Les quiz n'ont plus de réponses écrites : chaque réponse est un objet 3D à toucher (`choices`).
// ─────────────────────────────────────────────────────────────────────────────

const hot = (id, label, info, at, extra = {}) => ({ id, label, info, at, ...extra });
/** Une réponse de quiz = un objet 3D (voir src/world/QuizProps.js). La première de la liste est la bonne. */
const c = (prop, label) => ({ prop, label });

export const SCENARIOS = {
  heart: {
    kind: 'heart',
    steps: [
      {
        id: 'explore', mode: 'explore', title: 'Découvre le cœur', action: 'correctAnswer',
        text: 'Touche les boutons dorés pour découvrir les parties du cœur.',
        hotspots: [
          hot('muscle', 'Le muscle du cœur', 'Le cœur est un muscle costaud. Il se serre puis se relâche : c’est ça, le boum-boum !', [0, -0.02, 0.13]),
          hot('oreillettes', 'Les oreillettes', 'Ce sont les petites pièces du haut. Le sang y entre avant de descendre dans le cœur.', [0.115, 0.17, 0.05]),
          hot('aorte', 'L’aorte', 'C’est le gros tuyau rouge. Il envoie le sang plein d’énergie dans tout ton corps.', [0.05, 0.37, -0.06]),
          hot('veine', 'La veine cave', 'Ce gros tuyau bleu ramène le sang fatigué vers le cœur.', [-0.13, 0.3, 0.02]),
        ],
      },
      {
        id: 'tempo', mode: 'tryAll', title: 'Ton cœur change de vitesse', action: 'correctAnswer', hero: 'circulatory',
        text: 'Touche chaque bouton et regarde le sang circuler dans le corps.',
        actions: [
          { id: 'sleep', label: 'Je dors', tempo: 0.85, info: 'Quand tu dors, ton cœur ralentit : il se repose un peu.' },
          { id: 'rest', label: 'Je suis calme', tempo: 1.25, info: 'Au repos, ton cœur bat environ 90 fois par minute.' },
          { id: 'run', label: 'Je cours !', tempo: 2.2, info: 'Quand tu cours, ton cœur bat beaucoup plus vite pour donner de l’énergie à tes muscles !' },
        ],
      },
      {
        id: 'rhythm', mode: 'rhythm', title: 'Le jeu du rythme', action: 'perfectRhythm', count: 8, bpm: 70,
        text: 'Appuie sur le bouton (ou sur Espace) au moment où le cercle touche le cœur : boum !',
      },
    ],
  },

  lungs: {
    kind: 'respiratory',
    steps: [
      {
        id: 'explore', mode: 'explore', title: 'Découvre les poumons', action: 'correctAnswer',
        text: 'Touche les boutons dorés pour découvrir le chemin de l’air.',
        hotspots: [
          hot('trachee', 'La trachée', 'C’est le tuyau par où passe l’air. Elle est faite d’anneaux souples, comme un tuyau d’aspirateur.', [0, 1.35, 0.03]),
          hot('poumons', 'Les poumons', 'Tu as deux poumons. Ils se gonflent comme des ballons quand tu inspires.', [-0.3, 0.9, 0.2]),
          hot('diaphragme', 'Le diaphragme', 'Ce muscle sous les poumons descend quand tu inspires et remonte quand tu souffles.', [0, 0.43, 0.21]),
          hot('alveoles', 'Les alvéoles', 'Au bout des tuyaux, il y a des millions de minuscules sacs : les alvéoles. L’oxygène passe de l’air dans le sang !', [0.3, 0.66, 0.08], { inset: 'alveoli' }),
        ],
      },
      {
        id: 'breathe', mode: 'breathe', title: 'Respire avec tes poumons', action: 'perfectRhythm', count: 3, cycles: 3, inhale: 4, exhale: 4,
        text: 'Maintiens le bouton quand les poumons se gonflent, relâche quand ils se dégonflent.',
      },
      {
        id: 'bubbles', mode: 'bubbles', title: 'Le jeu des bulles', action: 'correctAnswer', count: 8, target: 8,
        text: 'Touche les bulles d’oxygène bleues pour les envoyer dans les poumons. Laisse passer la poussière grise !',
      },
    ],
  },

  brain: {
    kind: 'brain',
    steps: [
      {
        id: 'explore', mode: 'explore', title: 'Découvre le cerveau', action: 'correctAnswer',
        text: 'Touche les boutons dorés pour découvrir les parties du cerveau.',
        hotspots: [
          hot('cerveau', 'Le grand cerveau', 'C’est la grosse partie. Elle te sert à penser, à parler, à imaginer et à te souvenir.', [0, 0.14, 0.2]),
          hot('cervelet', 'Le cervelet', 'Le petit cerveau du fond t’aide à garder l’équilibre quand tu marches ou que tu fais du vélo.', [0, -0.14, -0.27]),
          hot('tronc', 'Le tronc cérébral', 'Il relie le cerveau au reste du corps et fait battre ton cœur et respirer, sans que tu y penses.', [0, -0.3, -0.1]),
        ],
      },
      {
        id: 'senses', mode: 'quiz', title: 'À quoi servent tes sens ?', action: 'correctAnswer',
        text: 'Écoute la question et touche le bon objet en 3D. Tu peux réessayer !',
        questions: [
          { q: 'Avec quoi est-ce que tu vois ?', why: 'Tes yeux envoient l’image à ton cerveau.',
            choices: [c('eye', 'Les yeux'), c('ear', 'Les oreilles'), c('nose', 'Le nez')] },
          { q: 'Avec quoi est-ce que tu entends ?', why: 'Tes oreilles captent les sons pour ton cerveau.',
            choices: [c('ear', 'Les oreilles'), c('hand', 'La main'), c('mouth', 'La bouche')] },
          { q: 'Qui commande tes jambes pour courir ?', why: 'Ton cerveau envoie des messages à tes muscles.',
            choices: [c('brain', 'Le cerveau'), c('lungs', 'Les poumons'), c('stomach', 'L’estomac')] },
        ],
      },
      {
        id: 'memory', mode: 'memory', title: 'Le jeu de mémoire', action: 'memoryPair', count: 4,
        text: 'Retourne deux cartes. Trouve les paires identiques pour entraîner ton cerveau !',
        pairs: ['heart', 'lungs', 'brain', 'muscle'],
      },
    ],
  },

  muscles: {
    kind: 'arm',
    steps: [
      {
        id: 'explore', mode: 'explore', title: 'Découvre le bras', action: 'correctAnswer',
        text: 'Touche les boutons dorés pour découvrir les muscles et les os.',
        hotspots: [
          hot('biceps', 'Le biceps', 'Le biceps est devant le bras. Il se raccourcit quand tu plies le bras.', [0, -0.26, 0.12]),
          hot('triceps', 'Le triceps', 'Le triceps est derrière le bras. Il travaille quand tu tends le bras.', [0, -0.26, -0.12]),
          hot('os', 'L’os du bras', 'Les muscles tirent sur tes os : c’est comme ça que tu bouges.', [0, -0.47, 0.03]),
          hot('coude', 'Le coude', 'Le coude est une articulation : c’est là que ton bras se plie.', [0, -0.56, 0.03]),
        ],
      },
      {
        id: 'bend', mode: 'bend', title: 'Plie ton bras', action: 'correctAnswer', count: 3, reps: 3,
        text: 'Glisse le curseur vers la droite pour plier le bras, puis vers la gauche pour le tendre. Fais-le 3 fois !',
      },
      {
        id: 'quiz', mode: 'quiz', title: 'Le quiz des muscles', action: 'correctAnswer',
        text: 'Écoute la question et touche le bon objet en 3D. Tu peux réessayer !',
        questions: [
          { q: 'Sur quoi tirent tes muscles pour te faire bouger ?', why: 'Les muscles tirent sur les os, comme des ficelles.',
            choices: [c('skeleton', 'Les os'), c('balloon', 'Un ballon de fête'), c('pillow', 'Un coussin')] },
          { q: 'Qu’est-ce qui rend tes muscles forts ?', why: 'Jouer et bouger rendent tes muscles costauds.',
            choices: [c('ball', 'Jouer au ballon'), c('tv', 'La télé toute la journée'), c('candy', 'Les bonbons')] },
          { q: 'Quel muscle ne s’arrête jamais ?', why: 'Le cœur est un muscle qui travaille nuit et jour.',
            choices: [c('heart', 'Le cœur'), c('arm', 'Le biceps du bras'), c('hand', 'La main')] },
        ],
      },
    ],
  },

  digestion: {
    kind: 'digestive',
    steps: [
      {
        id: 'explore', mode: 'explore', title: 'Découvre la digestion', action: 'correctAnswer',
        text: 'Touche les boutons dorés pour découvrir le tube digestif.',
        hotspots: [
          hot('bouche', 'La bouche', 'Tout commence ici ! Les dents coupent la nourriture et la salive la rend toute douce.', [0, 1.82, 0.31]),
          hot('estomac', 'L’estomac', 'L’estomac est un sac musclé. Il malaxe la nourriture comme dans une machine à laver.', [0.14, 0.44, 0.1]),
          hot('foie', 'Le foie', 'Le foie aide à utiliser ce que tu manges et à garder ton corps propre.', [-0.14, 0.58, 0.12]),
          hot('grele', 'L’intestin grêle', 'Il est très long et tout enroulé. C’est là que le corps prend ce qui est bon dans la nourriture.', [0, -0.2, 0.07]),
          hot('gros', 'Le gros intestin', 'Il récupère l’eau et fabrique ce que le corps ne garde pas.', [-0.38, 0.05, 0.05]),
        ],
      },
      {
        id: 'food', mode: 'quiz', title: 'Mange malin !', action: 'correctAnswer',
        text: 'Écoute la question et touche le bon objet en 3D. Tu peux réessayer !',
        questions: [
          { q: 'Quel aliment donne de l’énergie pour jouer ?', why: 'Les fruits donnent de l’énergie et des vitamines.',
            choices: [c('banana', 'La banane'), c('candy', 'Le bonbon'), c('lollipop', 'La sucette')] },
          { q: 'Que faut-il boire le plus souvent ?', why: 'L’eau aide tout ton corps, et ton ventre aussi !',
            choices: [c('glass', 'L’eau'), c('soda', 'Le soda'), c('syrup', 'Le sirop')] },
          { q: 'Qu’est-ce qu’on utilise avant de manger ?', why: 'Le savon éloigne les microbes de ton ventre.',
            choices: [c('soap', 'Le savon'), c('ball', 'Le ballon'), c('tv', 'La télé')] },
        ],
      },
      {
        id: 'journey', mode: 'food', title: 'Le grand voyage', action: 'foodDelivered', count: 5,
        text: 'Touche la boule de nourriture pour la faire avancer d’une étape à l’autre.',
        stops: [
          { id: 'bouche', label: 'La bouche', info: 'Miam ! Tes dents croquent la nourriture et la salive la ramollit.', anchor: [0, 1.82, 0.25] },
          { id: 'estomac', label: 'L’estomac', info: 'L’estomac malaxe la nourriture jusqu’à en faire une bouillie.', anchor: [0.12, 0.44, 0.04] },
          { id: 'grele', label: 'L’intestin grêle', info: 'Ici, le corps prend tout ce qui est bon : c’est ton énergie !', anchor: [0, -0.2, 0.04] },
          { id: 'gros', label: 'Le gros intestin', info: 'Il récupère l’eau dont ton corps a besoin.', anchor: [-0.38, 0.05, 0.03] },
          { id: 'fin', label: 'La sortie', info: 'Ce que le corps ne garde pas s’en va. Voyage terminé, bravo !', anchor: [0, -0.62, 0] },
        ],
      },
    ],
  },
};

/** Texte d'encouragement selon les étoiles. */
export const RESULT_MESSAGES = {
  1: 'Bien joué ! Tu peux rejouer pour gagner plus d’étoiles.',
  2: 'Super ! Encore un petit effort pour la troisième étoile.',
  3: 'Incroyable ! Tu es un vrai petit docteur !',
};
