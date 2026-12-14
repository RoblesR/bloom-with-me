import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Trace, TRACE_WORDS, nextTraceWord } from './Trace'
import { Layout } from '../components/Layout'
import { MemoryStore, setStore } from '../lib/storage/store'
import { chooseNextSet } from '../lib/lessons/daily'
import { finishLetterSign } from '../test/traceLetter'

vi.mock('../components/WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))

const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore())
  localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

async function mountTrace(word: string) {
  render(<MemoryRouter initialEntries={[`/trace?word=${word}`]}><Layout nav={[]}><Trace /></Layout></MemoryRouter>)
  await tick(0)
}
async function traceCurrentWord() {
  for (let i = 0; i < 30; i++) {
    const b = screen.queryByRole('button', { name: /^trace [A-Za-z]$/ })
    if (!b) break
    await act(async () => { fireEvent.click(b); await vi.advanceTimersByTimeAsync(0) })
    await finishLetterSign() // that letter's sign plays right after its trace
  }
}
const shownWord = () => screen.getByRole('article').getAttribute('aria-label')
const until = async (cond: () => boolean, maxMs = 90000) => { for (let t = 0; t < maxMs && !cond(); t += 500) await tick(500) }

describe('Trace screen: auto-advance to the next word', () => {
  it('after the word is traced, spelled, praised and signed (no signer clip here) it moves to the next word with NO tap', async () => {
    await chooseNextSet(null, ['BANANA', 'KIWI', 'PEAR', 'PLUM', 'LIME'])
    await mountTrace('BANANA')
    expect(shownWord()).toBe('Word BANANA')
    await traceCurrentWord()
    expect(shownWord()).toBe('Word BANANA') // still on the word while spelling, praise and the signer run
    await until(() => shownWord() !== 'Word BANANA')
    expect(shownWord()).toBe('Word KIWI')
    expect(screen.getByRole('button', { name: 'trace K' })).toBeInTheDocument()
  })

  it('a word from the picker list advances to the next picker word', async () => {
    await mountTrace('APPLE')
    await traceCurrentWord()
    await until(() => shownWord() !== 'Word APPLE')
    expect(shownWord()).toBe(`Word ${TRACE_WORDS[1]}`)
  })

  it('the last word, or a custom word, has no next word: it stays on its finished screen', async () => {
    await mountTrace('PLAY')
    await traceCurrentWord()
    await until(() => !!screen.queryByTestId('word-complete'))
    await tick(10000)
    expect(shownWord()).toBe('Word PLAY')
    expect(screen.getByTestId('word-complete')).toBeInTheDocument()
  })

  it('Skip is always there and moves on at once', async () => {
    await mountTrace('APPLE')
    await act(async () => { fireEvent.click(screen.getByTestId('skip-next')); await vi.advanceTimersByTimeAsync(0) })
    expect(shownWord()).toBe(`Word ${TRACE_WORDS[1]}`)
  })
})

describe('nextTraceWord', () => {
  it('follows the day set, then the picker list, else nothing', () => {
    expect(nextTraceWord('BANANA', ['KIWI', 'BANANA', 'PEAR'])).toBe('PEAR')
    expect(nextTraceWord('PEAR', ['KIWI', 'BANANA', 'PEAR'])).toBeNull()
    expect(nextTraceWord('APPLE', [])).toBe('WATER')
    expect(nextTraceWord('MANGO', ['KIWI'])).toBeNull()
  })
})
