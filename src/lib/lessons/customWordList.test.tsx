import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore, getStore } from '../storage/store'
import { SessionContext, type SessionValue } from '../auth/Session'
import { CurrentChildContext } from '../profile/CurrentChild'
import { TopBarSlot } from '../../components/TopBar'
import { Trace } from '../../pages/Trace'
import { Homework } from '../../pages/Homework'
import { Layout } from '../../components/Layout'
import { finishLetterSign } from '../../test/traceLetter'
import {
  addToList, combinedWords, loadPracticeList, moveInList, parseTypedWords, practiceListKey, savePracticeList,
} from './customWordList'
import { emptyWeek, mondayOf, saveFamilyAssignments, setSameForWeek, familyAssignmentsKey, getWeeklyAssignments } from './weeklyAssignments'

vi.mock('../../components/WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))
import { vi } from 'vitest'

const kid = { id: 'kid-jayden', name: 'Jayden' } as never
function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
/** A signed-out parent (no account, no teacher/staff role). */
function mount(ui: ReactNode, path: string, child: unknown = null) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...{} }
  render(<MemoryRouter initialEntries={[path]}><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: child as never, setChild: () => {} }}><Harness>{ui}</Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
}
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('parent practice list model', () => {
  it('adds built-in and typed words without duplicates, reorders, removes, and is kept per child', () => {
    expect(parseTypedWords('jayden, grandma; my dog')).toEqual(['JAYDEN', 'GRANDMA', 'MY DOG'])
    let words = addToList([], ['TIGER', 'apple'])
    words = addToList(words, parseTypedWords('Jayden, tiger'))
    expect(words).toEqual(['TIGER', 'APPLE', 'JAYDEN'])
    expect(moveInList(words, 2, -1)).toEqual(['TIGER', 'JAYDEN', 'APPLE'])
    savePracticeList('kid-jayden', { words, mode: 'mine' })
    savePracticeList(null, { words: ['CAT'], mode: 'off' })
    expect(loadPracticeList('kid-jayden')).toEqual({ words: ['TIGER', 'APPLE', 'JAYDEN'], mode: 'mine' })
    expect(loadPracticeList(undefined)).toEqual({ words: ['CAT'], mode: 'off' })
    expect(practiceListKey(null)).not.toBe(practiceListKey('kid-jayden'))
  })

  it('combined = teacher words first (unchanged), then the parent extras not already there', () => {
    const teacher = [{ kind: 'words', value: 'CAT' }, { kind: 'abc', value: 'Aa' }, { kind: 'words', value: 'DOG' }]
    expect(combinedWords(teacher, ['DOG', 'JAYDEN'])).toEqual(['CAT', 'DOG', 'JAYDEN'])
    expect(teacher).toHaveLength(3)
  })
})

describe('parent practice list editor (signed-out parent)', () => {
  it('Trace & sign: pick built-in words, type custom words, remove, and keep them after a reload', async () => {
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    tap(await screen.findByTestId('open-practice-list'))
    const editor = await screen.findByTestId('practice-list-editor')
    tap(within(within(editor).getByRole('group', { name: 'Animals words' })).getByRole('button', { name: '+ TIGER' }))
    tap(within(within(editor).getByRole('group', { name: 'Foods & Drinks words' })).getByRole('button', { name: '+ PIZZA' }))
    fireEvent.change(within(editor).getByPlaceholderText(/Type your own words/), { target: { value: 'Jayden, Grandma' } })
    tap(within(editor).getByRole('button', { name: 'Add word' }))
    tap(within(within(editor).getByRole('group', { name: 'Birds words' })).getByRole('button', { name: '+ EAGLE' }))
    tap(within(editor).getByRole('button', { name: 'Remove PIZZA from my list' }))
    const listText = () => within(screen.getByTestId('practice-list')).getAllByRole('listitem').map((li) => li.querySelector('strong')?.textContent)
    expect(listText()).toEqual(['TIGER', 'JAYDEN', 'GRANDMA', 'EAGLE'])
    tap(within(editor).getByRole('button', { name: 'Move EAGLE up' }))
    expect(listText()).toEqual(['TIGER', 'JAYDEN', 'EAGLE', 'GRANDMA'])
    expect(loadPracticeList(null).words).toEqual(['TIGER', 'JAYDEN', 'EAGLE', 'GRANDMA'])
    // reload
    cleanup()
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    tap(await screen.findByTestId('open-practice-list'))
    expect(listText()).toEqual(['TIGER', 'JAYDEN', 'EAGLE', 'GRANDMA'])
  })

  it('keeps a separate list for each child', async () => {
    savePracticeList('kid-jayden', { words: ['PLUM'], mode: 'off' })
    mount(<Homework />, '/homework', kid)
    const card = await screen.findByTestId('parent-word-list')
    expect(within(card).getByText('PLUM')).toBeInTheDocument()
    cleanup()
    mount(<Homework />, '/homework', null)
    const card2 = await screen.findByTestId('parent-word-list')
    expect(within(card2).queryByText('PLUM')).toBeNull()
  })
})

