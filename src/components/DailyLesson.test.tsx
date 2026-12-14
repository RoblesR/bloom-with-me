import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import { MemoryRouter } from 'react-router-dom'
import { DailyLesson, DailySetPanel } from './DailyLesson'
import { WordLoopView, STALL_MS } from './WordLoopView'
import { Layout } from './Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore } from '../lib/storage/store'
import { chooseNextSet, getDailyCount, getDaySet, MASTERY_TARGET } from '../lib/lessons/daily'
import { recordTracing } from '../lib/progress/tracing'
import type { SignSource } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { finishLetterSign } from '../test/traceLetter'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const mia = { id: 'kid1', parentId: 't1', name: 'Mia', sex: 'girl', createdAt: 1 } as ChildProfile
const teacher = { id: 't1', email: 't@school.org', createdAt: 1 } as SessionValue['parent']

beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore())
  localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const progress = () => screen.getByTestId('daily-progress').textContent
async function mountDaily() {
  render(<MemoryRouter><Layout nav={[]}><DailyLesson onBack={() => {}} /></Layout></MemoryRouter>)
  await tick(0)
}
async function traceCurrentWord() {
  for (let i = 0; i < 30; i++) {
    const b = screen.queryByRole('button', { name: /^trace [A-Z]$/ })
    if (!b) break
    await act(async () => { fireEvent.click(b); await vi.advanceTimersByTimeAsync(0) })
    await finishLetterSign() // that letter's sign plays right after its trace
  }
}
const untilProgress = async (text: string, maxMs = 90000) => {
  for (let t = 0; t < maxMs && progress() !== text; t += 500) await tick(500)
}

describe('daily lesson: auto-advance', () => {
  it('after a word is traced, celebrated and signed it moves to the next word with NO tap, ending in "All done for today"', async () => {
    await chooseNextSet(null, ['KIWI', 'PEAR'])
    await mountDaily()
    expect(progress()).toBe('1 / 2')
    await traceCurrentWord()
    expect(progress()).toBe('1 / 2') // still on the word while the celebration + signer run
    await untilProgress('2 / 2')
    expect(progress()).toBe('2 / 2')
    await traceCurrentWord()
    for (let t = 0; t < 90000 && !screen.queryByTestId('all-done'); t += 500) await tick(500)
    expect(screen.getByTestId('all-done')).toHaveTextContent('All done for today')
    expect(screen.getByRole('button', { name: 'Practice again' })).toBeInTheDocument()
  })
  it('Practice again starts the set over', async () => {
    await chooseNextSet(null, ['KIWI'])
    await mountDaily()
    await traceCurrentWord()
    for (let t = 0; t < 90000 && !screen.queryByTestId('all-done'); t += 500) await tick(500)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Practice again' })); await vi.advanceTimersByTimeAsync(0) })
    expect(progress()).toBe('1 / 1')
    expect(screen.getByRole('button', { name: 'trace K' })).toBeInTheDocument()
  })
})

describe('never stuck on one word', () => {
  it('a visible Skip button is there from the first letter and moves on at once', async () => {
    await mountDaily()
    expect(progress()).toBe('1 / 5')
    await act(async () => { fireEvent.click(screen.getByTestId('skip-next')); await vi.advanceTimersByTimeAsync(0) })
    expect(progress()).toBe('2 / 5')
    for (let i = 0; i < 4; i++) await act(async () => { fireEvent.click(screen.getByTestId('skip-next')); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('all-done')).toBeInTheDocument()
  })
  it('a signer clip that never starts or ends cannot hold the lesson: after the stall time it counts as ended and the word finishes', async () => {
    const clip = (gloss: string): SignClip => ({ gloss, videoUrl: `https://cdn.example/${gloss}.mp4`, signer: 'Maria', license: 'Bloom talent release v1', source: 'test', verified: true, kind: 'word' })
    const source: SignSource = { id: 't', resolve: async (g) => (g === 'DOG' ? clip('DOG') : null), list: async () => [] }
    render(<MemoryRouter><Layout nav={[]}><WordLoopView word="DOG" source={source} pauseMs={0} speak={(_t, _r, end) => end()} languages={() => ['en']} announceLetters={false} /></Layout></MemoryRouter>)
    await tick(0)
    await traceCurrentWord()
    for (let t = 0; t < 30000 && !document.querySelector('[data-testid="word-clip"]'); t += 250) await tick(250)
    expect(document.querySelector('[data-testid="word-clip"]')).not.toBeNull()
    expect(screen.queryByTestId('word-complete')).toBeNull()
    await tick(STALL_MS + 3500) // no timeupdate / ended / error ever arrives
    for (let t = 0; t < 20000 && !screen.queryByTestId('word-complete'); t += 250) await tick(250)
    expect(screen.getByTestId('word-complete')).toBeInTheDocument()
  })
})

describe('daily words panel (teacher/grown-up)', () => {
  const mountPanel = async (parent: SessionValue['parent'] = teacher) => {
    const value: SessionValue = { parent, setParent: () => {}, isAdmin: false, isTeacher: true, signOut: async () => {} }
    render(<MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: mia, setChild: () => {} }}><DailySetPanel canAdjust onStart={() => {}} /></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
    await tick(0)
  }
  it('count stepper: starts at 5, can not go below 5, goes up, and is saved', async () => {
    await mountPanel()
    expect(screen.getByTestId('daily-count')).toHaveTextContent('5')
    expect(screen.getByRole('button', { name: 'Fewer words' })).toBeDisabled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'More words' })); await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'More words' })); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('daily-count')).toHaveTextContent('7')
    expect(await getDailyCount()).toBe(7)
    expect(screen.getByTestId('daily-words').textContent!.split('·')).toHaveLength(7)
  })
  it('a ready student shows a notice; Approve gives the next words and clears it', async () => {
    const set = await getDaySet('kid1')
    for (let r = 0; r < MASTERY_TARGET; r++) for (const w of set.words) await recordTracing('kid1', 'word', w, Date.now() + 10 + r)
    await mountPanel()
    await tick(50)
    expect(screen.getByTestId('ready-notice')).toHaveTextContent('Mia is ready for the next 5 words')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Approve next 5' })); await vi.advanceTimersByTimeAsync(0) })
    await tick(50)
    expect(screen.queryByTestId('ready-notice')).toBeNull()
    const next = await getDaySet('kid1')
    expect(next.words.some((w) => set.words.includes(w))).toBe(false)
  })
  it('Choose the words: the teacher picks the next words by hand', async () => {
    const set = await getDaySet('kid1')
    for (let r = 0; r < MASTERY_TARGET; r++) for (const w of set.words) await recordTracing('kid1', 'word', w, Date.now() + 10 + r)
    await mountPanel()
    await tick(50)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Choose the words' })); await vi.advanceTimersByTimeAsync(0) })
    await tick(50)
    for (const w of ['mango', 'plum']) await act(async () => { fireEvent.click(within(screen.getByTestId('choose-words')).getByRole('button', { name: w })); await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Use these words' })); await vi.advanceTimersByTimeAsync(0) })
    await tick(50)
    expect((await getDaySet('kid1')).words).toEqual(['MANGO', 'PLUM'])
  })
})
