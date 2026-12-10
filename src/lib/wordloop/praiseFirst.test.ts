import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WordLoop, type WordLoopDeps } from './wordLoop'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function run(praiseFirst: boolean, wordSign: 'clip' | 'missing') {
  const log: string[] = []
  const step = (name: string) => new Promise<void>((r) => { log.push(name); setTimeout(r, 50) })
  const deps: WordLoopDeps = {
    fingerspellLetter: (l) => step(`fingerspell:${l}`),
    playWordSign: (w) => step(wordSign === 'clip' ? `sign:${w}` : `sign-coming-soon:${w}`),
    speak: (t) => step(`speak:${t}`),
  }
  const done = vi.fn()
  const loop = new WordLoop('PEAR', deps, {
    pauseMs: 0, praiseFirst, languages: () => ['en', 'es'], activeLanguage: () => 'en', onComplete: done, announceLetters: false,
    texts: { letter: (l) => l, praise: (w, lang) => (lang === 'es' ? 'Muy bien, pera' : `You spelled ${w.toLowerCase()}`), say: (w, lang) => (lang === 'es' ? 'Pera' : 'Pear') },
  })
  for (let i = 0; i < 4; i++) loop.letterTraced()
  return { log, done, loop }
}

describe('the daily-set word sequence', () => {
  it('celebration first (English then Spanish), then the signer fingerspells and signs, then the word is said, then done', async () => {
    const { log, done } = run(true, 'clip')
    await vi.runAllTimersAsync()
    expect(log).toEqual(['speak:You spelled pear', 'speak:Muy bien, pera', 'fingerspell:P', 'fingerspell:E', 'fingerspell:A', 'fingerspell:R', 'sign:PEAR', 'speak:Pear', 'speak:Pera'])
    expect(done).toHaveBeenCalledOnce()
  })
  it('a word with no signer clip still finishes the sequence (the sign step just shows "coming soon") so the lesson can move on', async () => {
    const { log, done, loop } = run(true, 'missing')
    await vi.runAllTimersAsync()
    expect(log).toContain('sign-coming-soon:PEAR')
    expect(loop.state.phase).toBe('done')
    expect(done).toHaveBeenCalledOnce()
  })
  it('the normal screens keep their old order (fingerspell, then praise)', async () => {
    const { log } = run(false, 'clip')
    await vi.runAllTimersAsync()
    expect(log.slice(0, 6)).toEqual(['fingerspell:P', 'fingerspell:E', 'fingerspell:A', 'fingerspell:R', 'speak:You spelled pear', 'speak:Muy bien, pera'])
  })
})
