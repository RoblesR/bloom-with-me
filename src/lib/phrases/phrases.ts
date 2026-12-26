import { getStore, uid } from '../storage/store'
import { LEGACY_SEED_PHRASES, PRESET_PHRASES } from '../board/presets'

/** A phrase a parent typed once. Saved forever; tapping it runs the triple-channel output. */
export interface SavedPhrase {
  id: string
  text: string
  uses: number
  lastUsed: number | null
  createdAt: number
  /** Optional: phrase is specific to one child; undefined = shared across the family. */
  childId?: string
  /** Original starter-phrase text, if this row began as a preloaded phrase. */
  seedOf?: string
}

const DAY = 86_400_000
/** Recency boost half-life-ish window, in days. */
export const RECENCY_DAYS = 7
export const RECENCY_WEIGHT = 3

/** Usage count plus a decaying recency bonus, so both "used a lot" and "used just now" float up. */
export function phraseScore(p: SavedPhrase, now: number): number {
  const recency = p.lastUsed == null ? 0 : RECENCY_WEIGHT * Math.exp(-(now - p.lastUsed) / (RECENCY_DAYS * DAY))
  return p.uses + recency
}

export function rankPhrases(phrases: SavedPhrase[], now = Date.now()): SavedPhrase[] {
  return [...phrases].sort((a, b) => phraseScore(b, now) - phraseScore(a, now) || b.createdAt - a.createdAt)
}

/** Starter phrases saved on a brand-new Talk board (none: cards live in the "I want" / "I feel" sections). */
export const SEED_PHRASES: string[] = [...PRESET_PHRASES]
export { LEGACY_SEED_PHRASES }

const KEY = 'phrases'
const SLEEPY_PHRASE = 'Are you sleepy?'
const SLEEPY_ADDED_KEY = 'phrases:sleepy-starter-added'
const MCDONALDS_BK_SPLIT_KEY = 'phrases:mcdonalds-bk-split'
const EXTRA_RESTAURANTS_KEY = 'phrases:wienerschnitzel-canes-added'
const EL_PESCADOR_KEY = 'phrases:el-pescador-added'
const LEGACY_PRUNED_KEY = 'phrases:legacy-sentence-seeds-pruned'
export const normalizePhrase = (t: string) => t.trim().replace(/\s+/g, ' ')

