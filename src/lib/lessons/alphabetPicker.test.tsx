import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../storage/store'
import { SessionContext, type SessionValue } from '../auth/Session'
import { CurrentChildContext } from '../profile/CurrentChild'
import { TopBarSlot } from '../../components/TopBar'
import { Trace } from '../../pages/Trace'
import { Homework } from '../../pages/Homework'
import { Layout } from '../../components/Layout'
import { finishLetterSign } from '../../test/traceLetter'
import { addToList, cleanListWord, loadPracticeList, parseTypedWords, savePracticeList } from './customWordList'
import { ABC_PAIRS } from './abc'

vi.mock('../../components/WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    <div data-testid="trace-line" data-letters={letters.join(' ')}>{index < letters.length
      ? <button type="button" data-testid="trace-letter" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>}</div>,
}))

function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
function mount(ui: ReactNode, path: string) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...{} }
  render(<MemoryRouter initialEntries={[path]}><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: null, setChild: () => {} }}><Harness>{ui}</Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
}
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const listText = () => within(screen.getByTestId('practice-list')).queryAllByRole('listitem').map((li) => li.querySelector('strong')?.textContent)

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('alphabet pairs Aa–Zz in the parent practice list', () => {
  it('keeps Aa–Zz exactly as written (never AA) and still uppercases ordinary words', () => {
    expect(ABC_PAIRS).toHaveLength(26)
    expect(cleanListWord('Aa')).toBe('Aa')
    expect(cleanListWord(' Zz ')).toBe('Zz')
    expect(cleanListWord('apple')).toBe('APPLE')
    expect(cleanListWord('AA')).toBe('AA')
    expect(cleanListWord('Ab')).toBe('AB')
    expect(parseTypedWords('Aa, bb, Mango; Zz')).toEqual(['Aa', 'BB', 'MANGO', 'Zz'])
    expect(addToList(['APPLE'], ['Aa', 'Aa', 'Bb'])).toEqual(['APPLE', 'Aa', 'Bb'])
    savePracticeList(null, { words: ['CAT', 'Aa', 'Bb', 'Zz'], mode: 'mine' })
    expect(loadPracticeList(null)).toEqual({ words: ['CAT', 'Aa', 'Bb', 'Zz'], mode: 'mine' })
  })

  it('Pick my words shows Alphabet (Aa–Zz) in order, with Select all A–Z and Clear A–Z, and no duplicates', async () => {
    savePracticeList(null, { words: ['CAT'], mode: 'off' })
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    tap(await screen.findByTestId('open-practice-list'))
    const editor = await screen.findByTestId('practice-list-editor')
    const group = within(editor).getByRole('group', { name: 'Alphabet (Aa–Zz) words' })
    const chips = within(group).getAllByRole('button').map((b) => b.textContent?.replace(/^[+✓] /, ''))
    expect(chips).toEqual([...ABC_PAIRS])
    // Every chip in the editor appears once.
    const all = within(editor).getAllByRole('button').map((b) => b.textContent ?? '').filter((t) => /^[+✓] /.test(t)).map((t) => t.replace(/^[+✓] /, ''))
    expect(new Set(all).size).toBe(all.length)

    tap(within(group).getByRole('button', { name: 'B b' }))
    expect(listText()).toEqual(['CAT', 'Bb'])
    tap(within(editor).getByTestId('abc-select-all'))
    expect(listText()).toEqual(['CAT', 'Bb', ...ABC_PAIRS.filter((p) => p !== 'Bb')])
    expect(loadPracticeList(null).words).toContain('Aa')
    expect(loadPracticeList(null).words).not.toContain('AA')
    expect(within(editor).getByTestId('abc-select-all')).toBeDisabled()
    tap(within(editor).getByTestId('abc-clear'))
    expect(listText()).toEqual(['CAT'])
  })

  it('the whole alphabet fits next to a full list of words', () => {
    const words = Array.from({ length: 40 }, (_, i) => 'WORD' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)))
    const saved = savePracticeList(null, { words: addToList(words, ABC_PAIRS), mode: 'mine' })
    expect(saved.words.filter((w) => ABC_PAIRS.includes(w))).toHaveLength(26)
  })
})

