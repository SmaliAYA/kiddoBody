/**
 * Niveau de qualité graphique, décidé UNE fois au démarrage (avant de construire les scènes).
 *   - 'high' : ordinateur avec une vraie carte graphique
 *   - 'low'  : téléphone, tablette, petit portable, rendu logiciel (SwiftShader, llvmpipe…)
 * L'utilisateur peut forcer le choix dans Réglages (« Graphismes »), ou avec ?quality=low|high dans l'adresse.
 * Sans navigateur (tests Node), on reste sur 'high' pour que les scènes soient construites comme d'habitude.
 */
const PRESETS = {
  high: {
    tier: 'high',
    maxPixelRatio: 1.5,      // au-delà, le coût GPU explose pour un gain invisible
    minPixelRatio: 0.75,     // plancher de la résolution adaptative
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    physicalMaterials: true, // clearcoat sur l'organe vedette uniquement
    bumpMaps: true,
  },
  low: {
    tier: 'low',
    maxPixelRatio: 1,
    minPixelRatio: 0.6,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    physicalMaterials: false,
    bumpMaps: false,
  },
};

export const QUALITY = { ...PRESETS.high };

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i;
const WEAK_GPU = /mali-[0-9]|adreno \(tm\) [1-5]\d\d|powervr|intel\(r\) (hd|uhd) graphics [2-5]\d\d\b/i;

/** Lit le nom de la carte graphique (quand le navigateur le permet). */
export function gpuName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch {
    return '';
  }
}

/** Devine le bon niveau à partir du contexte WebGL de test et de l'appareil. */
export function guessTier(gl) {
  const name = gpuName(gl);
  if (SOFTWARE_GPU.test(name)) return 'low';
  const nav = globalThis.navigator ?? {};
  const touch = (nav.maxTouchPoints ?? 0) > 1 && globalThis.matchMedia?.('(pointer: coarse)').matches;
  const weakCpu = (nav.hardwareConcurrency ?? 8) <= 4;
  const lowMemory = (nav.deviceMemory ?? 8) <= 4;
  if (touch || WEAK_GPU.test(name)) return 'low';
  if (weakCpu && lowMemory) return 'low';
  return 'high';
}

/** `preference` = 'auto' | 'low' | 'high'. Renvoie le niveau choisi. */
export function applyQuality(preference = 'auto', gl = null) {
  const fromUrl = globalThis.location?.search ? new URLSearchParams(globalThis.location.search).get('quality') : null;
  let tier = fromUrl === 'low' || fromUrl === 'high' ? fromUrl : preference;
  if (tier !== 'low' && tier !== 'high') tier = gl ? guessTier(gl) : 'high';
  Object.assign(QUALITY, PRESETS[tier]);
  return tier;
}
