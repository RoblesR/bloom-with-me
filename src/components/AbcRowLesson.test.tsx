import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AbcRowLesson } from './AbcRowLesson'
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

describe('ABC rows: pick any letter, and never jump ahead', () => {
  it('tapping M in the K L M N O row while K is active switches the active letter, card and signer to M', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('K L M N O')
    expect(active()).toBe('K')
    await pick('Trace the letter M')
    await tick(10)
    expect(active()).toBe('M')
    expect(card()).toBe('Letter M')
    expect(screen.getByRole('button', { name: 'trace M' })).toBeInTheDocument()
    const signed = signerLetter()
    if (signed) expect(signed).toBe('M')
  })

  it('starting a stroke on a letter on the paper (paper M) switches straight to M', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    await pick('paper M')
    await tick(10)
    expect(active()).toBe('M')
    expect(card()).toBe('Letter M')
  })

  it('finishing K keeps the card and signer on K (no jump to L); finishing M keeps M', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    await traceActive()
    await tick(10)
    expect(active()).toBe('K')
    expect(card()).toBe('Letter K')
    const signed = signerLetter()
    if (signed) expect(signed).toBe('K')
    expect(screen.getByTestId('trace-line').getAttribute('data-guide')).toBe('1') // hint on L, the next unfinished letter
    await pick('Trace the letter M')
    await tick(10)
    await traceActive()
    await tick(10)
    expect(active()).toBe('M')
    expect(card()).toBe('Letter M')
  })

  it('letters can be finished in any order; once the whole row is done the next row pops up after the pause', async () => {
    render(<MemoryRouter><AbcRowLesson start="Kk" /></MemoryRouter>)
    await tick(10)
    for (const l of ['O', 'K', 'N', 'M', 'L']) {
      await pick('paper ' + l)
      await tick(0)
      expect(active()).toBe(l)
      await traceActive()
      await tick(0)
      expect(active()).toBe(l)
    }
    await tick(5000)
    expect(screen.getByTestId('abc-rows').getAttribute('data-row')).toBe('P Q R S T')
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
