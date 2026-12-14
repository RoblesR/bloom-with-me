import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { DailyLesson, DailySetPanel } from './DailyLesson'
import { Layout } from './Layout'
import { NumberPicture } from './NumberPicture'
import { WordPicture } from './WordPicture'
import { MemoryStore, setStore } from '../lib/storage/store'
import { approveNextSet, chooseNextSet, getDaySet, getReadiness, loadPool, setDailyCount, getDailyCount, MASTERY_TARGET } from '../lib/lessons/daily'
import { NUMBER_ES, NUMBER_WORDS, getNumbersMax, numberOfWord, setNumbersMax } from '../lib/lessons/numbers'
import { recordTracing } from '../lib/progress/tracing'
import { translate } from '../lib/i18n/translations'
import { builtInDefinition } from '../lib/cards/definitions'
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
const session: SessionValue = { parent: teacher, setParent: () => {}, isAdmin: false, isTeacher: true, signOut: async () => {} } as SessionValue

beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore())
  localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('Numbers & Counting: the set', () => {
  it('starts with 1 to 5, in counting order, as their words, with Spanish uno to cinco', async () => {
    expect(await loadPool('numbers')).toEqual(['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'])
    const set = await getDaySet(null, new Date(), 'numbers')
    expect(set.words).toEqual(['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'])
    expect(['one', 'two', 'three', 'four', 'five'].map((w) => translate(w, 'es'))).toEqual(['uno', 'dos', 'tres', 'cuatro', 'cinco'])
    expect(translate('twenty', 'es')).toBe('veinte')
    expect(NUMBER_ES).toHaveLength(NUMBER_WORDS.length)
  })
  it('is a separate subject: the words set is untouched and shares nothing with the numbers set', async () => {
    const words = await getDaySet('kid1')
    expect(words.words).not.toContain('ONE')
    await chooseNextSet('kid1', ['TWO'], new Date(), 'numbers')
    expect((await getDaySet('kid1', new Date(), 'numbers')).words).toEqual(['TWO'])
    expect((await getDaySet('kid1')).words).toEqual(words.words)
  })
  it('each number has a definition and a dots picture (no clip needed)', () => {
    expect(builtInDefinition('three')).toMatch(/number 3/i)
    expect(numberOfWord('seven')).toBe(7)
    expect(numberOfWord('apple')).toBeNull()
    render(<NumberPicture n={7} />)
    expect(screen.getAllByTestId('number-dot')).toHaveLength(7)
    cleanup()
    render(<WordPicture word="FOUR" />)
    expect(screen.getByTestId('number-picture')).toHaveAttribute('data-count', '4')
  })
})

describe('teacher-added numbers and the daily count', () => {
  it('a teacher can raise the top number from 5 up to 20 (clamped) and the pool grows', async () => {
    expect(await getNumbersMax()).toBe(5)
    expect(await setNumbersMax(8)).toBe(8)
    expect((await loadPool('numbers')).slice(5)).toEqual(['SIX', 'SEVEN', 'EIGHT'])
    expect(await setNumbersMax(99)).toBe(20)
    expect(await setNumbersMax(1)).toBe(5)
  })
  it('the same daily-count control sets how many numbers a day (more than 5 once the pool allows)', async () => {
    await setNumbersMax(12)
    await setDailyCount(7)
    expect((await getDaySet(null, new Date(), 'numbers')).words).toEqual(['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'])
    expect(await getDailyCount()).toBe(7)
  })
  it('readiness reuses the same rule per subject; approve moves to the next numbers (6, 7, 8 first)', async () => {
    await setNumbersMax(8)
    const set = await getDaySet('kid1', new Date(2026, 11, 1), 'numbers')
    for (const w of set.words) for (let i = 0; i < MASTERY_TARGET; i++) await recordTracing('kid1', 'word', w)
    expect((await getReadiness('kid1', 'numbers')).ready).toBe(true)
    expect((await getReadiness('kid1')).ready).toBe(false) // the words subject has its own progress
    const next = await approveNextSet('kid1', new Date(2026, 11, 2), 'numbers')
    expect(next.words.slice(0, 3)).toEqual(['SIX', 'SEVEN', 'EIGHT'])
  })
})

describe('Numbers & Counting: the flow is the shared daily flow', () => {
  it('traces a number, celebrates, and auto-advances with no tap, ending in All done', async () => {
    await chooseNextSet(null, ['ONE', 'TWO'], new Date(), 'numbers')
    render(<MemoryRouter><Layout nav={[]}><DailyLesson subject="numbers" onBack={() => {}} /></Layout></MemoryRouter>)
    await tick(0)
    expect(screen.getByTestId('daily-progress')).toHaveTextContent('1 / 2')
    expect(screen.getByTestId('number-picture')).toHaveAttribute('data-count', '1')
    const trace = async () => { for (let i = 0; i < 30; i++) { const b = screen.queryByRole('button', { name: /^trace [A-Z]$/ }); if (!b) break; await act(async () => { fireEvent.click(b); await vi.advanceTimersByTimeAsync(0) })
      await finishLetterSign() } }
    await trace()
    for (let t = 0; t < 90000 && screen.getByTestId('daily-progress').textContent !== '2 / 2'; t += 500) await tick(500)
    expect(screen.getByTestId('daily-progress')).toHaveTextContent('2 / 2')
    expect(screen.getByTestId('number-picture')).toHaveAttribute('data-count', '2')
    await trace()
    for (let t = 0; t < 90000 && !screen.queryByTestId('all-done'); t += 500) await tick(500)
    expect(screen.getByTestId('all-done')).toHaveTextContent('You practiced 2 numbers')
  })
  it('the plan panel shows the numbers, dots, and the teacher count-up-to stepper', async () => {
    render(
      <MemoryRouter><SessionContext.Provider value={session}><CurrentChildContext.Provider value={{ child: mia, setChild: () => {} } as never}>
        <DailySetPanel subject="numbers" canAdjust onStart={() => {}} />
      </CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>,
    )
    await tick(0)
    expect(screen.getByRole('heading', { name: 'Numbers & Counting' })).toBeInTheDocument()
    expect(screen.getByTestId('daily-words-numbers')).toHaveTextContent('one · two · three · four · five')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Higher top number' })); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('numbers-max')).toHaveTextContent('6')
    expect(await getNumbersMax()).toBe(6)
    expect(screen.getByRole('button', { name: 'Start today’s numbers' })).toBeInTheDocument()
  })
})
