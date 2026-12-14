import { getStore } from '../storage/store'
import { listTracing } from '../progress/tracing'
import { listCustomWords, type CustomWord } from './customWords'
import { getNumbersMax, numbersPool } from './numbers'
import { ABC_PAIRS, abcPairLabel } from './abc'
import { sharedWords } from '../shared/sharedCards'
import { isLibraryOnlyWord } from '../shared/libraryWords'

/** The subjects a teacher can choose. All use the same day-set / auto-advance / readiness flow. */
export type Subject = 'words' | 'numbers' | 'abc'
export const SUBJECTS: { id: Subject; label: string }[] = [{ id: 'words', label: 'Words' }, { id: 'numbers', label: 'Numbers & Counting' }, { id: 'abc', label: 'ABC writing' }]

/** How a set item reads on screen: words and numbers in lowercase, ABC pairs as "A a". */
export const itemLabel = (subject: Subject, w: string) => (subject === 'abc' ? abcPairLabel(w) : w.toLowerCase())

/**
 * The day's word set. Every child works through a set of DAILY_DEFAULT words (a teacher/grown-up can raise it).
 * The first set for a child is picked deterministically from the topic pool (the day + child decide the order, so it is
 * the same all day and on every device). The set then STAYS until a grown-up approves the next one (see readiness below).
 */
export const DAILY_DEFAULT = 5
export const DAILY_MIN = 5
export const DAILY_MAX = 15
export const dailyCountKey = 'lessons:daily-count'

/** Fruits A to Z (the first topic). Each has an English + Spanish name and a kid-friendly definition. No sign clips ship with them. */
export const FRUIT_WORDS = [
  'APPLE', 'APRICOT', 'BANANA', 'BLUEBERRY', 'CHERRY', 'COCONUT', 'GRAPES', 'KIWI', 'LEMON', 'LIME', 'MANGO', 'MELON',
  'ORANGE', 'PAPAYA', 'PEACH', 'PEAR', 'PINEAPPLE', 'PLUM', 'RASPBERRY', 'STRAWBERRY', 'TANGERINE', 'WATERMELON',
] as const

export const clampCount = (n: unknown) => {
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.min(DAILY_MAX, Math.max(DAILY_MIN, v)) : DAILY_DEFAULT
}
export async function getDailyCount(): Promise<number> {
  const v = await getStore().get<number>(dailyCountKey)
  return v == null ? DAILY_DEFAULT : clampCount(v)
}
export async function setDailyCount(n: number): Promise<number> {
  const v = clampCount(n)
  await getStore().set(dailyCountKey, v)
  return v
}

/** The topic pool: the fruit list, then cards from the shared library, then the family's own custom words. */
export function poolWords(custom: CustomWord[] = [], shared: string[] = []): string[] {
  const out: string[] = [...FRUIT_WORDS]
  for (const w of shared) if (!out.includes(w)) out.push(w)
  for (const c of custom) if (!out.includes(c.word)) out.push(c.word)
  return out
}
export async function loadPool(subject: Subject = 'words'): Promise<string[]> {
  if (subject === 'abc') return [...ABC_PAIRS]
  return subject === 'numbers' ? numbersPool(await getNumbersMax()) : poolWords(await listCustomWords(), sharedWords().filter((w) => !isLibraryOnlyWord(w)))
}

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function rng(seed: number) { let a = seed; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
/** A deterministic shuffle: the same seed always gives the same order. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const a = [...items]; const r = rng(hash(seed))
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Pick `count` words from the pool for a day. Same pool + day + child + count = same words. Words in `avoid` come last. */
export function pickDailySet(pool: readonly string[], count: number, day: string, childKey = 'none', avoid: readonly string[] = [], ordered = false): string[] {
  const n = Math.min(clampCount(count), pool.length)
  const order = <T,>(a: T[], seed: string) => (ordered ? a : seededShuffle(a, seed))
  const fresh = order(pool.filter((w) => !avoid.includes(w)), `${day}|${childKey}`)
  const used = order(pool.filter((w) => avoid.includes(w)), `${day}|${childKey}|again`)
  return [...fresh, ...used].slice(0, n)
}

export interface DaySet { words: string[]; /** How many words the set was sized for; a higher daily count later adds words. */ count?: number; /** When this set was given to the child (ms). Practice counts from here. */ since: number; day: string }
const subjectPrefix = (subject: Subject) => (subject === 'words' ? '' : `${subject}:`)
export const daySetKey = (childId: string | null | undefined, subject: Subject = 'words') => `lessons:dayset:${subjectPrefix(subject)}${childId ?? 'none'}`
export const learnedKey = (childId: string | null | undefined, subject: Subject = 'words') => `lessons:learned:${subjectPrefix(subject)}${childId ?? 'none'}`
/** Numbers (1, 2, 3 ...) and ABC pairs (Aa, Bb, ...) are given in order; words are shuffled by the day. */
const pick = (subject: Subject, pool: readonly string[], count: number, day: string, child: string, avoid: readonly string[]) => pickDailySet(pool, count, day, child, avoid, subject !== 'words')

/** The child's current set. Created from the day's pick the first time; kept (not changed by the date) until approved. A higher count adds words, a lower one just shows fewer. */
export async function getDaySet(childId: string | null | undefined, now = new Date(), subject: Subject = 'words'): Promise<DaySet> {
  const store = getStore()
  const [count, pool] = [await getDailyCount(), await loadPool(subject)]
  let set = await store.get<DaySet>(daySetKey(childId, subject))
  if (!set || !Array.isArray(set.words) || !set.words.length) {
    const learned = (await store.get<string[]>(learnedKey(childId, subject))) ?? []
    set = { words: pick(subject, pool, count, dayKey(now), childId ?? 'none', learned), count, since: now.getTime(), day: dayKey(now) }
    await store.set(daySetKey(childId, subject), set)
  }
  const sized = set.count ?? set.words.length
  if (count > sized) {
    const extra = pick(subject, pool, pool.length, set.day, childId ?? 'none', []).filter((w) => !set!.words.includes(w)).slice(0, count - set.words.length)
    set = { ...set, words: [...set.words, ...extra], count }
    await store.set(daySetKey(childId, subject), set)
  }
  return { ...set, words: set.words.slice(0, count) }
}

// ---- readiness ("mastery") -------------------------------------------------------------------------------------------
/** Plain rule: a word counts as practiced each time the child finishes tracing it. A set is mastered when EVERY word in it has been
 *  traced MASTERY_TARGET times since the set was given (across sessions and days). */
export const MASTERY_TARGET = 3

export function countCompletions(events: { kind: string; value: string; timestamp: number }[], words: readonly string[], since: number): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(words.map((w) => [w, 0]))
  // Tracing events store the word in capitals (the ABC pair "Aa" is stored as "AA"), so match on capitals.
  const byCaps = new Map(words.map((w) => [w.toUpperCase(), w]))
  for (const e of events) { const w = byCaps.get(e.value.toUpperCase()); if (e.kind === 'word' && e.timestamp >= since && w !== undefined) out[w]++ }
  return out
}
export const isMastered = (counts: Record<string, number>, words: readonly string[], target = MASTERY_TARGET) => words.length > 0 && words.every((w) => (counts[w] ?? 0) >= target)

