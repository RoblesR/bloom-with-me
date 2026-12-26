import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AbcRowLesson, ABC_ROW_DONE_MS } from './AbcRowLesson'
import { MemoryStore, setStore } from '../lib/storage/store'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete, onSelectLetter, guideIndex }: {
    letters: string[]; index: number; onComplete: () => void; onSelectLetter?: (i: number) => void; guideIndex?: number
  }) => (
    <div data-testid="trace-line" data-letters={letters.join(' ')} data-guide={guideIndex ?? ''}>
      {index < letters.length
        ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
        : <div data-testid="word-trace-done">waiting for a letter</div>}
      {onSelectLetter && letters.map((l, i) => (
        <button type="button" key={l} onClick={() => onSelectLetter(i)}>paper {l}</button>
      ))}
    </div>
  ),
}))

const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const active = () => screen.getByTestId('abc-rows').getAttribute('data-letter')
const card = () => screen.getByRole('article').getAttribute('aria-label')
const signerLetter = () => {
  const stage = screen.getByTestId('sign-stage')
  const v = stage.querySelector('[data-letter]')
  if (v) return v.getAttribute('data-letter')
  const img = stage.querySelector('img[alt^="Handshape diagram for the letter "]')
  return img ? img.getAttribute('alt')!.replace('Handshape diagram for the letter ', '') : null
}
const traceActive = async () => {
  const b = screen.getByRole('button', { name: 'trace ' + active() })
  await act(async () => { fireEvent.click(b) })
}
const pick = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })) }) }

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); setStore(new MemoryStore()) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('ABC rows: locked forward order, stay on the letter just written', () => {
  it('shows the current letter sign before writing', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    expect(active()).toBe('K')
    expect(card()).toBe('Letter K')
    const signed = signerLetter()
    if (signed) expect(signed).toBe('K')
  })

  it('tapping M while K is active does not skip ahead', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    await pick('Trace the letter M')
    await tick(10)
    expect(active()).toBe('K')
    expect(card()).toBe('Letter K')
  })

  it('finishing K keeps the card and signer on K; only L can be chosen next', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    await traceActive()
    await tick(10)
    expect(active()).toBe('K')
    expect(card()).toBe('Letter K')
    const signed = signerLetter()
    if (signed) expect(signed).toBe('K')
    expect(screen.getByTestId('trace-line').getAttribute('data-guide')).toBe('1')
    await pick('Trace the letter M')
    await tick(10)
    expect(active()).toBe('K')
    await pick('Trace the letter L')
    await tick(10)
    expect(active()).toBe('L')
    expect(card()).toBe('Letter L')
  })

  it('letters are finished in order; once the whole row is done the next row pops up after 5 seconds', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    for (const l of ['K', 'L', 'M', 'N', 'O']) {
      if (active() !== l) {
        await pick('Trace the letter ' + l)
        await tick(0)
      }
      expect(active()).toBe(l)
      await traceActive()
      await tick(0)
      expect(active()).toBe(l)
    }
    expect(ABC_ROW_DONE_MS).toBe(5000)
    await tick(4999)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('K L M N O')
    await tick(1)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('P Q R S T')
  })

  it('P Q R S T finishes T before U V W X Y, never skipping T', async () => {
    render(<MemoryRouter><AbcRowLesson start="P" /></MemoryRouter>)
    await tick(10)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('P Q R S T')
    for (const l of ['P', 'Q', 'R', 'S', 'T']) {
      if (active() !== l) {
        await pick('Trace the letter ' + l)
        await tick(0)
      }
      expect(active()).toBe(l)
      await traceActive()
      await tick(0)
      expect(active()).toBe(l)
    }
    await tick(5000)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('U V W X Y')
    expect(active()).toBe('U')
  })

  it('Try this letter again stays on the same letter and row', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    await traceActive()
    await tick(10)
    expect(active()).toBe('K')
    await pick('Try the letter K again')
    await tick(10)
    expect(active()).toBe('K')
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('K L M N O')
    expect(screen.getByRole('button', { name: 'trace K' })).toBeInTheDocument()
  })

  it('Back sits opposite Skip and returns to the previous row', async () => {
    render(<MemoryRouter><AbcRowLesson start="P" /></MemoryRouter>)
    await tick(10)
    expect(screen.getByTestId('back-row')).toBeInTheDocument()
    expect(screen.getByTestId('skip-next')).toBeInTheDocument()
    await pick('← Back')
    await tick(10)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('K L M N O')
    expect(active()).toBe('K')
  })

  it('picking a new start letter switches straight to that letter', async () => {
    function Host() {
      const [start, setStart] = useState('Kk')
      return <><button type="button" onClick={() => setStart('Nn')}>pick N</button><AbcRowLesson start={start} /></>
    }
    render(<MemoryRouter><Host /></MemoryRouter>)
    await tick(10)
    expect(active()).toBe('K')
    await pick('pick N')
    await tick(10)
    expect(active()).toBe('N')
    expect(card()).toBe('Letter N')
  })
})