describe('practicing an Aa–Zz pair', () => {
  const traceShown = () => screen.queryByTestId('trace-letter')?.textContent

  const rowShown = () => screen.getByTestId('trace-line').getAttribute('data-letters')

  it('Trace & sign: the Word picker offers Alphabet (Aa–Zz), and Aa opens a whole ROW of letters; A stays after writing A, then picking B with no wait', async () => {
    vi.useFakeTimers()
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false, traceCase: 'lower' }))
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    await tick(0)
    const picker = screen.getByRole('combobox', { name: 'Pick a word' }) as HTMLSelectElement
    const alpha = within(picker).getByRole('group', { name: 'Alphabet (Aa–Zz)' })
    expect(within(alpha).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual([...ABC_PAIRS])
    const opts = within(picker).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)
    expect(new Set(opts).size).toBe(opts.length)
    fireEvent.change(picker, { target: { value: 'Aa' } })
    await tick(10)
    expect(picker.value).toBe('Aa')
    expect(screen.getByRole('article').getAttribute('aria-label')).toBe('Letter A')
    expect(screen.getByTestId('abc-letter-card')).toBeInTheDocument()
    // jsdom is 1024x768 (landscape): 5 letters per row, all on the paper at once.
    expect(rowShown()).toBe('A B C D E')
    expect(traceShown()).toBe('trace A')
    tap(screen.getByTestId('trace-letter'))
    await tick(0)
    expect(screen.getByRole('article').getAttribute('aria-label')).toBe('Letter A') // stays on A until the child picks the next letter
    tap(screen.getByRole('button', { name: 'Trace the letter B' }))
    await tick(0)
    expect(traceShown()).toBe('trace B') // the picked letter of the same row, no wait
    expect(rowShown()).toBe('A B C D E')
  })

  it('Trace & sign: picking Mm opens the row that holds M, with M active', async () => {
    vi.useFakeTimers()
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=Mm')
    await tick(10)
    expect(rowShown()).toBe('K L M N O')
    expect(traceShown()).toBe('trace M')
  })

  it('Trace & sign: finishing a row pops up the next row of letters', async () => {
    vi.useFakeTimers()
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=Aa')
    await tick(10)
    for (const l of ['A', 'B', 'C', 'D', 'E']) {
      tap(screen.getByRole('button', { name: 'Trace the letter ' + l })); await tick(0)
      expect(traceShown()).toBe(`trace ${l}`)
      tap(screen.getByTestId('trace-letter')); await tick(0)
    }
    await tick(5000)
    expect(rowShown()).toBe('F G H I J')
    expect(traceShown()).toBe('trace F')
  })

  it('Trace & sign: My practice list with Aa starts the ABC rows; after Z the next list word (CAT) comes', async () => {
    vi.useFakeTimers()
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
    savePracticeList(null, { words: ['Aa', 'Bb', 'CAT'], mode: 'off' })
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    await tick(0)
    tap(screen.getByTestId('open-practice-list'))
    expect(listText()).toEqual(['Aa', 'Bb', 'CAT'])
    tap(screen.getByTestId('practice-my-list'))
    await tick(10)
    expect(screen.getByRole('article').getAttribute('aria-label')).toBe('Letter A')
    expect(screen.getByTestId('practice-list-badge').textContent).toBe('My list (1/3)')
    expect(rowShown()).toBe('A B C D E')
  })

  it('Homework: My child’s word list practices Aa next to word cards', async () => {
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
    savePracticeList(null, { words: ['Aa', 'CAT'], mode: 'off' })
    mount(<Homework />, '/homework')
    const card = await screen.findByTestId('parent-word-list')
    vi.useFakeTimers()
    expect(within(card).getByText('Aa')).toBeInTheDocument()
    tap(within(card).getByTestId('practice-parent-list'))
    await tick(10)
    expect(screen.getByTestId('assignment-progress').textContent).toBe('1 / 2')
    expect(screen.getByRole('article').getAttribute('aria-label')).toBe('Letter A')
    expect(screen.getByTestId('trace-line').getAttribute('data-letters')).toBe('A')
    expect(traceShown()).toBe('trace A')
    tap(screen.getByTestId('trace-letter')); await tick(0)
    await tick(5000)
    expect(screen.getByTestId('assignment-progress').textContent).toBe('2 / 2')
  })
})
