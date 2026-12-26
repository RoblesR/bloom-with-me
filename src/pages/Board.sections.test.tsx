import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Board } from './Board'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { builtinPhotoInText } from '../lib/cards/builtinPhotos'
import { builtInDefinition } from '../lib/cards/definitions'
import { combineStarterWithCard } from '../lib/board/starters'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function mount(session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
}
const words = () => [...document.querySelectorAll('.phrase-btn')].map((b) => b.getAttribute('data-card-word'))
const open = async (id: string) => { tap(await screen.findByTestId(`i-want-${id}`)); await waitFor(() => expect(screen.getByTestId('i-want-items')).toHaveAttribute('data-section', id)) }

beforeEach(async () => {
  localStorage.clear(); setStore(new MemoryStore()); setGrownUpMode(false)
  // A tablet saved before the reorganization: old sentence starter cards plus a grown-up's own phrase.
  await getStore().set('phrases', [
    { id: 'a', text: 'Time for school.', uses: 0, lastUsed: null, createdAt: 5, seedOf: 'Time for school.' },
    { id: 'b', text: 'Does something hurt?', uses: 0, lastUsed: null, createdAt: 4, seedOf: 'Does something hurt?' },
    { id: 'c', text: "Do you want to go to Wienerschnitzel?", uses: 0, lastUsed: null, createdAt: 3, seedOf: "Do you want to go to Wienerschnitzel?" },
    { id: 'd', text: 'Do you need to go to the restroom?', uses: 0, lastUsed: null, createdAt: 2 },
    { id: 'e', text: 'Grandma is coming over', uses: 0, lastUsed: null, createdAt: 1 },
  ])
})
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('Talk board: each starter owns only its own flashcards', () => {
  it('old sentence cards are pruned; a grown-up custom phrase stays in More cards', async () => {
    mount()
    await screen.findByTestId('i-want-items')
    await waitFor(() => expect(screen.getByRole('button', { name: /^grandma is coming over/i })).toBeInTheDocument())
    for (const re of [/^time for school/i, /^does something hurt/i, /do you want to go to wienerschnitzel/i, /do you need to go to the restroom/i]) {
      expect(screen.queryByRole('button', { name: re })).toBeNull()
    }
    expect(within(screen.getByTestId('more-cards')).getByRole('button', { name: /^grandma is coming over/i })).toBeInTheDocument()
    expect(screen.queryByTestId('food-section')).toBeNull() // no separate Food section below
  })

  it('shows exactly the matching cards for every starter', async () => {
    mount()
    await screen.findByTestId('i-want-items')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual(['Help', 'Car'])
    await open('go')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual(['Park', 'Store', 'School', 'Home', 'Outside', 'Restroom', "McDonald's", 'Burger King', 'Wienerschnitzel', "Raising Cane's", 'El Pescador'])
    await open('feel')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual(['Happy', 'Sad', 'Mad', 'Angry', 'Tired', 'Sleepy', 'Hungry', 'Thirsty', 'Scared', 'Excited', 'Sick', 'Hurt'])
    await open('play')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual(['Play'])
    await open('drink')
    await waitFor(() => expect(words()).toContain('Water'))
    for (const d of ['Water', 'Milk', 'Juice', 'Soda Pop']) expect(words()).toContain(d)
    expect(words()).not.toContain('Soda')
    expect(words()).not.toContain('Pizza')
    await open('eat')
    await waitFor(() => expect(words()).toContain('Pizza'))
    expect(words()).toContain('Apple')
    for (const d of ['Water', 'Milk', 'Juice', 'Soda Pop', 'Coffee']) expect(words()).not.toContain(d)
    for (const other of ['Car', 'Tired', "McDonald's", 'Restroom']) expect(words()).not.toContain(other)
    await open('watch')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual([])
    await open('see')
    expect(words().filter((w) => w !== 'Grandma is coming over')).toEqual([])
  })

  it('tapping a card in a section says that section\'s sentence, and a More cards phrase is never glued to a starter', async () => {
    mount()
    await open('go')
    tap(document.querySelector('.phrase-btn[data-card-word="School"]') as HTMLElement)
    expect(await screen.findByRole('region', { name: /saying: I want to go to school/i })).toBeInTheDocument()
    await open('eat')
    await screen.findByRole('button', { name: /^grandma is coming over/i })
    tap(screen.getByRole('button', { name: /^grandma is coming over/i }))
    expect(await screen.findByRole('region', { name: /saying: Grandma is coming over/i })).toBeInTheDocument()
  })

  it('kids mode stays view-only: no add box and no edit controls', async () => {
    mount()
    await screen.findByTestId('i-want-items')
    expect(screen.queryByRole('button', { name: /add to i want/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^edit /i })).toBeNull()
  })
})

describe('short-title cards keep their picture, definition and sentence', () => {
  const pics: Record<string, string> = {
    School: 'school', Home: 'home', Park: 'park', Store: 'store', "McDonald's": 'mcdonalds', 'Burger King': 'burger-king',
    Wienerschnitzel: 'wienerschnitzel', "Raising Cane's": 'raising-canes', 'El Pescador': 'el-pescador', Car: 'car', Play: 'play',
    Happy: 'happy', Sad: 'sad', Mad: 'mad', Angry: 'angry', Tired: 'tired', Sleepy: 'sleepy', Hungry: 'hungry', Thirsty: 'thirsty',
    Scared: 'scared', Excited: 'excited', Sick: 'sick', Hurt: 'hurt', Water: 'water', Milk: 'milk', Juice: 'juice', 'Soda Pop': 'soda-pop',
  }
  it('every short-title card with a built-in 3D card resolves to it and has a flip-back definition', () => {
    for (const [w, f] of Object.entries(pics)) {
      expect(builtinPhotoInText(w), w).toBe(`/cards/${f}-card.webp`)
      expect(builtInDefinition(w), w).toBeTruthy()
    }
    // Restroom, Outside and Help have no built-in 3D card yet; they still have a definition (or the gentle fallback) on the back.
    for (const w of ['Restroom', 'Outside', 'Help']) expect(builtInDefinition(w), w).toBeTruthy()
  })
  it('I want to go sentences', () => {
    const go = (t: string) => combineStarterWithCard('I want to go to', t)
    expect(go('Home')).toBe('I want to go home')
    expect(go('Outside')).toBe('I want to go outside')
    expect(go('School')).toBe('I want to go to school')
    for (const r of ["McDonald's", 'Burger King', 'Wienerschnitzel', "Raising Cane's", 'El Pescador']) expect(go(r)).toBe(`I want to go to ${r}`)
    expect(go('Park')).toBe('I want to go to the park')
    expect(go('Store')).toBe('I want to go to the store')
    expect(go('Restroom')).toBe('I want to go to the restroom')
  })
})
