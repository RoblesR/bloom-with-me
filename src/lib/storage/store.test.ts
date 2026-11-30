import { describe, it, expect } from 'vitest'
import { MemoryStore, IndexedDBStore } from './store'

describe.each([['memory', () => new MemoryStore()], ['indexeddb', () => new IndexedDBStore()]])('%s store', (_n, make) => {
  it('round-trips values and lists keys by prefix', async () => {
    const s = make()
    await s.set('a:1', { x: 1 })
    await s.set('b:1', 2)
    expect(await s.get('a:1')).toEqual({ x: 1 })
    expect(await s.keys('a:')).toEqual(['a:1'])
    await s.del('a:1')
    expect(await s.get('a:1')).toBeUndefined()
  })
})
