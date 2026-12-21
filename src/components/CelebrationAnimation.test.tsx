import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { CelebrationAnimation, wordAnimationKeys } from './CelebrationAnimation'
import { MemoryStore, setStore } from '../lib/storage/store'
import { saveCardAnimation, setCardLocked } from '../lib/board/cardMedia'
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
const speak = (_t: string, _r: number, onEnd: () => void) => { onEnd() }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

function reducedMotion(on: boolean) {
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('prefers-reduced-motion'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
}
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore()); reducedMotion(false)
  URL.createObjectURL = vi.fn(() => 'blob:anim')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const gif = () => new Blob([new Uint8Array(50)], { type: 'image/gif' })

async function mount(session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><WordLoopView word="APPLE" source={source} pauseMs={0} speak={speak} languages={() => ['en']} announceLetters={false} /></SessionContext.Provider></MemoryRouter>)
  await tick(0)
}

describe('celebration animation after tracing', () => {
  it('shows the still by default; tracing a single letter does not start the celebration (tracing stays clear)', async () => {
    await saveCardAnimation(wordAnimationKeys('APPLE')[0], gif())
    await mount()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'trace A' })); await vi.advanceTimersByTimeAsync(0) })
    await tick(0)
    expect(screen.queryByTestId('card-celebration-incard')).toBeNull()
  })
  it('when the whole word has been traced, the celebration dances inside the word card, with the animation and the neon word, never over the signer', async () => {
    await saveCardAnimation(wordAnimationKeys('APPLE')[0], gif())
    await mount()
    for (const l of 'APPLE') await traceLetter(l)
    for (let i = 0; i < 150 && !screen.queryByTestId('card-celebration-incard'); i++) await tick(100)
    const dance = screen.getByTestId('card-celebration-incard')
    const card = document.querySelector('.word-card')!
    expect(card.contains(dance)).toBe(true)
    expect(dance.closest('[data-testid="flip-card"]')).not.toBeNull()
    expect(document.querySelector('.sign-panel')!.contains(dance)).toBe(false)
    expect(document.querySelector('.celebration-overlay')).toBeNull()
    expect(dance.querySelector('.celebration-media')).not.toBeNull()
    const neon = screen.getByTestId('neon-word')
    expect(dance.querySelector('.celebration-media')!.compareDocumentPosition(neon) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('cards without an animation just show the still', async () => {
    await mount()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'trace A' })); await vi.advanceTimersByTimeAsync(0) })
    await tick(0)
    expect(screen.queryByTestId('card-celebration')).toBeNull()
    expect(screen.getByTestId('word-card-art')).toBeInTheDocument()
  })
  it('prefers-reduced-motion: never plays', async () => {
    await saveCardAnimation(wordAnimationKeys('APPLE')[0], gif())
    reducedMotion(true)
    render(<CelebrationAnimation keys={['word-apple']} play />)
    await tick(0)
    expect(screen.queryByTestId('card-celebration')).toBeNull()
  })
})

describe('grown-up animation controls on the homework word card', () => {
  const adult = { id: 'u1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
  it('grown-ups see Add celebration animation next to the card; kids do not', async () => {
    await mount({ parent: adult })
    expect(screen.getByRole('button', { name: 'Add celebration animation' })).toBeInTheDocument()
    cleanup()
    await mount()
    expect(screen.queryByRole('button', { name: 'Add celebration animation' })).toBeNull()
  })
  it('tapping it asks the grown-up question first', async () => {
    await mount({ parent: adult })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add celebration animation' })); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByText(/multiply|×/i)).toBeInTheDocument()
  })
  it('a locked picture hides the animation controls', async () => {
    await setCardLocked(wordAnimationKeys('APPLE')[0], true)
    await mount({ parent: adult })
    await tick(0)
    expect(screen.queryByRole('button', { name: /celebration animation/i })).toBeNull()
    expect(screen.getByTestId('word-animation-locked')).toBeInTheDocument()
  })
})
