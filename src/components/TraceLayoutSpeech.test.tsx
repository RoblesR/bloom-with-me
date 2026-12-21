import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { wordAnimationKeys } from './CelebrationAnimation'
import { MemoryStore, setStore } from '../lib/storage/store'
import { saveCardAnimation } from '../lib/board/cardMedia'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import type { SignSource } from '../lib/sign/signSource'
import { traceLetter } from '../test/traceLetter'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))
const source: SignSource = { id: 'test', resolve: async () => null, list: async () => [] }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const creator = { id: 'r', email: 'sr.rich52@gmail.com', createdAt: 1 } as SessionValue['parent']

beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore())
  URL.createObjectURL = vi.fn(() => 'blob:anim')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

function mount(word: string, speak: (t: string) => void, session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><WordLoopView word={word} source={source} pauseMs={0} speak={speak} languages={() => ['en']} announceLetters={false} /></SessionContext.Provider></MemoryRouter>)
}
async function traceAll(word: string) {
  for (const l of word) {
    const btn = screen.queryByRole('button', { name: `trace ${l}` })
    if (btn) await traceLetter(l)
  }
}

describe('homework celebration after the whole word is traced', () => {
  for (const word of ['APPLE', 'DOG']) {
    it(`${word}: celebration starts automatically (no tap) inside the word card, not on document.body, with the neon word, and says the word once`, async () => {
      await saveCardAnimation(wordAnimationKeys(word)[0], new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
      const speak = vi.fn()
      mount(word, speak)
      await tick(0)
      await traceAll(word)
      for (let i = 0; i < 60 && !screen.queryByTestId('card-celebration-incard'); i++) await tick(100)
      const dance = screen.getByTestId('card-celebration-incard')
      expect(dance.parentElement).not.toBe(document.body)
      expect(document.querySelector('.word-card')!.contains(dance)).toBe(true)
      expect(screen.getByTestId('sign-stage').contains(dance)).toBe(false)
      expect(document.querySelector('.celebration-overlay')).toBeNull()
      expect(dance.querySelector('[data-testid="celebration-video"]')).not.toBeNull()
      expect(Array.from(screen.getByTestId('neon-word').querySelectorAll('.neon-letter')).map((e) => e.textContent).join('')).toBe(word)
      expect(speak.mock.calls.filter((c) => c[0] === word).length).toBe(1)
    })
  }
})

describe('tracing screen layout: grown-up controls outside .wordloop', () => {
  it('the lock/picture/animation/definition block is a sibling after .wordloop, so it cannot shrink the tracing area', async () => {
    mount('APPLE', vi.fn(), { parent: creator, isAdmin: true })
    await tick(0)
    for (let i = 0; i < 20 && !screen.queryByTestId('below-trace-controls'); i++) await tick(50)
    const zone = screen.getByTestId('below-trace-controls')
    const loop = document.querySelector('.wordloop')!
    expect(loop.contains(zone)).toBe(false)
    expect(loop.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(loop.querySelector('.trace-section')).not.toBeNull()
  })
  it('kids: no controls block is rendered at all', async () => {
    mount('APPLE', vi.fn())
    await tick(0)
    expect(screen.queryByTestId('below-trace-controls')).toBeNull()
  })
})
