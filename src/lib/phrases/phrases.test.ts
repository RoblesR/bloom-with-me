import { describe, it, expect, beforeEach } from 'vitest'
import { addPhrase, listPhrases, rankPhrases, recordUse, deletePhrase, updatePhrase, undoDeletePhrase, resetSeedPhrases, isSeedPhrase, type SavedPhrase } from './phrases'
import { MemoryStore, setStore, getStore } from '../storage/store'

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
  it('a new board starts with no sentence-style starter phrases (cards live in the I want / I feel sections)', async () => {
    expect(await listPhrases()).toEqual([])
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


describe('edit, delete with undo, and reset starter phrases', () => {
  beforeEach(() => setStore(new MemoryStore()))

  it('rewrites text but keeps the same id so sync updates the same row', async () => {
    const p = await addPhrase('do you want to go to wendys')
    const edited = await updatePhrase(p.id, "Do you want to go to Wendy's?")
    expect(edited?.id).toBe(p.id)
    expect(edited?.text).toBe("Do you want to go to Wendy's?")
    expect((await listPhrases()).find((x) => x.id === p.id)?.text).toBe("Do you want to go to Wendy's?")
  })

  it('deletes a phrase and restores it with undo', async () => {
    const p = await addPhrase('Oops typo')
    await deletePhrase(p.id)
    expect((await listPhrases()).some((x) => x.id === p.id)).toBe(false)
    const back = await undoDeletePhrase()
    expect(back?.id).toBe(p.id)
    expect((await listPhrases()).some((x) => x.id === p.id)).toBe(true)
  })

  it('resetting starter phrases never brings the old sentence-style cards back', async () => {
    await addPhrase('Hello there friend')
    await resetSeedPhrases()
    expect((await listPhrases()).map((p) => p.text)).toEqual(['Hello there friend'])
  })

  it('prunes the old duplicate sentence starter cards once, keeping grown-up custom phrases and reworded starters', async () => {
    const row = (id: string, text: string, seedOf?: string): SavedPhrase => ({ id, text, uses: 0, lastUsed: null, createdAt: 1, ...(seedOf ? { seedOf } : {}) })
    await getStore().set('phrases', [
      row('a', 'Time for school.', 'Time for school.'),
      row('b', 'Does something hurt?', 'Does something hurt?'),
      row('c', "Do you want to go to Wienerschnitzel?"),
      row('d', 'Are you sleepy?', 'Are you sleepy?'),
      row('e', 'Grandma is coming over'),
      row('f', 'School starts at nine', 'Time for school.'),
    ])
    expect((await listPhrases()).map((p) => p.text).sort()).toEqual(['Grandma is coming over', 'School starts at nine'])
    // only once: a grown-up who later adds the old sentence back keeps it
    await addPhrase('Time for school.')
    expect((await listPhrases()).some((p) => p.text === 'Time for school.')).toBe(true)
  })
})
