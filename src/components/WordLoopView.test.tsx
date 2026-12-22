import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { LETTER_CARD_MS } from '../lib/sign/steps'
import { WORD_MISSING_HOLD_MS } from '../lib/wordloop/useWordLoop'
import type { SignSource } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { traceLetter, finishLetterSign, traceWordLetters, finishWordFingerspelling } from '../test/traceLetter'

// Tracing itself is covered by the tracer tests; here a button stands in for "letter traced".
vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))

const clip = (gloss: string, extra: Partial<SignClip> = {}): SignClip => ({ gloss, videoUrl: `https://cdn.example/${gloss}.mp4`, signer: 'Maria', license: 'Bloom talent release v1', source: 'test', verified: true, kind: 'fingerspell', ...extra })
/** Verified letter clips for A and P only; L and E are missing; an UNVERIFIED APPLE word clip (must be refused). */
const source: SignSource = {
  id: 'test',
  resolve: async (g) => ({ 'FS-A': clip('FS-A'), 'FS-P': clip('FS-P'), APPLE: clip('APPLE', { kind: 'word', verified: false }), DOG: clip('DOG', { kind: 'word' }) } as Record<string, SignClip>)[g] ?? null,
  list: async () => [],
}

let spoken: string[] = []
let pendingSpeech: (() => void) | null = null
const speak = (text: string, _rate: number, onEnd: () => void) => { spoken.push(text); pendingSpeech = onEnd }
const finishSpeech = async () => { await act(async () => { const f = pendingSpeech; pendingSpeech = null; f?.() ; await vi.advanceTimersByTimeAsync(0) }) }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const stage = () => screen.getByTestId('sign-stage')
const current = () => document.querySelector('.word-progress [aria-current="true"]')?.textContent ?? null

beforeEach(() => {
    vi.useFakeTimers(); spoken = []; pendingSpeech = null; localStorage.clear()
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false }))
  })
afterEach(() => { cleanup(); vi.useRealTimers() })

async function mount(word: string, extra: { speed?: number; onComplete?: (w: string, r: number) => void; onNext?: () => void } = {}) {
  render(<MemoryRouter><Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={speak} speed={extra.speed ?? 1} onComplete={extra.onComplete} onNext={extra.onNext} languages={() => ['en']} announceLetters={false} /></Layout></MemoryRouter>)
  await tick(0)
}
async function traceWord(letters: string) {
  for (const l of letters) {
    expect(stage()).not.toContainElement(document.querySelector('video')) // no sign while a letter is being traced
    expect(spoken).toEqual([])
    await traceLetter(l) // tracing the letter, then its sign plays and finishes
  }
}

