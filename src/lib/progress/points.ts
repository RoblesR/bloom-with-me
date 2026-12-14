import { getStore } from '../storage/store'
import { learnedKey, SUBJECTS } from '../lessons/daily'
import { progressKey, type WeekProgress } from '../lessons/lessons'
import { listTracing } from './tracing'

/**
 * Avatar points. Nothing new is stored: points are always worked out from progress the app already records
 * (tracing events, finished lesson cards, learned daily words), so they sync with that data and can never drift or be double-counted.
 */
export const POINTS = {
  /** A letter traced. */ letter: 1,
  /** A word traced. */ word: 5,
  /** A lesson card finished (WordLoop + sentence). */ lessonCard: 10,
  /** A daily-set word learned (its whole set was approved as mastered), in any subject. */ learnedWord: 10,
  /** The same letter or word only earns points this many times, so repeating one thing cannot farm points. */ repeatCap: 3,
} as const

export interface PointsBreakdown { letters: number; words: number; lessonCards: number; learnedWords: number; total: number }

export async function getPoints(childId: string | null | undefined): Promise<PointsBreakdown> {
  const zero: PointsBreakdown = { letters: 0, words: 0, lessonCards: 0, learnedWords: 0, total: 0 }
  if (!childId) return zero
  const store = getStore()
  const seen = new Map<string, number>()
  let letters = 0, words = 0
  for (const e of await listTracing(childId)) {
    const k = e.kind + ':' + e.value
    const n = (seen.get(k) ?? 0) + 1
    seen.set(k, n)
    if (n > POINTS.repeatCap) continue
    if (e.kind === 'letter') letters += POINTS.letter; else words += POINTS.word
  }
  const progress = (await store.get<WeekProgress[]>(progressKey(childId))) ?? []
  const lessonCards = progress.reduce((n, p) => n + new Set(p.done ?? []).size, 0) * POINTS.lessonCard
  const learned = await Promise.all(SUBJECTS.map((s) => store.get<string[]>(learnedKey(childId, s.id))))
  const learnedWords = learned.reduce((n, l) => n + new Set(Array.isArray(l) ? l : []).size, 0) * POINTS.learnedWord
  return { letters, words, lessonCards, learnedWords, total: letters + words + lessonCards + learnedWords }
}
