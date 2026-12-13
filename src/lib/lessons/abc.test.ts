import { beforeEach, describe, expect, it } from 'vitest'
import { ABC_ITEMS, ABC_PAIRS, abcPairLabel } from './abc'
import { MASTERY_TARGET, SUBJECTS, getDaySet, getReadiness, loadPool, itemLabel, approveNextSet, chooseNextSet } from './daily'
import { MemoryStore, setStore } from '../storage/store'
import { letterStrokes } from '../trace/letters'

beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()) })

describe('ABC writing assignment', () => {
  it('has 52 items in pair order: A a B b ... Z z', () => {
    expect(ABC_ITEMS.length).toBe(52)
    expect(ABC_ITEMS.slice(0, 6)).toEqual(['A', 'a', 'B', 'b', 'C', 'c'])
    expect(ABC_ITEMS.slice(-2)).toEqual(['Z', 'z'])
    ABC_ITEMS.forEach((l, i) => {
      const upper = String.fromCharCode(65 + Math.floor(i / 2))
      expect(l).toBe(i % 2 === 0 ? upper : upper.toLowerCase())
    })
    expect(ABC_PAIRS.length).toBe(26)
    expect(ABC_PAIRS[0]).toBe('Aa'); expect(ABC_PAIRS[25]).toBe('Zz')
  })
  it('every item can be traced (has strokes)', () => {
    for (const l of ABC_ITEMS) expect(letterStrokes(l)?.length).toBeGreaterThanOrEqual(1)
  })
  it('is a subject a teacher can pick, next to Words and Numbers & Counting, with its own day set', async () => {
    expect(SUBJECTS.map((s) => s.id)).toEqual(['words', 'numbers', 'abc'])
    expect(SUBJECTS.find((s) => s.id === 'abc')!.label).toBe('ABC writing')
    expect(await loadPool('abc')).toEqual([...ABC_PAIRS])
    const set = await getDaySet('kid1', new Date(2026, 11, 1), 'abc')
    expect(set.words).toEqual(['Aa', 'Bb', 'Cc', 'Dd', 'Ee']) // in alphabet order, 5 a day by default
    expect((await getDaySet('kid1', new Date(2026, 11, 1))).words).not.toEqual(set.words) // the words subject is untouched
    const next = await approveNextSet('kid1', new Date(2026, 11, 2), 'abc')
    expect(next.words).toEqual(['Ff', 'Gg', 'Hh', 'Ii', 'Jj'])
    expect((await chooseNextSet('kid1', ['Zz', 'Qq'], new Date(), 'abc'))!.words).toEqual(['Zz', 'Qq'])
  })
  it('traced pairs count toward the next-set readiness (events are stored in capitals)', async () => {
    const set = await getDaySet('kid1', new Date(2026, 11, 1), 'abc')
    const { recordTracing } = await import('../progress/tracing')
    for (let i = 0; i < MASTERY_TARGET; i++) for (const w of set.words) await recordTracing('kid1', 'word', w, set.since + 1)
    expect((await getReadiness('kid1', 'abc')).ready).toBe(true)
  })
  it('reads as "A a" on screen', () => {
    expect(abcPairLabel('Mm')).toBe('M m')
    expect(itemLabel('abc', 'Bb')).toBe('B b')
    expect(itemLabel('words', 'APPLE')).toBe('apple')
  })
})