describe('WordLoopView (real sign panel)', () => {
  it('APPLE with missing clips: each letter sign right after that letter is traced: A(clip) P(clip) P(clip) L(card) E(card); then praise, "sign clip needed", "Apple"', async () => {
    const done = vi.fn()
    const next = vi.fn()
    await mount('APPLE', { onComplete: done, onNext: next })
    const seen: string[] = []
    const trace = async (l: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: `trace ${l}` })); await vi.advanceTimersByTimeAsync(0) }); await tick(0) }
    // A, P, P: verified letter clips play right after that letter is traced, and each waits for its "ended" event
    for (const l of ['A', 'P', 'P']) {      expect(stage()).not.toContainElement(document.querySelector('video')) // nothing plays before the trace is finished
      await trace(l)
      const v = screen.getByTestId('letter-clip') as HTMLVideoElement
      expect(v.getAttribute('src')).toContain(`FS-${l}`)
      expect(current()).toBe(l)
      await tick(5000) // no ended event yet: still on this letter (under the timeout)
      expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain(`FS-${l}`)
      seen.push(`clip ${l}`)
      await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
      await finishLetterSign()
    }
    // L, E: no clip -> labeled letter card right after that letter is traced
    for (const l of ['L', 'E']) {
      await trace(l)
      expect(stage()).toHaveTextContent('letter clip needed')
      expect(screen.getByRole('img', { name: `Fingerspell letter ${l}. Letter clip needed.` })).toBeInTheDocument()
      expect(current()).toBe(l)
      seen.push(`card ${l}`)
      await finishLetterSign()
    }
    await finishWordFingerspelling('APPLE') // then the avatar fingerspells the whole word, A-P-P-L-E
    expect(spoken).toEqual(['You just spelled apple, great job!'])
    expect(screen.queryByTestId('word-missing')).toBeNull() // the sign waits for praise to finish
    await finishSpeech()
    // the APPLE clip is unverified, so it is refused: "sign clip needed"
    expect(screen.getByTestId('word-missing')).toHaveTextContent('sign clip needed')
    // gentle fallback, and no admin link for a kid
    expect(screen.getByTestId('sign-coming-soon')).toHaveTextContent('Sign video coming soon')
    // the avatar's still picture stands in, with a gentle label (nothing pretends to sign)
    expect(screen.getByTestId('avatar-soon').querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^\/avatars\/.+\.webp$/))
    expect(screen.getByTestId('avatar-soon-label')).toHaveTextContent('Sign coming soon')
    expect(screen.getByTestId('word-missing').querySelector('video')).toBeNull()
    expect(screen.queryByRole('link', { name: /add a recorded clip/i })).toBeNull()
    expect(spoken).toEqual(['You just spelled apple, great job!'])
    await tick(WORD_MISSING_HOLD_MS)
    expect(spoken).toEqual(['You just spelled apple, great job!', 'Apple'])
    expect(done).not.toHaveBeenCalled()
    await finishSpeech()
    expect(done).toHaveBeenCalledWith('APPLE', 1)
    expect(seen).toEqual(['clip A', 'clip P', 'clip P', 'card L', 'card E'])
    expect(document.querySelector('.wordloop')).toHaveAttribute('data-phase', 'done')
    // completion screen: praise text, watch again, and a big Next word that is the only way on
    expect(screen.getByTestId('word-complete')).toHaveTextContent('Great job, you just spelled apple!')
    expect(screen.getByRole('button', { name: /watch the sign again/i })).toBeInTheDocument()
    expect(next).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /next word/i }), { detail: 0 })
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('DOG: a verified word clip plays after praise and waits for "ended" before the word is spoken', async () => {
    await mount('DOG')
    await traceWord('DOG')
    await tick(3 * (LETTER_CARD_MS + 300))
    expect(spoken).toEqual(['You just spelled dog, great job!'])
    await finishSpeech()
    const v = screen.getByTestId('word-clip')
    expect(v.getAttribute('src')).toContain('DOG.mp4')
    await tick(2000)
    expect(spoken).toHaveLength(1)
    await act(async () => { fireEvent.ended(v); await vi.advanceTimersByTimeAsync(0) })
    // the signer gets a ~2s hold after the clip ends before anything advances
    await tick(1500)
    expect(spoken).toHaveLength(1)
    await tick(800)
    expect(spoken).toEqual(['You just spelled dog, great job!', 'Dog'])
  })

  it('slow mode: letter cards are held twice as long and clips play at 0.5x', async () => {
    await mount('PE', { speed: 0.5 })
    await traceLetter('P', { finishSign: false }) // P's sign plays right after P is traced
    expect((screen.getByTestId('letter-clip') as HTMLVideoElement).playbackRate).toBe(0.5)
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(600) })
    expect(current()).toBe('E') // next letter to trace
    await traceLetter('E', { finishSign: false }) // E's letter card (no clip) shows right after E is traced
    expect(stage()).toHaveTextContent('letter clip needed')
    await tick(2 * LETTER_CARD_MS - 100) // twice as long at 0.5x: not done yet
    expect(spoken).toEqual([])
    await tick(400)
    await finishWordFingerspelling('PE') // then the whole word is fingerspelled
    expect(spoken).toEqual(['You just spelled pe, great job!'])
  })

  it('Replay reruns fingerspelling -> praise -> sign -> word, without re-tracing', async () => {
    const done = vi.fn()
    await mount('DOG', { onComplete: done })
    const replay = screen.getByRole('button', { name: /replay/i })
    expect(replay).toBeDisabled()
    await traceWord('DOG')
    await tick(3 * (LETTER_CARD_MS + 300)); await finishSpeech()
    await act(async () => { fireEvent.ended(screen.getByTestId('word-clip')); await vi.advanceTimersByTimeAsync(2200) })
    await finishSpeech()
    expect(done).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /replay/i }), { detail: 0 })
    await tick(0)
    expect(current()).toBe('D')
    expect(screen.queryByRole('button', { name: /^trace [a-z]$/i })).toBeNull()
    await tick(3 * (LETTER_CARD_MS + 300)); await finishSpeech()
    await act(async () => { fireEvent.ended(screen.getByTestId('word-clip')); await vi.advanceTimersByTimeAsync(2200) })
    await finishSpeech()
    expect(spoken).toEqual(['You just spelled dog, great job!', 'Dog', 'You just spelled dog, great job!', 'Dog'])
    expect(done).toHaveBeenLastCalledWith('DOG', 2)
  })
})

