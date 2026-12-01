import type { ChildSex } from '../profile/types'

/** Original pictogram ids. Every id has a hand-drawn SVG in components/Pictogram.tsx. */
export type PictogramId =
  | 'food' | 'drink' | 'restroom-boy' | 'restroom-girl' | 'restroom-any'
  | 'sleep' | 'play' | 'outside' | 'car' | 'home' | 'school' | 'help'
  | 'yes' | 'no' | 'hurt' | 'place' | 'talk'
  | 'apple' | 'banana' | 'orange' | 'grapes' | 'carrot' | 'broccoli'
  | 'restaurant' | 'park' | 'store'
  | 'dog' | 'cat' | 'bird' | 'fish' | 'horse' | 'cow'

export type Concept = Exclude<PictogramId, 'restroom-boy' | 'restroom-girl' | 'restroom-any' | 'place' | 'talk'> | 'restroom'

/** Keyword table, in priority order. Editable; keep words lowercase. */
export const CONCEPT_KEYWORDS: [Concept, string[]][] = [
  ['restroom', ['restroom', 'bathroom', 'potty', 'toilet', 'washroom', 'pee', 'poop']],
  ['hurt', ['hurt', 'hurts', 'pain', 'ouch', 'sick', 'boo-boo', 'owie']],
  ['help', ['help']],
  ['drink', ['thirsty', 'water', 'drink', 'juice', 'milk', 'cup']],
  ['food', ['hungry', 'eat', 'food', 'snack', 'lunch', 'dinner', 'breakfast', 'pizza', 'burger', 'apple', 'banana', 'sandwich', 'fries']],
  ['sleep', ['sleep', 'sleepy', 'tired', 'nap', 'bed', 'bedtime']],
  ['play', ['play', 'toy', 'toys', 'game', 'games', 'ball']],
  ['outside', ['outside', 'park', 'walk', 'playground', 'yard']],
  ['car', ['car', 'drive', 'ride', 'bus']],
  ['home', ['home', 'house']],
  ['school', ['school', 'class', 'teacher', 'homework']],
  ['yes', ['yes']],
  ['no', ['no']],
]

function words(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9'\- ]/g, ' ').split(/\s+/).filter(Boolean)
}

/** All concepts mentioned in the text, in priority order. */
export function detectConcepts(text: string): Concept[] {
  const ws = new Set(words(text))
  return CONCEPT_KEYWORDS.filter(([, keys]) => keys.some((k) => ws.has(k))).map(([c]) => c)
}

/**
 * Restroom signage follows the logged-in child's profile so the picture matches
 * the door they will actually use: independence training, not just a lesson.
 */
export function restroomPictogram(sex: ChildSex | undefined | null): PictogramId {
  if (sex === 'boy') return 'restroom-boy'
  if (sex === 'girl') return 'restroom-girl'
  return 'restroom-any'
}

export function conceptToPictogram(concept: Concept, sex?: ChildSex | null): PictogramId {
  return concept === 'restroom' ? restroomPictogram(sex) : concept
}

/** Best single picture for a phrase or option label. Unknown nouns become a generic labeled place. */
export function pictogramFor(text: string, sex?: ChildSex | null, fallback: PictogramId = 'talk'): PictogramId {
  const [first] = detectConcepts(text)
  return first ? conceptToPictogram(first, sex) : fallback
}
