import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DailyLesson, DailySetPanel } from './DailyLesson'
import { Layout } from './Layout'
import { MemoryStore, setStore } from '../lib/storage/store'
import { chooseNextSet } from '../lib/lessons/daily'
import { letterHold, LETTER_HOLD_MS } from '../lib/wordloop/wordLoop'
import { listTracing } from '../lib/progress/tracing'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">pair complete</div>,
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

describe('ABC writing lesson: each finished letter is held 3 seconds', () => {
  it('capital first, then lowercase; each stays 3 s; the finished pair stays 3 s before the next pair; Skip is immediate', async () => {
    await chooseNextSet(null, ['Aa', 'Bb'], new Date(), 'abc')
    render(<MemoryRouter><Layout nav={[]}><DailyLesson subject="abc" onBack={() => {}} /></Layout></MemoryRouter>)
    await tick(0)
    expect(progress()).toBe('1 / 2')
    expect(screen.getByRole('button', { name: 'trace A' })).toBeInTheDocument()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'trace A' })) })
    await tick(LETTER_HOLD_MS - 100)
    expect(screen.queryByRole('button', { name: 'trace a' })).toBeNull() // still showing the finished capital
    expect(screen.getByRole('button', { name: 'trace A' })).toBeInTheDocument()
    await tick(100)
    expect(screen.getByRole('button', { name: 'trace a' })).toBeInTheDocument() // lowercase next
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'trace a' })) })
    expect(screen.getByTestId('word-trace-done')).toBeInTheDocument()
    await tick(LETTER_HOLD_MS - 100)
    expect(progress()).toBe('1 / 2')
    await tick(100)
    expect(progress()).toBe('2 / 2')
    expect((await listTracing('none')).some((e) => e.kind === 'word' && e.value === 'AA')).toBe(true) // recorded for progress
    // Skip moves on right away
    fireEvent.click(screen.getByTestId('skip-next'))
    await tick(0)
    expect(screen.getByTestId('all-done')).toBeInTheDocument()
  })
})
