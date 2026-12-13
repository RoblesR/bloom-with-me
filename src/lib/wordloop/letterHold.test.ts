import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LETTER_HOLD_MS, WordLoop, type WordLoopDeps } from './wordLoop'

const deps: WordLoopDeps = {
  fingerspellLetter: async () => {}, playWordSign: async () => {}, speak: async () => {},
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('a finished letter stays 3 seconds before the next letter', () => {
  it('the hold is 3 seconds', () => { expect(LETTER_HOLD_MS).toBe(3000) })

  it('the next letter only comes up after 3000 ms, and taps in between are ignored', async () => {
    const loop = new WordLoop('CAT', deps, { pauseMs: 0, letterHoldMs: LETTER_HOLD_MS })
    loop.letterTraced()
    expect(loop.state).toMatchObject({ index: 0, traced: 0, announcing: true }) // C stays, finished
    await vi.advanceTimersByTimeAsync(2999)
    expect(loop.state.index).toBe(0)
    loop.letterTraced() // ignored while holding
    await vi.advanceTimersByTimeAsync(1)
    expect(loop.state).toMatchObject({ index: 1, traced: 1, announcing: false })
    loop.letterTraced()
    await vi.advanceTimersByTimeAsync(3000)
    expect(loop.state).toMatchObject({ index: 2, traced: 2 })
  })

  it('the last letter does not wait: the word flow (praise, sign) starts right away', async () => {
    const seen: string[] = []
    const loop = new WordLoop('GO', deps, { pauseMs: 0, letterHoldMs: LETTER_HOLD_MS, onChange: (s) => seen.push(s.phase) })
    loop.letterTraced(); await vi.advanceTimersByTimeAsync(3000)
    loop.letterTraced() // last letter
    await vi.advanceTimersByTimeAsync(0)
    expect(loop.state.traced).toBe(2)
    expect(seen.some((p) => p === 'fingerspell')).toBe(true)
    await vi.advanceTimersByTimeAsync(5000)
    expect(loop.state.phase).toBe('done') // praise and sign are not delayed by the hold
  })

  it('"Trace again" (or leaving the word with Skip) during the hold cancels it: nothing advances afterwards', async () => {
    const loop = new WordLoop('CAT', deps, { pauseMs: 0, letterHoldMs: LETTER_HOLD_MS })
    loop.letterTraced()
    await vi.advanceTimersByTimeAsync(1000)
    loop.restart()
    await vi.advanceTimersByTimeAsync(5000)
    expect(loop.state).toMatchObject({ index: 0, traced: 0, announcing: false })
    loop.letterTraced(); loop.cancel() // Skip unmounts the lesson, which cancels
    await vi.advanceTimersByTimeAsync(5000)
    expect(loop.state.index).toBe(0)
  })

  it('with a spoken letter, the 3 seconds start after the letter is said', async () => {
    const loop = new WordLoop('CAT', { ...deps, speak: () => new Promise((r) => setTimeout(r, 500)) }, { pauseMs: 0, announceLetters: true, letterHoldMs: LETTER_HOLD_MS })
    loop.letterTraced()
    await vi.advanceTimersByTimeAsync(3400)
    expect(loop.state.index).toBe(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(loop.state.index).toBe(1)
  })
})
