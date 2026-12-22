import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DailyLesson, DailySetPanel } from './DailyLesson'
import { Layout } from './Layout'
import { MemoryStore, setStore } from '../lib/storage/store'
import { chooseNextSet, setDailyCount } from '../lib/lessons/daily'
import { letterHold, LETTER_HOLD_MS } from '../lib/wordloop/wordLoop'
import { listTracing } from '../lib/progress/tracing'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    <div data-testid="trace-line" data-letters={letters.join(' ')}>{index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">pair complete</div>}</div>,
}))
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const progress = () => screen.getByTestId('daily-progress').textContent

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore()); letterHold.ms = LETTER_HOLD_MS })
afterEach(() => { cleanup(); vi.useRealTimers(); letterHold.ms = 0 })

describe('ABC writing: Plan page', () => {
  it('a teacher sees an ABC writing block with the first pairs and can start it', async () => {
    const start = vi.fn()
    render(<MemoryRouter><DailySetPanel subject="abc" canAdjust onStart={start} /></MemoryRouter>)
    await tick(0)
    expect(screen.getByRole('heading', { name: 'ABC writing' })).toBeInTheDocument()
    expect(screen.getByTestId('daily-words-abc')).toHaveTextContent('A a · B b · C c · D d · E e')
    expect(screen.getByRole('group', { name: 'Pairs per day' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('start-daily-abc'))
    expect(start).toHaveBeenCalled()
  })
})

describe('ABC writing lesson: letters come in rows', () => {
  const rowShown = () => screen.getByTestId('trace-line').getAttribute('data-letters')
  const trace = async (l: string) => {
    const b = screen.getByRole('button', { name: `trace ${l}` })
    await act(async () => { fireEvent.click(b) })
  }
  it('shows the whole row at once and moves straight from one letter to the next; the next row pops up after the row', async () => {
    await setDailyCount(7)
    await chooseNextSet(null, ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff', 'Gg'], new Date(), 'abc')
    render(<MemoryRouter><Layout nav={[]}><DailyLesson subject="abc" onBack={() => {}} /></Layout></MemoryRouter>)
    await tick(0)
    expect(rowShown()).toBe('A B C D E') // jsdom 1024x768 landscape: 5 per row
    await trace('A')
    await tick(0)
    expect(screen.getByTestId('abc-rows').getAttribute('data-letter')).toBe('A') // stays on the letter just written
    for (const l of ['B', 'C', 'D', 'E']) {
      fireEvent.click(screen.getByRole('button', { name: 'Trace the letter ' + l })) // pick the next letter of the row
      await tick(0)
      await trace(l)
    }
    expect(rowShown()).toBe('A B C D E')
    await tick(5000)
    expect(rowShown()).toBe('F G')
    expect((await listTracing('none')).filter((e) => e.kind === 'word').map((e) => e.value).sort()).toEqual(['AA', 'BB', 'CC', 'DD', 'EE'])
    await trace('F')
    fireEvent.click(screen.getByRole('button', { name: 'Trace the letter G' })); await tick(0)
    await trace('G')
    await tick(5000)
    expect(screen.getByTestId('all-done')).toBeInTheDocument()
  })
  it('Skip moves on to the next row right away', async () => {
    await setDailyCount(6)
    await chooseNextSet(null, ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff'], new Date(), 'abc')
    render(<MemoryRouter><Layout nav={[]}><DailyLesson subject="abc" onBack={() => {}} /></Layout></MemoryRouter>)
    await tick(0)
    fireEvent.click(screen.getByTestId('skip-next'))
    await tick(0)
    expect(rowShown()).toBe('F')
    fireEvent.click(screen.getByTestId('skip-next'))
    await tick(0)
    expect(screen.getByTestId('all-done')).toBeInTheDocument()
  })
})