export interface Readiness { childId: string; set: DaySet; counts: Record<string, number>; ready: boolean }
export async function getReadiness(childId: string | null | undefined, subject: Subject = 'words'): Promise<Readiness> {
  const set = await getDaySet(childId, new Date(), subject)
  const events = await listTracing(childId ?? 'none')
  const counts = countCompletions(events, set.words, set.since)
  return { childId: childId ?? 'none', set, counts, ready: isMastered(counts, set.words) }
}

/** Teacher approves: the mastered words go to the learned list and the next words are picked from the pool (unlearned first). */
export async function approveNextSet(childId: string | null | undefined, now = new Date(), subject: Subject = 'words'): Promise<DaySet> {
  const store = getStore()
  const cur = await getDaySet(childId, now, subject)
  const learned = [...new Set([...((await store.get<string[]>(learnedKey(childId, subject))) ?? []), ...cur.words])]
  await store.set(learnedKey(childId, subject), learned)
  const next: DaySet = { words: pick(subject, await loadPool(subject), await getDailyCount(), dayKey(now), childId ?? 'none', learned), since: now.getTime(), day: dayKey(now) }
  next.count = await getDailyCount()
  await store.set(daySetKey(childId, subject), next)
  return next
}
/** Teacher chooses the next words by hand (up to the daily count, at least one). */
export async function chooseNextSet(childId: string | null | undefined, words: string[], now = new Date(), subject: Subject = 'words'): Promise<DaySet | null> {
  const store = getStore()
  const count = await getDailyCount()
  const pool = await loadPool(subject)
  const picked = [...new Set(words)].filter((w) => pool.includes(w)).slice(0, count)
  if (!picked.length) return null
  const cur = await getDaySet(childId, now, subject)
  await store.set(learnedKey(childId, subject), [...new Set([...((await store.get<string[]>(learnedKey(childId, subject))) ?? []), ...cur.words])])
  const next: DaySet = { words: picked, count, since: now.getTime(), day: dayKey(now) }
  await store.set(daySetKey(childId, subject), next)
  return next
}

/** Put a word into the child's current set (first in line). The set shown is still the first `count` words. */
export async function includeInDaySet(childId: string | null | undefined, word: string, now = new Date(), subject: Subject = 'words'): Promise<DaySet> {
  const cur = await getDaySet(childId, now, subject)
  const stored = (await getStore().get<DaySet>(daySetKey(childId, subject))) ?? cur
  const next: DaySet = { ...stored, words: [word, ...stored.words.filter((w) => w !== word)] }
  await getStore().set(daySetKey(childId, subject), next)
  return getDaySet(childId, now, subject)
}