export async function listPhrases(): Promise<SavedPhrase[]> {
  const store = getStore()
  let list = await store.get<SavedPhrase[]>(KEY)
  if (!list) {
    const now = Date.now()
    list = SEED_PHRASES.map((text, i) => ({ id: uid('p_'), text, uses: 0, lastUsed: null, createdAt: now - i, seedOf: text }))
    await store.set(KEY, list)
    await store.set(SLEEPY_ADDED_KEY, true)
    await store.set(MCDONALDS_BK_SPLIT_KEY, true)
    await store.set(EXTRA_RESTAURANTS_KEY, true)
    await store.set(EL_PESCADOR_KEY, true)
  } else if (list.some((p) => !p.seedOf && SEED_PHRASES.some((t) => t.toLowerCase() === p.text.toLowerCase()))) {
    list = list.map((p) => p.seedOf ? p : (SEED_PHRASES.find((t) => t.toLowerCase() === p.text.toLowerCase()) ? { ...p, seedOf: SEED_PHRASES.find((t) => t.toLowerCase() === p.text.toLowerCase()) } : p))
    await store.set(KEY, list)
  }
  // New starter "Are you sleepy?" (Dec 21, 2026): a board saved before it existed gets it once, right beside "Are you tired?".
  // It is added only once, so a grown-up who removes it later does not get it back.
  if (!(await store.get<boolean>(SLEEPY_ADDED_KEY))) {
    const tired = list.find((p) => phraseMatchKey(p.text) === 'are you tired')
    // Only a board that still has the starter "Are you tired?" gets the new card beside it.
    if (tired && !list.some((p) => phraseMatchKey(p.text) === phraseMatchKey(SLEEPY_PHRASE) || phraseMatchKey(p.seedOf ?? '') === phraseMatchKey(SLEEPY_PHRASE))) {
      const createdAt = tired ? tired.createdAt - 0.5 : Date.now()
      list = [...list, { id: uid('p_'), text: SLEEPY_PHRASE, uses: 0, lastUsed: null, createdAt, seedOf: SLEEPY_PHRASE }]
    }
    await store.set(SLEEPY_ADDED_KEY, true)
    await store.set(KEY, list)
  }
  // Split combined McDonald's / Burger King starter into two separate cards (Dec 26, 2026)
  if (!(await store.get<boolean>(MCDONALDS_BK_SPLIT_KEY))) {
    const combinedKey = phraseMatchKey("Do you want to go to McDonald's or Burger King?")
    const mcText = "Do you want to go to McDonald's?"
    const bkText = 'Do you want to go to Burger King?'
    const hit = list.find((p) => phraseMatchKey(p.text) === combinedKey)
    if (hit) {
      let changed = false
      const hasMc = list.some((p) => p.id !== hit.id && phraseMatchKey(p.text) === phraseMatchKey(mcText))
      const hasBk = list.some((p) => phraseMatchKey(p.text) === phraseMatchKey(bkText))
      list = list.flatMap((p) => {
        if (p.id !== hit.id) return [p]
        changed = true
        const out: SavedPhrase[] = []
        if (!hasMc) out.push({ ...p, text: mcText, seedOf: mcText })
        if (!hasBk) out.push({ id: uid('p_'), text: bkText, uses: 0, lastUsed: null, createdAt: p.createdAt - 0.5, seedOf: bkText })
        return out
      })
      if (changed) await store.set(KEY, list)
    }
    await store.set(MCDONALDS_BK_SPLIT_KEY, true)
  }
  // Add Wienerschnitzel and Raising Cane's cards beside Burger King & McDonald's (Dec 26, 2026)
  if (!(await store.get<boolean>(EXTRA_RESTAURANTS_KEY))) {
    const anchor = list.find((p) => phraseMatchKey(p.text) === 'do you want to go to burger king') ?? list.find((p) => phraseMatchKey(p.text) === 'do you want to go to mcdonalds')
    if (anchor) {
      const additions = [
        { text: 'Do you want to go to Wienerschnitzel?', offset: 0.2 },
        { text: "Do you want to go to Raising Cane's?", offset: 0.4 },
      ]
      let changed = false
      for (const add of additions) {
        if (!list.some((p) => phraseMatchKey(p.text) === phraseMatchKey(add.text))) {
          list = [...list, { id: uid('p_'), text: add.text, uses: 0, lastUsed: null, createdAt: anchor.createdAt - add.offset, seedOf: add.text }]
          changed = true
        }
      }
      if (changed) await store.set(KEY, list)
    }
    await store.set(EXTRA_RESTAURANTS_KEY, true)
  }
  // Add El Pescador card beside the other restaurant cards (Dec 26, 2026)
  if (!(await store.get<boolean>(EL_PESCADOR_KEY))) {
    const anchor = list.find((p) => phraseMatchKey(p.text) === 'do you want to go to raising canes') ?? list.find((p) => phraseMatchKey(p.text) === 'do you want to go to burger king') ?? list.find((p) => phraseMatchKey(p.text) === 'do you want to go to mcdonalds')
    const epText = 'Do you want to go to El Pescador?'
    if (anchor && !list.some((p) => phraseMatchKey(p.text) === phraseMatchKey(epText))) {
      list = [...list, { id: uid('p_'), text: epText, uses: 0, lastUsed: null, createdAt: anchor.createdAt - 0.1, seedOf: epText }]
      await store.set(KEY, list)
    }
    await store.set(EL_PESCADOR_KEY, true)
  }
  // Old sentence-style starter cards ("Time for school.", "Does something hurt?", the restaurant questions...) now live as
  // short-title flashcards inside "I want to go" / "I feel" / "I want to play" / "I want". Remove the old copies once, so a board
  // saved before this change (e.g. a child's tablet) stops showing them twice. Only untouched starter cards are removed: a card a
  // grown-up added, or a starter card a grown-up reworded, is kept.
  if (!(await store.get<boolean>(LEGACY_PRUNED_KEY))) {
    const legacy = new Set([...LEGACY_SEED_PHRASES, "Do you want to go to McDonald's or Burger King?"].map(phraseMatchKey))
    const kept = list.filter((p) => !(legacy.has(phraseMatchKey(p.text)) && (!p.seedOf || legacy.has(phraseMatchKey(p.seedOf)))))
    if (kept.length !== list.length) { list = kept; await store.set(KEY, list) }
    await store.set(LEGACY_PRUNED_KEY, true)
  }
  // Car is no longer a built-in "I want" card. Keep any Car card a grown-up added themselves.
  const withoutCarSeed = list.filter((p) => !isRetiredCarSeed(p))
  if (withoutCarSeed.length !== list.length) { list = withoutCarSeed; await store.set(KEY, list) }
  const deduped = dedupePhrases(list)
  if (deduped.length !== list.length) { list = deduped; await store.set(KEY, list) }
  return list
}

/**
 * Compare phrases ignoring case, punctuation and extra spaces: "Do you want to go to McDonald's?" and
 * "do you want to go to mcdonalds" are the same card.
 */
