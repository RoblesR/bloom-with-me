import { getStore, uid } from '../storage/store'
import { PRESET_PHRASES } from '../board/presets'

/** A phrase a parent typed once. Saved forever; tapping it runs the triple-channel output. */
export interface SavedPhrase {
  id: string
  text: string
  uses: number
  lastUsed: number | null
  createdAt: number
  /** Optional: phrase is specific to one child; undefined = shared across the family. */
  childId?: string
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

export const SEED_PHRASES = [
  'Do you need to go to the restroom?',
  'Are you thirsty?',
  'Do you want some water?',
  ...PRESET_PHRASES.filter((p) => !['Are you thirsty?', 'Do you need to go to the restroom?'].includes(p)),
]

const KEY = 'phrases'
export const normalizePhrase = (t: string) => t.trim().replace(/\s+/g, ' ')

export async function listPhrases(): Promise<SavedPhrase[]> {
  const store = getStore()
  let list = await store.get<SavedPhrase[]>(KEY)
  if (!list) {
    const now = Date.now()
    list = SEED_PHRASES.map((text, i) => ({ id: uid('p_'), text, uses: 0, lastUsed: null, createdAt: now - i }))
    await store.set(KEY, list)
  }
  return list
}

async function save(list: SavedPhrase[]) { await getStore().set(KEY, list) }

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

export async function deletePhrase(id: string): Promise<void> {
  await save((await listPhrases()).filter((p) => p.id !== id))
}
