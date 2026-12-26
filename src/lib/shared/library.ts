import { CARD_LIBRARY } from '../lessons/lessons'
import { ZOO_ANIMALS } from '../lessons/zooAnimals'
import { FARM_ANIMAL_WORDS } from '../lessons/farmAnimals'
import { NUMBER_WORDS, numberDefinition } from '../lessons/numbers'
import { ABC_PAIRS, abcPairLabel } from '../lessons/abc'
import { FOOD_ITEMS } from '../board/foodGroups'
import { LEGACY_SEED_PHRASES, SEED_PHRASES } from '../phrases/phrases'
import { builtInDefinition, fallbackDefinition } from '../cards/definitions'
import { translate } from '../i18n/translations'
import { EVERYDAY_WORDS } from './libraryWords'
import { MAX_SHARED_WORD, cleanSharedWord, type SharedCard, type SharedCategory } from './sharedCards'

/**
 * The FULL flashcard library as one list, merged with the shared_cards rows, for the grown-up /shared-cards page.
 * Built-in cards live in code (Talk board Food starters, Words lesson cards, Numbers, ABC pairs, starter phrases, everyday words);
 * shared_cards rows only exist once the creator has saved something for a card. A built-in card with no row yet is listed anyway:
 * saving media on it creates the row (same Edit dialog, same RLS), and the app then shows that media on the card where it already lives.
 */
export type LibraryGroupId = 'farm' | 'fruits' | 'vegetables' | 'home' | 'drinks' | 'fast' | 'candy' | 'pets' | 'animals' | 'birds' | 'reptiles' | 'places' | 'numbers' | 'letters' | 'talk' | 'everyday' | 'more'
export const LIBRARY_GROUPS: { id: LibraryGroupId; label: string }[] = [
  { id: 'fruits', label: 'Fruits' }, { id: 'vegetables', label: 'Vegetables' }, { id: 'home', label: 'Home food' }, { id: 'drinks', label: 'Drinks' },
  { id: 'fast', label: 'Fast food' }, { id: 'candy', label: 'Candy' }, { id: 'pets', label: 'Pets' }, { id: 'animals', label: 'Animals' }, { id: 'birds', label: 'Birds' }, { id: 'reptiles', label: 'Reptiles & Amphibians' }, { id: 'farm', label: 'Farm Animals' }, { id: 'places', label: 'Places' },
  { id: 'numbers', label: 'Numbers' }, { id: 'letters', label: 'ABC letters' }, { id: 'talk', label: 'Talk board phrases' },
  { id: 'everyday', label: 'Everyday words' }, { id: 'more', label: 'Other shared cards' },
]

export interface LibraryCard {
  /** The shared_cards.word this card is saved under (capitals and single spaces). */
  word: string
  /** What the tile shows. */
  display: string
  group: LibraryGroupId
  /** The shared_cards.category a new row gets (the table only knows food groups and "other"). */
  category: SharedCategory
  es?: string
  definition: string
  /** Set when the word cannot be stored in shared_cards yet (the table allows 24 letters). */
  blocked?: string
}
export interface LibraryEntry extends LibraryCard { row?: SharedCard; builtIn: boolean }

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')
const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
const DRINKS = new Set(['WATER', 'JUICE', 'MILK', 'COFFEE', 'SODA POP'])

function make(label: string, group: LibraryGroupId, category: SharedCategory, over: Partial<LibraryCard> = {}): LibraryCard {
  const rawLetters = label.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim()
  // A name over the limit is listed under its full name (it is never saved, so it cannot collide with a shortened one).
  const word = rawLetters.length > MAX_SHARED_WORD ? rawLetters : cleanSharedWord(label)
  return {
    word, display: group === 'talk' ? label : label.toLowerCase(), group, category,
    es: translate(label.toLowerCase().replace(/[?!.]+$/, ''), 'es') ?? undefined,
    definition: builtInDefinition(label) ?? fallbackDefinition(label),
    ...(rawLetters.length > MAX_SHARED_WORD ? { blocked: 'This card’s name is longer than ' + MAX_SHARED_WORD + ' letters, which the shared_cards table does not allow yet.' } : {}),
    ...over,
  }
}

