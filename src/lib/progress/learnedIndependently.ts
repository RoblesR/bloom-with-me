/**
 * "Learned independently" checklist on My child's progress (/family), per Ricardo (Dec 21, 2026):
 * a parent checks off the letters, words and ASL signs their child already knows without having to look at the card.
 *
 * Saved per child on THIS device in localStorage (key bloom:learned-independently:<ownerId>:<childId>),
 * the same way the parent practice list is saved. It never goes through the synced family store, so nothing is written
 * to Supabase and no schema change is needed. Cross-device sync would only need this key to be added to the synced
 * family scope (client change), still no migration.
 */

export const LETTERS: readonly string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export const LEARNED_PREFIX = 'bloom:learned-independently:'
export const LEARNED_EVENT = 'bloom:learned-independently'
export const MAX_CUSTOM = 100
export const MAX_ITEM_LEN = 24

export interface LearnedIndependently {
  /** Letters A–Z the child knows without looking. */
  letters: string[]
  /** Words the child reads / knows without looking. */
  words: string[]
  /** ASL signs the child signs independently: letter signs are "A"–"Z", word signs are the word. */
  signs: string[]
  /** Custom words the parent added to track. */
  customWords: string[]
  /** Custom signs the parent added to track. */
  customSigns: string[]
  updatedAt: number
}

export const learnedKey = (childKey: string) => LEARNED_PREFIX + (childKey || 'device')

export const emptyLearned = (): LearnedIndependently => ({ letters: [], words: [], signs: [], customWords: [], customSigns: [], updatedAt: 0 })

/** Letters / single spaces, upper case, up to 24 characters (same rules as custom words). */
export function cleanItem(s: unknown): string {
  return typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_LEN).trim() : ''
}

/** Several items typed at once, split on commas, semicolons or new lines. */
export function parseTypedItems(text: string): string[] {
  return text.split(/[,;\n]+/).map(cleanItem).filter(Boolean)
}

function list(raw: unknown, clean: (v: unknown) => string, max = 1000): string[] {
  const out: string[] = []
  for (const v of Array.isArray(raw) ? raw : []) {
    const c = clean(v)
    if (c && !out.includes(c) && out.length < max) out.push(c)
  }
  return out
}
const cleanLetter = (v: unknown) => (typeof v === 'string' && /^[A-Za-z]$/.test(v.trim()) ? v.trim().toUpperCase() : '')

export function normalizeLearned(raw: unknown): LearnedIndependently {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof LearnedIndependently, unknown>>
  const letters = list(o.letters, cleanLetter, 26).sort()
  return {
    letters,
    words: list(o.words, cleanItem),
    signs: list(o.signs, cleanItem),
    customWords: list(o.customWords, cleanItem, MAX_CUSTOM),
    customSigns: list(o.customSigns, cleanItem, MAX_CUSTOM),
    updatedAt: typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt) ? o.updatedAt : 0,
  }
}

export function loadLearned(childKey: string): LearnedIndependently {
  try {
    if (typeof localStorage === 'undefined') return emptyLearned()
    return normalizeLearned(JSON.parse(localStorage.getItem(learnedKey(childKey)) ?? 'null'))
  } catch { return emptyLearned() }
}

export function saveLearned(childKey: string, state: LearnedIndependently): LearnedIndependently {
  const clean = { ...normalizeLearned(state), updatedAt: Date.now() }
  try { localStorage.setItem(learnedKey(childKey), JSON.stringify(clean)) } catch { /* private mode: keep it for this visit */ }
  try { window.dispatchEvent(new CustomEvent(LEARNED_EVENT, { detail: learnedKey(childKey) })) } catch { /* ignore */ }
  return clean
}

export type CheckField = 'letters' | 'words' | 'signs'

/** Check or uncheck one item (instant, pure). */
export function setChecked(state: LearnedIndependently, field: CheckField, item: string, on: boolean): LearnedIndependently {
  const c = field === 'letters' ? cleanLetter(item) : cleanItem(item)
  if (!c) return state
  const cur = state[field]
  const next = on ? (cur.includes(c) ? cur : [...cur, c]) : cur.filter((x) => x !== c)
  return { ...state, [field]: field === 'letters' ? [...next].sort() : next }
}

export type CustomField = 'customWords' | 'customSigns'

/** Add custom items to track (they start unchecked). */
export function addCustom(state: LearnedIndependently, field: CustomField, items: readonly string[]): LearnedIndependently {
  const next = [...state[field]]
  for (const i of items) { const c = cleanItem(i); if (c && !next.includes(c) && next.length < MAX_CUSTOM) next.push(c) }
  return { ...state, [field]: next }
}

/** Remove a custom item and its check. */
export function removeCustom(state: LearnedIndependently, field: CustomField, item: string): LearnedIndependently {
  const c = cleanItem(item)
  const check: CheckField = field === 'customWords' ? 'words' : 'signs'
  return { ...state, [field]: state[field].filter((x) => x !== c), [check]: state[check].filter((x) => x !== c) }
}

