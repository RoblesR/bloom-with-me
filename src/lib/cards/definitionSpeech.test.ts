import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOUNDARY_WAIT_MS, NO_START_GRACE_MS, readDefinitionAloud, tokenizeDefinition, wordIndexForBoundary } from './definitionSpeech'

type U = {
  text: string
  onstart?: () => void
  onboundary?: (e: { name?: string; charIndex: number }) => void
  onend?: () => void
  onerror?: (e?: unknown) => void
}
let spoken: U[] = []
let cancels = 0
function installSpeech() {
  spoken = []; cancels = 0
  class SU { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; constructor(t: string) { this.text = t } }
  vi.stubGlobal('SpeechSynthesisUtterance', SU)
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }],
    speak: (u: U) => { spoken.push(u) }, cancel: () => { cancels++ }, addEventListener() {}, removeEventListener() {},
  } })
}
beforeEach(() => { vi.useFakeTimers(); installSpeech() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete (window as unknown as Record<string, unknown>).speechSynthesis })

const CAT = 'A furry pet that purrs and says meow.'
const CAT_WORDS = ['A', 'furry', 'pet', 'that', 'purrs', 'and', 'says', 'meow.']
const at = (w: string, from = 0) => CAT.indexOf(w, from)
const boundary = (u: U, charIndex: number, name = 'word') => u.onboundary?.({ name, charIndex })

/** Records every highlight change. */
function recorder() {
  const seen: (number | null)[] = []
  return { seen, onWord: (i: number | null) => { seen.push(i) } }
}
const lit = (seen: (number | null)[]) => seen.filter((x): x is number => x !== null)
function expectForwardOnly(seen: (number | null)[]) {
  const l = lit(seen)
  for (let k = 1; k < l.length; k++) expect(l[k]).toBeGreaterThan(l[k - 1])
}

describe('boundary charIndex mapping', () => {
  it('maps each word start to its own index', () => {
    const toks = tokenizeDefinition(CAT)
    CAT_WORDS.forEach((w, i) => expect(wordIndexForBoundary(CAT, toks, CAT.indexOf(w === 'A' ? 'A ' : ' ' + w) + (w === 'A' ? 0 : 1))).toBe(i))
  })
  it('a boundary on the blank space before a word lights the word that follows (Chrome space events)', () => {
    const toks = tokenizeDefinition(CAT)
    expect(wordIndexForBoundary(CAT, toks, at('furry') - 1)).toBe(1)
    expect(wordIndexForBoundary(CAT, toks, at('purrs') - 1)).toBe(4)
  })
  it('end-of-string and invalid offsets', () => {
    const toks = tokenizeDefinition(CAT)
    expect(wordIndexForBoundary(CAT, toks, CAT.length)).toBe(CAT_WORDS.length - 1)
    expect(wordIndexForBoundary(CAT, toks, Number.NaN)).toBeNull()
  })
})

