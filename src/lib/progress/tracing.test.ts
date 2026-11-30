import { describe, it, expect, beforeEach } from 'vitest'
import { listTracing, recordTracing, summarizeTracing } from './tracing'
import { MemoryStore, setStore } from '../storage/store'

beforeEach(() => setStore(new MemoryStore()))

describe('tracing progress', () => {
  it('records append-only events per child and summarizes', async () => {
    await recordTracing('c1', 'letter', 'a', 1)
    await recordTracing('c1', 'word', 'apple', 2)
    await recordTracing('c1', 'word', 'APPLE', 3)
    await recordTracing('c2', 'word', 'dog', 4)
    expect((await listTracing('c1')).map((e) => e.value)).toEqual(['A', 'APPLE', 'APPLE'])
    const s = summarizeTracing(await listTracing())
    expect(s.find((x) => x.childId === 'c1')).toMatchObject({ letters: 1, words: 2, distinctWords: ['APPLE'], lastAt: 3 })
    expect(s.find((x) => x.childId === 'c2')?.words).toBe(1)
  })
})