export interface LearnedCounts { letters: number; words: number; signs: number }

export function learnedCounts(state: LearnedIndependently): LearnedCounts {
  return { letters: state.letters.length, words: state.words.length, signs: state.signs.length }
}

/** Plain-text summary a parent can copy or share. */
export function learnedSummary(childName: string, state: LearnedIndependently): string {
  const c = learnedCounts(state)
  const join = (xs: readonly string[]) => (xs.length ? xs.join(', ') : 'none yet')
  return [
    `${childName}: learned independently (Bloom With Me)`,
    `Letters: ${c.letters} / 26 learned: ${join(state.letters)}`,
    `Words: ${c.words} learned: ${join(state.words)}`,
    `Sign language: ${c.signs} learned: ${join(state.signs.map((s) => (s.length === 1 ? `sign ${s}` : s)))}`,
  ].join('\n')
}

// ---- word lists -------------------------------------------------------------------------------------------------------

export interface WordGroup { id: string; label: string; words: string[] }

const DISPLAY: Record<string, string> = {
  FRENCHFRIES: 'FRENCH FRIES', CHICKENNUGGETS: 'CHICKEN NUGGETS', ICECREAM: 'ICE CREAM', GUMMYBEARS: 'GUMMY BEARS',
  BELLPEPPER: 'BELL PEPPER', GREENBELLPEPPER: 'GREEN BELL PEPPER', KOMODODRAGON: 'KOMODO DRAGON',
}
/** Nicer label for built-in words stored without spaces (e.g. ICECREAM → ICE CREAM). The stored key stays unchanged. */
export const displayWord = (w: string) => DISPLAY[w] ?? w

export interface BuiltinLists {
  practice?: readonly string[]
  fruits: readonly string[]
  vegetables: readonly string[]
  pets?: readonly string[]
  animals: readonly string[]
  birds: readonly string[]
  reptiles: readonly string[]
  farm: readonly string[]
}

const EVERYDAY = ['MOM', 'DAD', 'HOME', 'SCHOOL', 'PARK', 'STORE', 'RESTROOM', 'HELP', 'YES', 'NO', 'PLAY']
const MEALS = ['WATER', 'JUICE', 'MILK', 'SANDWICH', 'SOUP', 'RICE', 'EGGS', 'PIZZA', 'FRENCHFRIES', 'HAMBURGER', 'CHICKENNUGGETS', 'HOTDOG', 'TACO']
const TREATS = ['CANDY', 'CHOCOLATE', 'COOKIE', 'ICECREAM', 'LOLLIPOP', 'GUMMYBEARS']
const PETS = ['DOG', 'CAT', 'BIRD', 'FISH']
const EXTRA_VEG = ['BROCCOLI', 'CORN', 'POTATO', 'TOMATO', 'CUCUMBER', 'BELLPEPPER']

/** Grouped word list for the checklist: the child's practice list first, then the app's built-in words. Each word appears once. */
export function buildWordGroups(b: BuiltinLists): WordGroup[] {
  const seen = new Set<string>()
  const take = (ws: readonly string[]) => {
    const out: string[] = []
    for (const w of ws) {
      if (/^([A-Za-z])\1$/i.test(w.trim())) continue // alphabet pairs (Aa–Zz) are letters, not words
      const c = cleanItem(w)
      if (!c || /^[A-Z]$/.test(c) || seen.has(c)) continue
      seen.add(c)
      out.push(c)
    }
    return out
  }
  const groups: WordGroup[] = [
    { id: 'practice', label: "My child's practice list", words: take(b.practice ?? []) },
    { id: 'everyday', label: 'Everyday words & places', words: take(EVERYDAY) },
    { id: 'fruits', label: 'Fruits', words: take(b.fruits) },
    { id: 'vegetables', label: 'Vegetables', words: take([...b.vegetables, ...EXTRA_VEG]) },
    { id: 'meals', label: 'Meals, snacks & drinks', words: take(MEALS) },
    { id: 'treats', label: 'Treats', words: take(TREATS) },
    { id: 'pets', label: 'Pets & animals', words: take([...(b.pets ?? PETS), ...b.animals]) },
    { id: 'farm', label: 'Farm animals', words: take(b.farm) },
    { id: 'birds', label: 'Birds', words: take(b.birds) },
    { id: 'reptiles', label: 'Reptiles & amphibians', words: take(b.reptiles) },
  ]
  return groups.filter((g) => g.words.length)
}

/** Filter groups by a search text (matches the stored word or its display label). */
export function filterGroups(groups: readonly WordGroup[], query: string): WordGroup[] {
  const q = query.trim().toUpperCase()
  if (!q) return [...groups]
  return groups.map((g) => ({ ...g, words: g.words.filter((w) => w.includes(q) || displayWord(w).includes(q)) })).filter((g) => g.words.length)
}