describe('Trace & sign steps through the parent list in order', () => {
  it('Practice this list starts at the first word and auto-advances through the exact list', async () => {
    vi.useFakeTimers()
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false, stepPauseMs: 0, announceLetters: false }))
    savePracticeList(null, { words: ['CAT', 'TIGER', 'JAYDEN'], mode: 'off' })
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=APPLE')
    await tick(0)
    tap(screen.getByTestId('open-practice-list'))
    tap(screen.getByTestId('practice-my-list'))
    await tick(10)
    const shownWord = () => screen.getByRole('article').getAttribute('aria-label')
    expect(shownWord()).toBe('Word CAT')
    expect(screen.getByTestId('practice-list-badge').textContent).toBe('My list (1/3)')
    const traceWord = async () => {
      for (let i = 0; i < 30; i++) {
        const b = screen.queryByRole('button', { name: /^trace [A-Za-z]$/ })
        if (!b) break
        await act(async () => { fireEvent.click(b); await vi.advanceTimersByTimeAsync(0) })
        await finishLetterSign()
      }
    }
    const until = async (cond: () => boolean) => { for (let t = 0; t < 90000 && !cond(); t += 500) await tick(500) }
    await traceWord()
    await until(() => shownWord() !== 'Word CAT')
    expect(shownWord()).toBe('Word TIGER')
    expect(screen.getByTestId('practice-list-badge').textContent).toBe('My list (2/3)')
    await traceWord()
    await until(() => shownWord() !== 'Word TIGER')
    expect(shownWord()).toBe('Word JAYDEN')
    expect(screen.getByTestId('practice-list-badge').textContent).toBe('My list (3/3)')
  })
})

describe('teacher assignment stays intact while parents add extras', () => {
  it('Homework shows the parent card for a signed-out parent and combined practice does not change the assignment', async () => {
    const monday = mondayOf(new Date())
    const plan = setSameForWeek({ ...emptyWeek(monday), all: [{ kind: 'words', value: 'CAT' }, { kind: 'words', value: 'DOG' }] }, true)
    await saveFamilyAssignments(plan)
    const before = JSON.stringify(await getStore().get(familyAssignmentsKey(monday)))
    savePracticeList(null, { words: ['JAYDEN'], mode: 'off' })
    mount(<Homework />, '/homework')
    const card = await screen.findByTestId('parent-word-list')
    await waitFor(() => expect(within(card).getByTestId('practice-parent-combined')).toBeInTheDocument())
    tap(within(card).getByTestId('practice-parent-combined'))
    await screen.findByTestId('assignment-progress')
    expect(screen.getByRole('article').getAttribute('aria-label')).toBe('Word CAT')
    expect(screen.getByTestId('assignment-progress').textContent).toBe('1 / 3')
    expect(JSON.stringify(await getStore().get(familyAssignmentsKey(monday)))).toBe(before)
    expect((await getWeeklyAssignments(monday)).plan.all.map((i) => i.value)).toEqual(['CAT', 'DOG'])
  })
})

describe('each word is listed once', () => {
  const dupes = (xs: (string | null)[]) => { const seen = new Set<string>(); return xs.filter((x): x is string => !!x).filter((x) => (seen.has(x) ? true : (seen.add(x), false))) }
  it('Trace & sign word picker lists WATER, APPLE, DOG and CAT only once', async () => {
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=WATER')
    const picker = await screen.findByRole('combobox', { name: 'Pick a word' })
    const opts = within(picker).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)
    expect(dupes(opts)).toEqual([])
    for (const w of ['WATER', 'APPLE', 'DOG', 'CAT']) expect(opts.filter((o) => o === w), w).toHaveLength(1)
    expect(within(picker).getByRole('group', { name: 'Pets' }).contains(within(picker).getByRole('option', { name: 'CAT' }))).toBe(true)
    expect(within(picker).getByRole('group', { name: 'Pets' }).contains(within(picker).getByRole('option', { name: 'DOG' }))).toBe(true)
  })
  it('parent word list shows WATER, APPLE, DOG and CAT only once, in their own sections', async () => {
    mount(<Layout nav={[]}><Trace /></Layout>, '/trace?word=WATER')
    tap(await screen.findByTestId('open-practice-list'))
    const editor = await screen.findByTestId('practice-list-editor')
    const labels = within(editor).getAllByRole('button').map((b) => b.textContent?.replace(/^[+✓] /, '') ?? '')
    for (const w of ['WATER', 'APPLE', 'DOG', 'CAT']) expect(labels.filter((l) => l === w), w).toHaveLength(1)
    expect(within(within(editor).getByRole('group', { name: 'Foods & Drinks words' })).getByRole('button', { name: '+ WATER' })).toBeInTheDocument()
    expect(within(within(editor).getByRole('group', { name: 'Pets words' })).getByRole('button', { name: '+ CAT' })).toBeInTheDocument()
    expect(within(within(editor).getByRole('group', { name: 'Pets words' })).getByRole('button', { name: '+ DOG' })).toBeInTheDocument()
  })
})
