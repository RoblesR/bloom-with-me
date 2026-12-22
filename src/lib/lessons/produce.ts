import { FRUIT_WORDS } from './daily'
import { publishedSharedCards, useSharedCards, type SharedCard } from '../shared/sharedCards'

/**
 * Fruits and vegetables for schoolwork and practice (saying, tracing/writing and fingerspelling them).
 * The pictures are the shared produce cards Ricardo published (shared_cards, categories fruits / vegetables): when a word is
 * practiced, the word card shows that card's photo and celebration animation, the same as on the Talk board.
 * The list is the built-in fruit topic plus every published shared fruit/vegetable card, so new produce cards join on their own.
 */
export interface ProduceWord { word: string; group: 'fruits' | 'vegetables' }

/** Vegetables with a built-in card picture (public/cards/), listed even when no shared cards are loaded. */
export const BUILTIN_VEGETABLES = ['CARROT', 'CALABAZA', 'PEAS', 'LETTUCE', 'GREEN BEANS'] as const

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')

export function produceWords(shared: readonly SharedCard[] = publishedSharedCards()): ProduceWord[] {
  const out: ProduceWord[] = FRUIT_WORDS.map((w) => ({ word: w, group: 'fruits' as const }))
  // Vegetables shipped with the app (their pictures are built in, so they show signed out too).
  for (const w of BUILTIN_VEGETABLES) out.push({ word: w, group: 'vegetables' })
  const seen = new Set(out.map((p) => norm(p.word)))
  const produce = shared.filter((c) => c.published && (c.category === 'fruits' || c.category === 'vegetables'))
  for (const group of ['fruits', 'vegetables'] as const) {
    for (const c of produce.filter((p) => p.category === group).sort((a, b) => a.word.localeCompare(b.word))) {
      if (seen.has(norm(c.word))) continue
      seen.add(norm(c.word))
      out.push({ word: c.word, group })
    }
  }
  return out
}

/** Re-renders when the shared cards load or change. */
export function useProduceWords(): ProduceWord[] {
  return produceWords(useSharedCards())
}
