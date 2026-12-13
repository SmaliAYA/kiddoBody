import { ExploreMode } from '../../../three/activities/modes/ExploreMode.js';
import { TryAllMode } from './TryAllMode.js';
import { RhythmMode } from '../../../three/activities/modes/RhythmMode.js';
import { BreatheMode } from './BreatheMode.js';
import { BubblesMode } from '../../../three/activities/modes/BubblesMode.js';
import { QuizMode } from '../../../three/activities/modes/QuizMode.js';
import { MemoryMode } from '../../../three/activities/modes/MemoryMode.js';
import { BendMode } from '../../../three/activities/modes/BendMode.js';
import { FoodMode } from '../../../three/activities/modes/FoodMode.js';

/** Les 9 façons de jouer une étape (le champ `mode` des scénarios). */
export const MODES = {
  explore: ExploreMode, tryAll: TryAllMode, rhythm: RhythmMode, breathe: BreatheMode, bubbles: BubblesMode,
  quiz: QuizMode, memory: MemoryMode, bend: BendMode, food: FoodMode,
};
