import { vi } from 'vitest'
vi.mock('../../components/WordTraceLine', () => ({ WordTraceLine: () => <div data-testid='trace-line' /> }))
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../storage/store'
import { SessionContext, type SessionValue } from '../auth/Session'
import { CurrentChildContext } from '../profile/CurrentChild'
import { TopBarSlot } from '../../components/TopBar'
import { setSharedCards, type SharedCard } from '../shared/sharedCards'
import { FRUIT_WORDS } from './daily'
import { produceWords } from './produce'
import { Homework } from '../../pages/Homework'
import { Trace } from '../../pages/Trace'
import { sharedCardInText } from '../shared/sharedCards'

const card = (word: string, category: SharedCard['category'], published = true): SharedCard =>
  ({ id: word, word, definition: 'd', category, signVerified: false, published, updatedAt: '' })

const produce: SharedCard[] = [
  card('MANGO', 'fruits'), card('DRAGON FRUIT', 'fruits'), card('BANANA', 'fruits'), card('BROCCOLI', 'vegetables'), card('ACORN SQUASH', 'vegetables'),
  card('PIZZA', 'fast'), card('DRAFT PEAR', 'fruits', false),
]

function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
const session: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }
const mount = (el: ReactNode) => render(<MemoryRouter><SessionContext.Provider value={session}><CurrentChildContext.Provider value={{ child: null, setChild: () => {} }}><Harness>{el}</Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); setSharedCards(produce) })
afterEach(() => { cleanup(); setSharedCards([]) })

describe('fruits and vegetables for practice', () => {
  it('lists the fruit topic plus published shared fruit and vegetable cards, once each', () => {
    const list = produceWords(produce)
    const words = list.map((p) => p.word)
    for (const f of FRUIT_WORDS) expect(words).toContain(f)
    expect(words.filter((w) => w === 'BANANA')).toHaveLength(1)
    expect(list.find((p) => p.word === 'MANGO')?.group).toBe('fruits')
    expect(list.find((p) => p.word === 'BROCCOLI')?.group).toBe('vegetables')
    expect(list.find((p) => p.word === 'ACORN SQUASH')?.group).toBe('vegetables')
    expect(words).not.toContain('PIZZA')
    expect(words).not.toContain('DRAFT PEAR')
  })

  it('Homework shows the fruits and vegetables, and tapping one starts practicing it', async () => {
    mount(<Homework />)
    const panel = await screen.findByTestId('produce-panel')
    expect(within(panel).getByRole('listitem', { name: /broccoli/i })).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('listitem', { name: /mango/i }))
    await waitFor(() => expect(screen.queryByTestId('produce-panel')).toBeNull())
    expect(document.querySelector('.wordloop')?.textContent?.toUpperCase().replace(/[^A-Z]/g, '')).toContain('MANGO')
    expect(screen.getByText('Fruits and vegetables')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Weekly plan' })).toBeInTheDocument()
  })

  it('a sentence such as "I want mango" finds the mango card, so its picture can show on the Talk board', () => {
    expect(sharedCardInText('I want mango')?.word).toBe('MANGO')
    expect(sharedCardInText('Quiero dragon fruit')?.word).toBe('DRAGON FRUIT')
    expect(sharedCardInText('BROCCOLI')?.word).toBe('BROCCOLI')
    expect(sharedCardInText('mangos')).toBeUndefined()
    expect(sharedCardInText('hello')).toBeUndefined()
  })

  it('Trace & sign offers the fruits and vegetables in its word picker', async () => {
    mount(<Trace />)
    const picker = screen.getByRole('combobox', { name: 'Pick a word' })
    await waitFor(() => expect(within(picker).getByRole('option', { name: /broccoli/i })).toBeInTheDocument())
    expect(within(picker).getByRole('group', { name: 'Vegetables' })).toBeInTheDocument()
    expect(within(picker).getAllByRole('option', { name: /^apple$/i })).toHaveLength(1)
  })
})

describe('foods, drinks and treats in Trace & sign', () => {
  it('offers all 21 foods, drinks and treats plus PEAS, LETTUCE and GREEN BEANS, each only once', async () => {
    mount(<Trace />)
    const picker = screen.getByRole('combobox', { name: 'Pick a word' })
    const foods = within(picker).getByRole('group', { name: 'Foods & Drinks' })
    const foodNames = ['water', 'juice', 'milk', 'coffee', 'soda pop', 'sandwich', 'soup', 'rice', 'eggs', 'hot dog', 'french fries', 'pizza', 'chicken nuggets', 'hamburger', 'taco', 'candy', 'chocolate', 'cookie', 'ice cream', 'lollipop', 'gummy bears']
    expect(foodNames).toHaveLength(21)
    for (const w of foodNames) expect(within(foods).getAllByRole('option', { name: new RegExp(`^${w}$`, 'i') })).toHaveLength(1)
    expect(within(foods).queryByRole('option', { name: /^soda$/i })).toBeNull()
    const veggies = within(picker).getByRole('group', { name: 'Vegetables' })
    for (const w of ['peas', 'lettuce', 'green beans']) expect(within(veggies).getAllByRole('option', { name: new RegExp(`^${w}$`, 'i') })).toHaveLength(1)
    const all = within(picker).getAllByRole('option').map((o) => o.textContent?.trim().toUpperCase())
    expect(new Set(all).size).toBe(all.length)
    for (const w of [...foodNames, 'peas', 'lettuce', 'green beans']) expect(all.filter((o) => o === w.toUpperCase())).toHaveLength(1)
  })
})