export const phraseMatchKey = (t: string) => t.toLowerCase().replace(/['\u2018\u2019]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Remove duplicate cards (same phrase by phraseMatchKey). Keeps a starter (seed) card when there is one,
 * otherwise the earliest added, and keeps its own text. Custom cards that are not duplicates are untouched.
 */
export function dedupePhrases(list: SavedPhrase[]): SavedPhrase[] {
  const keep = new Map<string, SavedPhrase>()
  for (const p of list) {
    const k = phraseMatchKey(p.text)
    const cur = keep.get(k)
    if (!cur) { keep.set(k, p); continue }
    const better = (!!p.seedOf && !cur.seedOf) || (!!p.seedOf === !!cur.seedOf && p.createdAt < cur.createdAt)
    if (better) keep.set(k, p)
  }
  const kept = new Set([...keep.values()].map((p) => p.id))
  return list.filter((p) => kept.has(p.id))
}

/** The saved card whose phrase matches `text` (case, punctuation and spaces ignored), if any. */
export async function findDuplicatePhrase(text: string): Promise<SavedPhrase | null> {
  const k = phraseMatchKey(text)
  if (!k) return null
  return (await listPhrases()).find((p) => phraseMatchKey(p.text) === k) ?? null
}

const listeners = new Set<() => void>()
export function onPhrasesChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
async function save(list: SavedPhrase[]) { await getStore().set(KEY, list); listeners.forEach((f) => f()) }

/** Adds a phrase (or returns the existing one, matched case-insensitively). */
export async function addPhrase(text: string, childId?: string): Promise<SavedPhrase> {
  const clean = normalizePhrase(text)
  if (!clean) throw new Error('Empty phrase')
  const list = await listPhrases()
  const existing = list.find((p) => p.text.toLowerCase() === clean.toLowerCase())
  if (existing) return existing
  const p: SavedPhrase = { id: uid('p_'), text: clean, uses: 0, lastUsed: null, createdAt: Date.now(), childId }
  await save([...list, p])
  return p
}

export async function recordUse(id: string, now = Date.now()): Promise<void> {
  const list = await listPhrases()
  await save(list.map((p) => (p.id === id ? { ...p, uses: p.uses + 1, lastUsed: now } : p)))
}



/** Rewrite a saved phrase's text (custom or preloaded). Does not change its id, so sync updates the same row. */
export async function updatePhrase(id: string, text: string): Promise<SavedPhrase | null> {
  const clean = normalizePhrase(text)
  if (!clean) return null
  const list = await listPhrases()
  const cur = list.find((p) => p.id === id)
  if (!cur) return null
  const next = list.map((p) => (p.id === id ? { ...p, text: clean } : p))
  await save(next)
  return next.find((p) => p.id === id) ?? null
}

let lastDeleted: SavedPhrase | null = null

export async function deletePhrase(id: string): Promise<SavedPhrase | null> {
  const list = await listPhrases()
  const gone = list.find((p) => p.id === id) ?? null
  if (!gone) return null
  lastDeleted = gone
  await save(list.filter((p) => p.id !== id))
  return gone
}

/** Restore the last deleted phrase (undo). */
export async function undoDeletePhrase(): Promise<SavedPhrase | null> {
  const p = lastDeleted
  if (!p) return null
  lastDeleted = null
  const list = await listPhrases()
  if (list.some((x) => x.id === p.id)) return p
  await save([...list, p])
  return p
}

export function isRetiredCarSeed(p: SavedPhrase): boolean {
  return phraseMatchKey(p.text) === 'car' && !!p.seedOf && ['car', 'we are going in the car'].includes(phraseMatchKey(p.seedOf))
}

export function isSeedPhrase(p: SavedPhrase): boolean {
  return !!p.seedOf
}

/** Put a preloaded phrase back to its original wording, or restore any missing starter phrases. */
export async function resetSeedPhrases(): Promise<SavedPhrase[]> {
  const list = await listPhrases()
  const now = Date.now()
  const bySeed = new Map(list.filter((p) => p.seedOf).map((p) => [p.seedOf!.toLowerCase(), p]))
  const next = [...list]
  for (const text of SEED_PHRASES) {
    const cur = bySeed.get(text.toLowerCase())
    if (cur) {
      const i = next.findIndex((p) => p.id === cur.id)
      if (i >= 0) next[i] = { ...cur, text }
    } else if (!next.some((p) => p.text.toLowerCase() === text.toLowerCase())) {
      next.push({ id: uid('p_'), text, uses: 0, lastUsed: null, createdAt: now, seedOf: text })
    }
  }
  await save(next)
  return next
}
