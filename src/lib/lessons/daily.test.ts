import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { recordTracing } from '../progress/tracing'
import {
  DAILY_DEFAULT, DAILY_MAX, DAILY_MIN, FRUIT_WORDS, MASTERY_TARGET, approveNextSet, chooseNextSet, clampCount, countCompletions, dayKey, getDailyCount, getDaySet,
  getReadiness, includeInDaySet, isMastered, pickDailySet, poolWords, setDailyCount,
} from './daily'
import { addCustomWord, listCustomWords } from './customWords'
import { translate } from '../i18n/translations'
import { builtInDefinition } from '../cards/definitions'
import { MANIFEST } from '../sign/signSource'

beforeEach(() => setStore(new MemoryStore()))
const D1 = new Date(2026, 11, 9, 8, 0), D1b = new Date(2026, 11, 9, 20, 0), D2 = new Date(2026, 11, 10, 8, 0)

describe('fruit topic pool', () => {
  it('covers fruits A to Z with an English name, a Spanish name and a kid-friendly definition for each', () => {
    expect(FRUIT_WORDS[0]).toBe('APPLE')
    expect([...FRUIT_WORDS]).toEqual([...FRUIT_WORDS].sort())
    for (const w of FRUIT_WORDS) {
      expect(translate(w.toLowerCase(), 'es'), w).toBeTruthy()
      expect(builtInDefinition(w), w).toBeTruthy()
    }
    expect(translate('apple', 'es')).toBe('manzana')
  })
  it('ships no sign clips (none are in the library manifest); fruit signs only come from real recorded clips added by signers or families', () => {
    expect(MANIFEST.clips.filter((c) => FRUIT_WORDS.some((f) => c.gloss.toUpperCase() === f))).toEqual([])
  })
})

describe("the day's set", () => {
  it('defaults to 5 words, deterministic for the same day + child, different for another day or child', () => {
    const pool = poolWords()
    const a = pickDailySet(pool, DAILY_DEFAULT, '2026-12-09', 'kid1')
    expect(a).toHaveLength(5)
    expect(new Set(a).size).toBe(5)
    expect(pickDailySet(pool, 5, '2026-12-09', 'kid1')).toEqual(a)
    expect(pickDailySet(pool, 5, '2026-12-10', 'kid1')).not.toEqual(a)
    expect(pickDailySet(pool, 5, '2026-12-09', 'kid2')).not.toEqual(a)
    expect(a.every((w) => pool.includes(w))).toBe(true)
  })
  it('stays the same through the day (and on later days) until a grown-up approves the next set', async () => {
    const first = await getDaySet('kid1', D1)
    expect(first.words).toHaveLength(5)
    expect((await getDaySet('kid1', D1b)).words).toEqual(first.words)
    expect((await getDaySet('kid1', D2)).words).toEqual(first.words)
    expect(first.day).toBe(dayKey(D1))
  })
  it('a higher daily count adds words and keeps the ones already given', async () => {
    const five = (await getDaySet('kid1', D1)).words
    await setDailyCount(8)
    const eight = (await getDaySet('kid1', D1)).words
    expect(eight).toHaveLength(8)
    expect(eight.slice(0, 5)).toEqual(five)
  })
  it('words a teacher added are part of the pool and can be put into the set', async () => {
    await addCustomWord({ word: 'thank you', es: 'gracias' })
    expect(poolWords(await listCustomWords())).toContain('THANK YOU')
    const s = await includeInDaySet('kid1', 'THANK YOU', D1)
    expect(s.words[0]).toBe('THANK YOU')
    expect(s.words).toHaveLength(5)
  })
})

describe('the daily count setting', () => {
  it('starts at 5, goes up to a maximum, never below 5, and is saved', async () => {
    expect(await getDailyCount()).toBe(DAILY_DEFAULT)
    expect(await setDailyCount(7)).toBe(7)
    expect(await getDailyCount()).toBe(7)
    expect(await setDailyCount(2)).toBe(DAILY_MIN)
    expect(await setDailyCount(500)).toBe(DAILY_MAX)
    expect(clampCount('abc')).toBe(DAILY_DEFAULT)
    expect(clampCount(6.4)).toBe(6)
  })
})

describe('readiness (mastery) detection', () => {
  const words = ['APPLE', 'PEAR']
  it(`is mastered only when every word was traced ${MASTERY_TARGET} times since the set began`, () => {
    const ev = (value: string, timestamp: number) => ({ kind: 'word', value, timestamp })
    const old = [ev('APPLE', 1), ev('APPLE', 2), ev('APPLE', 3)] // before the set started: do not count
    const counts = countCompletions([...old, ev('APPLE', 100), ev('APPLE', 101), ev('PEAR', 102), { kind: 'letter', value: 'A', timestamp: 103 }], words, 50)
    expect(counts).toEqual({ APPLE: 2, PEAR: 1 })
    expect(isMastered(counts, words)).toBe(false)
    expect(isMastered({ APPLE: 3, PEAR: 2 }, words)).toBe(false)
    expect(isMastered({ APPLE: 3, PEAR: 5 }, words)).toBe(true)
    expect(isMastered({}, [])).toBe(false)
  })
  it('uses the saved tracing history across sessions, per child', async () => {
    const set = await getDaySet('kid1', D1)
    const t = D1.getTime() + 1000
    for (let r = 0; r < MASTERY_TARGET; r++) for (const w of set.words.slice(0, 4)) await recordTracing('kid1', 'word', w, t + r)
    expect((await getReadiness('kid1')).ready).toBe(false) // the 5th word is still missing
    for (let r = 0; r < MASTERY_TARGET; r++) await recordTracing('kid1', 'word', set.words[4], t + r)
    expect((await getReadiness('kid1')).ready).toBe(true)
    expect((await getReadiness('kid2')).ready).toBe(false)
  })
})

describe('approve / choose the next words', () => {
  async function master(id: string) {
    const set = await getDaySet(id, D1)
    for (let r = 0; r < MASTERY_TARGET; r++) for (const w of set.words) await recordTracing(id, 'word', w, D1.getTime() + 10 + r)
    return set
  }
  it('until approved, the child keeps the same set even when it is mastered', async () => {
    const set = await master('kid1')
    expect((await getReadiness('kid1')).ready).toBe(true)
    expect((await getDaySet('kid1', D2)).words).toEqual(set.words)
  })
  it('Approve gives the next 5 from the pool, none repeated from the mastered set; the notice then clears', async () => {
    const set = await master('kid1')
    const next = await approveNextSet('kid1', D2)
    expect(next.words).toHaveLength(5)
    expect(next.words.some((w) => set.words.includes(w))).toBe(false)
    expect((await getDaySet('kid1', D2)).words).toEqual(next.words)
    expect((await getReadiness('kid1')).ready).toBe(false)
  })
  it('Choose lets the teacher pick the words (at most the daily count, only pool words)', async () => {
    await master('kid1')
    const next = await chooseNextSet('kid1', ['MANGO', 'KIWI', 'NOT A FRUIT'], D2)
    expect(next?.words).toEqual(['MANGO', 'KIWI'])
    expect((await getDaySet('kid1', D2)).words).toEqual(['MANGO', 'KIWI'])
    expect(await chooseNextSet('kid1', ['nothing'], D2)).toBeNull()
  })
})