let built: LibraryCard[] | null = null
/** Every built-in card, once each (a word that is in two places, like APPLE, is listed once). */
export function builtInLibrary(): LibraryCard[] {
  if (built) return built
  const out: LibraryCard[] = []
  const seen = new Set<string>()
  const add = (c: LibraryCard) => { const k = norm(c.word); if (seen.has(k)) return; seen.add(k); out.push(c) }
  // Food: the Talk board starters (the fruit starters are the daily fruit list, so the lessons' fruits are covered too).
  for (const f of FOOD_ITEMS) add(make(f.text, DRINKS.has(f.text.toUpperCase()) ? 'drinks' : f.group, f.group))
  // Words lesson cards: its Food cards (apple, banana, orange, grapes, carrot, broccoli) are already in the Food starters above.
  // Farm Animals come first so COW and HORSE (also Words lesson animals) are listed once, under Farm Animals.
  for (const w of FARM_ANIMAL_WORDS) add(make(w.toLowerCase(), 'farm', 'other'))
  // Pets and zoo cards first so DOG and CAT land in Pets, not Animals.
  for (const a of ZOO_ANIMALS) add(make(a.word.toLowerCase(), a.group, 'other'))
  for (const c of CARD_LIBRARY.animals) add(make(title(c.word), 'animals', 'other'))
  for (const c of CARD_LIBRARY.places) add(make(title(c.word), 'places', 'other'))
  for (const w of NUMBER_WORDS) add(make(title(w), 'numbers', 'other', { definition: numberDefinition(w) ?? fallbackDefinition(w) }))
  for (const p of ABC_PAIRS) {
    const [u, l] = p.split('')
    add(make(p, 'letters', 'other', { display: abcPairLabel(p), es: undefined, definition: 'The letter ' + u + '. The capital letter is ' + u + ' and the small letter is ' + l + '.' }))
  }
  for (const t of [...SEED_PHRASES, ...LEGACY_SEED_PHRASES]) add(make(t, 'talk', 'other'))
  for (const w of EVERYDAY_WORDS) add(make(title(w), 'everyday', 'other'))
  built = out
  return out
}

const groupOfCategory = (c: SharedCategory): LibraryGroupId => (c === 'other' ? 'more' : c)

/** Built-in cards plus every shared_cards row, one entry per word. Sorted by group, then name. */
export function mergeLibrary(rows: SharedCard[]): LibraryEntry[] {
  const byWord = new Map(rows.map((r) => [norm(r.word), r]))
  const used = new Set<string>()
  const out: LibraryEntry[] = builtInLibrary().map((c) => { const k = norm(c.word); const row = byWord.get(k); if (row) used.add(k); return { ...c, row, builtIn: true } })
  for (const r of rows) {
    if (used.has(norm(r.word))) continue
    out.push({ word: r.word, display: r.word.toLowerCase(), group: groupOfCategory(r.category), category: r.category, es: r.es, definition: r.definition, row: r, builtIn: false })
  }
  const order = new Map(LIBRARY_GROUPS.map((g, i) => [g.id, i]))
  // Built-in letters and numbers keep their natural order; everything else is alphabetical.
  const natural = (g: LibraryGroupId) => g === 'numbers' || g === 'letters'
  const pos = (e: LibraryEntry) => (e.group === 'numbers' ? NUMBER_WORDS.indexOf(e.word as typeof NUMBER_WORDS[number]) : e.group === 'letters' ? ABC_PAIRS.indexOf(e.display.replace(' ', '')) : 0)
  return out.sort((a, b) => (order.get(a.group)! - order.get(b.group)!) || (natural(a.group) ? pos(a) - pos(b) : a.display.toLowerCase().localeCompare(b.display.toLowerCase())))
}