describe('read-aloud word highlight', () => {
  it('word events: every word lights up in order 0 -> N-1', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    let from = 0
    for (const w of CAT_WORDS) {
      const i = CAT.indexOf(w, from); from = i + w.length
      boundary(u, i)
      vi.advanceTimersByTime(300)
    }
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    u.onend?.()
    expect(r.seen.at(-1)).toBeNull()
  })

  it('Chrome space-before-word events still light every word in order, never backwards', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    boundary(u, 0)
    for (let i = 1; i < CAT_WORDS.length; i++) {
      const start = CAT.indexOf(' ' + CAT_WORDS[i]) + 1
      boundary(u, start - 1) // the space
      boundary(u, start)
      vi.advanceTimersByTime(250)
    }
    boundary(u, CAT.length)
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expectForwardOnly(r.seen)
  })

  it('out-of-order / decreasing boundary charIndex never moves the highlight backwards', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    boundary(u, at('furry'))      // 1
    boundary(u, at('purrs'))      // 4
    boundary(u, at('pet'))        // 2 -> backwards, ignored
    boundary(u, 0)                // 0 -> backwards, ignored
    boundary(u, at('and'))        // 5
    boundary(u, at('that'))       // 3 -> backwards, ignored
    boundary(u, at('says'))       // 6
    boundary(u, at('meow'))       // 7
    expect(lit(r.seen)).toEqual([0, 1, 4, 5, 6, 7])
    expectForwardOnly(r.seen)
  })

  it('when boundary events arrive, the fallback timer never fights them or pulls the highlight back', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    // Boundaries arrive slowly (after the fallback would have started) and jump ahead.
    vi.advanceTimersByTime(BOUNDARY_WAIT_MS + 50)
    boundary(u, at('that')) // 3
    const after = r.seen.length
    // Let a long time pass with steady boundary events: the timer must not add its own steps.
    for (const [w, ms] of [['purrs', 500], ['and', 500], ['says', 500]] as const) {
      vi.advanceTimersByTime(ms)
      boundary(u, at(w))
    }
    expect(lit(r.seen.slice(after - 1))).toEqual([3, 4, 5, 6])
    expectForwardOnly(r.seen)
  })

  it('fallback that already ran ahead is not pulled back by a later boundary event', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    vi.advanceTimersByTime(BOUNDARY_WAIT_MS + 1500) // no boundary yet: timer walks ahead
    const ahead = lit(r.seen).at(-1)!
    expect(ahead).toBeGreaterThan(1)
    boundary(u, at('furry')) // late boundary for word 1
    expect(lit(r.seen).at(-1)).toBe(ahead)
    expectForwardOnly(r.seen)
  })

  it('no boundary events: the fallback lights every word in order 0 -> N-1 and stops on end', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    expect(lit(r.seen)).toEqual([0])
    vi.advanceTimersByTime(20000)
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    u.onend?.()
    expect(r.seen.at(-1)).toBeNull()
    const n = r.seen.length
    vi.advanceTimersByTime(20000)
    expect(r.seen.length).toBe(n)
  })

  it('no boundary events and no onstart: the fallback still lights every word in order', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    vi.advanceTimersByTime(NO_START_GRACE_MS + BOUNDARY_WAIT_MS + 20000)
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  it('a late onstart after the fallback began does not restart it from word 0', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    vi.advanceTimersByTime(NO_START_GRACE_MS + BOUNDARY_WAIT_MS + 1200)
    const before = lit(r.seen).at(-1)!
    expect(before).toBeGreaterThan(0)
    u.onstart?.()
    vi.advanceTimersByTime(20000)
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expectForwardOnly(r.seen)
  })

  it('boundary events that stop part-way: the timer carries on forward through the remaining words', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    boundary(u, 0)
    boundary(u, at('furry'))
    vi.advanceTimersByTime(20000)
    expect(lit(r.seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  it('starting a new read cancels the old one: old timers and late old events are ignored', () => {
    const a = recorder()
    const first = readDefinitionAloud(CAT, a.onWord)
    const u1 = spoken[0]
    u1.onstart?.()
    vi.advanceTimersByTime(BOUNDARY_WAIT_MS + 600)
    const b = recorder()
    readDefinitionAloud(CAT, b.onWord)
    expect(cancels).toBeGreaterThan(0)
    const aCount = a.seen.length
    // Late events from the cancelled utterance, and time passing for its timers.
    boundary(u1, at('meow'))
    u1.onend?.()
    const u2 = spoken[1]
    u2.onstart?.()
    boundary(u2, at('pet'))
    vi.advanceTimersByTime(300)
    expect(a.seen.length).toBe(aCount)
    expect(lit(b.seen)).toEqual([0, 2])
    first.cancel() // cancelling the old handle must not stop the new read
    boundary(u2, at('says'))
    expect(lit(b.seen)).toEqual([0, 2, 6])
  })

  it('cancel (flip back) clears timers and ignores later events', () => {
    const r = recorder()
    const h = readDefinitionAloud(CAT, r.onWord)
    const u = spoken[0]
    u.onstart?.()
    h.cancel()
    const n = r.seen.length
    vi.advanceTimersByTime(20000)
    boundary(u, at('purrs'))
    u.onend?.()
    expect(r.seen.length).toBe(n)
    expect(cancels).toBeGreaterThan(0)
  })

  it('a failed voice retries once; the failed utterance cannot move the highlight afterwards', () => {
    const r = recorder()
    readDefinitionAloud(CAT, r.onWord)
    const u1 = spoken[0]
    u1.onerror?.({ error: 'synthesis-failed' })
    expect(spoken.length).toBe(2)
    const u2 = spoken[1]
    u2.onstart?.()
    boundary(u1, at('meow'))
    boundary(u2, at('pet'))
    expect(lit(r.seen)).toEqual([0, 2])
  })
})
