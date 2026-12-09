import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore, getStore } from '../storage/store'
import { dedupePhrases, findDuplicatePhrase, listPhrases, phraseMatchKey, type SavedPhrase } from './phrases'

const p = (id: string, text: string, createdAt: number, seedOf?: string): SavedPhrase => ({ id, text, uses: 0, lastUsed: null, createdAt, ...(seedOf ? { seedOf } : {}) })
beforeEach(() => setStore(new MemoryStore()))

describe('duplicate cards', () => {
  it('matches ignoring case, punctuation and extra spaces', () => {
    expect(phraseMatchKey("Do you want to go to McDonald's?")).toBe(phraseMatchKey('do you  want to go to mcdonalds'))
    expect(phraseMatchKey('Do you want to go to Burger King?')).not.toBe(phraseMatchKey("Do you want to go to McDonald's?"))
  })
  it('removes the duplicate McDonald\'s card, keeps the starter one and the Burger King card and other custom cards', () => {
    const list = [
      p('a', "Do you want to go to McDonald's?", 1, "Do you want to go to McDonald's or Burger King?"),
      p('b', 'Do you want to go to McDonald\u2019s', 5),
      p('c', 'Do you want to go to Burger King?', 6),
      p('d', 'I need to use the restroom', 7),
    ]
    const out = dedupePhrases(list)
    expect(out.map((x) => x.id)).toEqual(['a', 'c', 'd'])
  })
  it('listPhrases cleans saved duplicates on load and saves the result', async () => {
    await getStore().set('phrases', [p('a', "Do you want to go to McDonald's?", 1, 'seed'), p('b', "Do you want to go to McDonald's", 5), p('c', 'Custom card', 6)])
    const list = await listPhrases()
    expect(list.filter((x) => /mcdonald/i.test(x.text))).toHaveLength(1)
    expect(list.some((x) => x.text === 'Custom card')).toBe(true)
    expect((await getStore().get<SavedPhrase[]>('phrases'))!.filter((x) => /mcdonald/i.test(x.text))).toHaveLength(1)
  })
  it('findDuplicatePhrase finds an existing card by loose match', async () => {
    await getStore().set('phrases', [p('a', "Do you want to go to McDonald's?", 1)])
    expect((await findDuplicatePhrase('DO YOU WANT TO GO TO MCDONALDS'))?.id).toBe('a')
    expect(await findDuplicatePhrase('Something new')).toBeNull()
  })
})
