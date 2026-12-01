import type { ChildSex } from '../profile/types'
import { restroomPictogram, type PictogramId } from './concepts'

export interface SubjectHit {
  /** Matched keyword as written in the list (lowercase). */
  word: string
  /** Kid-facing label. */
  label: string
  pictogram: PictogramId
}

/**
 * Noun-like vocabulary for the communicator flashcard and lesson cards.
 * Brand names (McDonald's, Burger King, …) map to a generic restaurant picture — never a logo.
 */
export const SUBJECT_WORDS: { keys: string[]; pictogram: PictogramId; label: string }[] = [
  { keys: ['restroom', 'bathroom', 'potty', 'toilet', 'washroom'], pictogram: 'restroom-any', label: 'Restroom' },
  { keys: ['apple'], pictogram: 'apple', label: 'Apple' },
  { keys: ['banana'], pictogram: 'banana', label: 'Banana' },
  { keys: ['orange'], pictogram: 'orange', label: 'Orange' },
  { keys: ['grapes', 'grape'], pictogram: 'grapes', label: 'Grapes' },
  { keys: ['carrot'], pictogram: 'carrot', label: 'Carrot' },
  { keys: ['broccoli'], pictogram: 'broccoli', label: 'Broccoli' },
  { keys: ['pizza'], pictogram: 'food', label: 'Pizza' },
  { keys: ['water'], pictogram: 'drink', label: 'Water' },
  { keys: ['juice'], pictogram: 'drink', label: 'Juice' },
  { keys: ['milk'], pictogram: 'drink', label: 'Milk' },
  { keys: ["mcdonald's", 'mcdonalds', "mcdonalds"], pictogram: 'restaurant', label: 'Restaurant' },
  { keys: ['burger king', "wendy's", 'wendys', 'taco bell', 'restaurant', 'diner', 'cafe', 'café', 'fast food'], pictogram: 'restaurant', label: 'Restaurant' },
  { keys: ['park', 'playground'], pictogram: 'park', label: 'Park' },
  { keys: ['home', 'house'], pictogram: 'home', label: 'Home' },
  { keys: ['school'], pictogram: 'school', label: 'School' },
  { keys: ['store', 'shop', 'market'], pictogram: 'store', label: 'Store' },
  { keys: ['dog'], pictogram: 'dog', label: 'Dog' },
  { keys: ['cat'], pictogram: 'cat', label: 'Cat' },
  { keys: ['bird'], pictogram: 'bird', label: 'Bird' },
  { keys: ['fish'], pictogram: 'fish', label: 'Fish' },
  { keys: ['horse'], pictogram: 'horse', label: 'Horse' },
  { keys: ['cow'], pictogram: 'cow', label: 'Cow' },
  { keys: ['car', 'bus'], pictogram: 'car', label: 'Car' },
  { keys: ['ball'], pictogram: 'play', label: 'Ball' },
  { keys: ['book'], pictogram: 'talk', label: 'Book' },
]

const MULTI = SUBJECT_WORDS.flatMap((s) => s.keys.filter((k) => k.includes(' ')).map((k) => ({ k, s })))
  .sort((a, b) => b.k.length - a.k.length)

function normalize(text: string): string {
  return text.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9'\- ]/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokens(text: string): string[] {
  return normalize(text).split(' ').filter(Boolean)
}

function hitFor(raw: string, sex?: ChildSex | null): SubjectHit | null {
  const needle = raw.replace(/[’]/g, "'")
  for (const s of SUBJECT_WORDS) {
    if (s.keys.includes(needle)) {
      const pictogram = s.pictogram === 'restroom-any' ? restroomPictogram(sex) : s.pictogram
      return { word: needle, label: s.label, pictogram }
    }
  }
  return null
}

/**
 * Main subject of a typed sentence: the last noun-like known word (or multi-word name).
 * "I want to go to the restroom" → restroom; "do you want an apple" → apple;
 * "I want to go to McDonald's" → generic restaurant (never a brand logo).
 * Returns null when nothing in the vocabulary matches.
 */
export function mainSubject(text: string, sex?: ChildSex | null): SubjectHit | null {
  const n = normalize(text)
  if (!n) return null
  // Prefer the last multi-word match (e.g. "burger king" at the end).
  let lastMulti: { at: number; hit: SubjectHit } | null = null
  for (const { k, s } of MULTI) {
    const at = n.lastIndexOf(k)
    if (at >= 0 && (at === 0 || n[at - 1] === ' ') && (at + k.length === n.length || n[at + k.length] === ' ' || n[at + k.length] === "'")) {
      if (!lastMulti || at >= lastMulti.at) {
        const pictogram = s.pictogram === 'restroom-any' ? restroomPictogram(sex) : s.pictogram
        lastMulti = { at, hit: { word: k, label: s.label, pictogram } }
      }
    }
  }
  const toks = tokens(text)
  let lastTok: { at: number; hit: SubjectHit } | null = null
  for (let i = toks.length - 1; i >= 0; i--) {
    const h = hitFor(toks[i], sex)
    if (h) {
      // approximate character index of this token
      lastTok = { at: n.lastIndexOf(toks[i]), hit: h }
      break
    }
  }
  if (lastMulti && lastTok) return lastMulti.at >= lastTok.at ? lastMulti.hit : lastTok.hit
  return lastMulti?.hit ?? lastTok?.hit ?? null
}