describe('WordLoop layout (word card + signer + tracer)', () => {
  it('puts the word card and sign panel side by side above the isolated tracing area', async () => {
    await mount('APPLE')
    const card = document.querySelector('.word-card') as HTMLElement
    const stage = document.querySelector('[data-testid="sign-stage"]') as HTMLElement
    const ink = document.querySelector('.ink-region') as HTMLElement
    const top = document.querySelector('.wordloop-top') as HTMLElement
    const section = document.querySelector('.trace-section') as HTMLElement
    expect(card).toBeTruthy()
    expect(top).toContainElement(card)
    expect(top).toContainElement(stage)
    expect(section).toContainElement(ink)
    expect(ink.contains(top)).toBe(false)
    expect(card).toContainElement(document.querySelector('.word-progress')!)
    expect(screen.getByText('Trace the word:')).toBeInTheDocument()
    expect(section.contains(screen.getByText('Trace the word:'))).toBe(true)
    expect(ink.contains(screen.getByText('Trace the word:'))).toBe(false)
    expect(card.querySelector('[data-pictogram="apple"]')).toBeTruthy()
  })
})


describe('lesson title and celebration', () => {
  it('uses the weekly subject title instead of a hardcoded fruits heading', async () => {
    render(<MemoryRouter><Layout nav={[]}><WordLoopView word="APPLE" lessonTitle="Week 1: Food — Sign & Trace" source={source} pauseMs={0} speak={speak} languages={() => ['en']} announceLetters={false} /></Layout></MemoryRouter>)
    await tick(0)
    expect(screen.getByText('Week 1: Food — Sign & Trace')).toBeInTheDocument()
    expect(screen.queryByText(/Level 1: Fruits/)).toBeNull()
  })

  it('applies the celebration class at the praise step and removes it after 1.6s', async () => {
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: true }))
    await mount('DOG')
    const art = () => screen.getByTestId('word-card-art')
    expect(art()).not.toHaveClass('is-celebrating')
    await traceWord('DOG') // each letter's sign played right after its trace
    // then the whole word is fingerspelled, D-O-G (letter cards here, which finish by themselves); praise follows
    expect(document.querySelector('.wordloop')).toHaveAttribute('data-phase', 'fingerspell')
    await finishWordFingerspelling('DOG')
    expect(spoken[0]).toMatch(/great job/i)
    expect(art()).toHaveClass('is-celebrating')
    await tick(1600)
    expect(art()).not.toHaveClass('is-celebrating')
  })
})
