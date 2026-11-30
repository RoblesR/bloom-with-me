import { describe, it, expect, beforeEach } from 'vitest'
import { addPhrase, listPhrases, rankPhrases, recordUse, deletePhrase, type SavedPhrase } from './phrases'
import { MemoryStore, setStore } from '../storage/store'

const DAY = 86_400_000
const ph = (id: string, uses: number, lastUsed: number | null, createdAt = 0): SavedPhrase => ({ id, text: id, uses, lastUsed, createdAt })

describe('rankPhrases', () => {
  const now = 100 * DAY
  it('puts the most-used first', () => {
    expect(rankPhrases([ph('a', 1, now - 30 * DAY), ph('b', 9, now - 30 * DAY)], now).map((p) => p.id)).toEqual(['b', 'a'])
  })
  it('lets a just-used phrase beat a slightly more used but stale one', () => {
    expect(rankPhrases([ph('stale', 4, now - 60 * DAY), ph('fresh', 3, now - 1000)], now)[0].id).toBe('fresh')
  })
  it('breaks ties by newest', () => {
    expect(rankPhrases([ph('old', 0, null, 1), ph('new', 0, null, 2)], now)[0].id).toBe('new')
  })
})

describe('phrase memory', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('seeds the example phrases', async () => {
    const list = await listPhrases()
    expect(list.map((p) => p.text)).toEqual(expect.arrayContaining(['Do you need to go to the restroom?', 'Are you thirsty?', 'Do you want some water?']))
  })
  it('saves typed phrases forever, dedupes, and counts uses', async () => {
    const p = await addPhrase('  Do you want   pizza? ')
    expect(p.text).toBe('Do you want pizza?')
    expect((await addPhrase('do you want pizza?')).id).toBe(p.id)
    await recordUse(p.id); await recordUse(p.id)
    const ranked = rankPhrases(await listPhrases())
    expect(ranked[0]).toMatchObject({ id: p.id, uses: 2 })
    await deletePhrase(p.id)
    expect((await listPhrases()).some((x) => x.id === p.id)).toBe(false)
  })
})
