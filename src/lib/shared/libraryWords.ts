import { CARD_LIBRARY } from '../lessons/lessons'
import { ZOO_ANIMAL_WORDS } from '../lessons/zooAnimals'
import { NUMBER_WORDS } from '../lessons/numbers'
import { ABC_PAIRS } from '../lessons/abc'
import { LEGACY_SEED_PHRASES, SEED_PHRASES } from '../phrases/phrases'

/**
 * Words of the built-in card library that are NOT Food cards: animals, places, numbers, ABC pairs, the Talk board's starter phrases and a few everyday words.
 * Saving a photo/clip for one of these in /shared-cards creates a shared_cards row so the media shows on the card where it already lives
 * (Talk board phrase card, Words/Numbers/ABC lessons). The row must NOT also add a second, extra card to the Talk board or the daily words pool, so those two places skip these words.
 * (Food cards are different: a shared Food card replaces the starter card in its Food group, the same as the produce cards.)
 * This file has no import of the daily lessons or the food groups on purpose, so the daily pool can use it without an import loop.
 */
export const EVERYDAY_WORDS = ['MOM', 'DAD', 'HELP', 'YES', 'NO', 'PLAY'] as const

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')
let cache: Set<string> | null = null
const set = () => (cache ??= new Set<string>([
  ...CARD_LIBRARY.animals.map((c) => c.word), ...ZOO_ANIMAL_WORDS, ...CARD_LIBRARY.places.map((c) => c.word),
  ...NUMBER_WORDS, ...ABC_PAIRS, ...SEED_PHRASES, ...LEGACY_SEED_PHRASES, ...EVERYDAY_WORDS,
].map(norm)))

/** True for a built-in, non-Food library word ("DOG", "ONE", "AA", "ARE YOU HUNGRY"). */
export const isLibraryOnlyWord = (word: string) => set().has(norm(word))
