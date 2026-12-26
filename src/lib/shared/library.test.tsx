import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LocalSharedCards, MAX_SHARED_WORD, clearSharedCards, refreshSharedCards, setSharedCardsBackend } from './sharedCards'
import { LIBRARY_GROUPS, builtInLibrary, mergeLibrary } from './library'
import { isLibraryOnlyWord } from './libraryWords'
import { DEFINITIONS } from '../cards/definitions'
import { CARD_LIBRARY } from '../lessons/lessons'
import { NUMBER_WORDS } from '../lessons/numbers'
import { ABC_PAIRS } from '../lessons/abc'
import { SEED_PHRASES } from '../phrases/phrases'
import { FOOD_ITEMS, foodItemsFor } from '../board/foodGroups'
import { loadPool } from '../lessons/daily'
import { MemoryStore, getStore, setStore } from '../storage/store'
import { SharedLibraryPage } from '../../components/SharedCards'
import { WordPicture } from '../../components/WordPicture'
import { SessionContext, type SessionValue } from '../auth/Session'
import { Board } from '../../pages/Board'

vi.mock('./cardPhoto', () => ({ frontPhotoInfo: async (blob: Blob) => ({ blob, printed: false }) }))
vi.mock('../i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

const ricardo = { id: 'r1', email: 'SR.Rich52@gmail.com', createdAt: 1 } as SessionValue['parent']
const family = { id: 'p2', email: 'mom@example.com', createdAt: 1 } as SessionValue['parent']
const session = (parent: SessionValue['parent']): SessionValue => ({ parent, setParent: () => {}, isAdmin: false, signOut: async () => {} } as SessionValue)
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '')
let lib: LocalSharedCards
let creator = true
beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn(); localStorage.clear(); setStore(new MemoryStore()); creator = true; lib = new LocalSharedCards(() => creator); setSharedCardsBackend(lib) })
afterEach(() => { cleanup(); clearSharedCards(); setSharedCardsBackend(null) })

const page = () => render(<MemoryRouter><SessionContext.Provider value={session(ricardo)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
const rowFor = (label: string) => screen.getAllByRole('listitem').find((r) => r.querySelector('strong')?.textContent === label)!

describe('the built-in library list', () => {
  it('covers every built-in card: food starters, lesson cards, numbers, ABC pairs, starter phrases, everyday words; each once', () => {
    const cards = builtInLibrary()
    const words = new Set(cards.map((c) => norm(c.word)))
    expect(words.size).toBe(cards.length)
    for (const f of FOOD_ITEMS) expect(words, f.text).toContain(norm(f.text))
    for (const c of [...CARD_LIBRARY.food, ...CARD_LIBRARY.animals, ...CARD_LIBRARY.places]) expect(words, c.word).toContain(c.word)
    for (const w of NUMBER_WORDS) expect(words).toContain(w)
    for (const p of ABC_PAIRS) expect(words).toContain(norm(p))
    for (const p of SEED_PHRASES) expect(words, p).toContain(norm(p))
    // every hand-written definition belongs to some card (older spellings of "bell pepper" and "McDonald's" are aliases)
    for (const k of Object.keys(DEFINITIONS)) if (!['GREENBELLPEPPER', 'PEPPER', 'DOYOUWANTTOGOTOMCDONALDSORBURGERKING', 'DOYOUWANTTOGOTOMCDONALDS', 'DOYOUWANTTOGOTOBURGERKING', 'MCDONALDS', 'BURGERKING', 'WIENERSCHNITZEL', 'RAISINGCANES', 'DOYOUWANTTOGOTOWIENERSCHNITZEL', 'DOYOUWANTTOGOTORAISINGCANES', 'ELPESCADOR', 'DOYOUWANTTOGOTOELPESCADOR', 'AVOCADO', 'HAPPY', 'SAD', 'MAD', 'ANGRY', 'TIRED', 'SLEEPY', 'HUNGRY', 'THIRSTY', 'SCARED', 'EXCITED', 'SICK', 'HURT'].includes(k)) expect(words, k).toContain(k)
    const g = (id: string) => cards.filter((c) => c.group === id).length
    expect(g('numbers')).toBe(20); expect(g('letters')).toBe(26); expect(g('pets')).toBe(2); expect(g('animals')).toBe(11); expect(g('farm')).toBe(10); expect(g('birds')).toBe(5); expect(g('reptiles')).toBe(6); expect(g('places')).toBe(5)
    expect(cards.find((c) => c.word === 'DOG')).toMatchObject({ group: 'pets' })
    expect(cards.find((c) => c.word === 'CAT')).toMatchObject({ group: 'pets' })
    expect(cards.find((c) => c.word === 'GORILLA')).toMatchObject({ group: 'animals' })
    expect(cards.find((c) => c.word === 'WATER')).toMatchObject({ group: 'drinks', category: 'home' })
    expect(cards.find((c) => c.word === 'SODA POP')).toMatchObject({ group: 'drinks' })
    expect(cards.find((c) => c.word === 'SODA')).toBeUndefined()
  })
  it('every card that can be saved fits the shared_cards word rule; the ones over 24 letters are marked, not shortened', () => {
    for (const c of builtInLibrary()) {
      if (c.blocked) { expect(c.word.length).toBeGreaterThan(MAX_SHARED_WORD); continue }
      expect(c.word, c.display).toMatch(/^[A-Z]+( [A-Z]+)*$/)
      expect(c.word.length).toBeLessThanOrEqual(MAX_SHARED_WORD)
      expect(c.definition.trim().length).toBeGreaterThan(0) // a definition is required to publish, so a built-in one is pre-filled
    }
    expect(builtInLibrary().filter((c) => c.blocked).map((c) => c.display).sort()).toEqual(['Do you need to go to the restroom?', 'Do you want to go outside?', 'Do you want to go to Burger King?', 'Do you want to go to El Pescador?', "Do you want to go to McDonald's?", "Do you want to go to Raising Cane's?", 'Do you want to go to Wienerschnitzel?'])
  })
  it('merges shared_cards rows by word; rows with no built-in card stay in the list under their food group', async () => {
    await lib.save({ word: 'water', definition: 'Wet.', category: 'home', published: true })
    await lib.save({ word: 'acorn squash', definition: 'A squash.', category: 'vegetables', published: true })
    const m = mergeLibrary(await lib.list())
    expect(m.find((e) => e.word === 'WATER')).toMatchObject({ builtIn: true, group: 'drinks' })
    expect(m.find((e) => e.word === 'WATER')!.row).toBeTruthy()
    expect(m.find((e) => e.word === 'ACORN SQUASH')).toMatchObject({ builtIn: false, group: 'vegetables' })
    expect(m.filter((e) => e.word === 'WATER')).toHaveLength(1)
    expect(m.find((e) => e.word === 'DOG')!.row).toBeUndefined()
    expect(LIBRARY_GROUPS.length).toBe(new Set(LIBRARY_GROUPS.map((x) => x.id)).size)
  })
})

describe('/shared-cards lists every card and lets the creator attach media to a built-in one', () => {
  it('lists built-in cards that have no row yet (water, dog, seven, A a), with search and group filters', async () => {
    page()
    await screen.findByTestId('library-summary')
    for (const l of ['water', 'dog', 'seven', 'A a', 'pizza', 'Are you hungry?']) expect(rowFor(l), l).toBeTruthy()
    expect(rowFor('water')).toHaveTextContent('Built-in · no photo or clip yet')
    fireEvent.change(screen.getByLabelText('Search cards'), { target: { value: 'wat' } })
    expect(screen.getAllByRole('listitem').map((r) => r.querySelector('strong')?.textContent)).toEqual(expect.arrayContaining(['water', 'watermelon']))
    expect(screen.queryByText('dog')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search cards'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Show group'), { target: { value: 'pets' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Show group'), { target: { value: 'animals' } })
    // COW and HORSE are listed once, under Farm Animals; DOG and CAT are listed under Pets.
    expect(screen.getAllByRole('listitem')).toHaveLength(11)
    fireEvent.change(screen.getByLabelText('Show group'), { target: { value: 'farm' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    fireEvent.change(screen.getByLabelText('Show group'), { target: { value: 'all' } })
    fireEvent.change(screen.getByLabelText('Search cards'), { target: { value: 'zzzz' } })
    expect(screen.getByTestId('library-empty')).toBeInTheDocument()
  })
  it('the "missing a photo" filter hides cards that already have one', async () => {
    await lib.save({ word: 'dog', definition: 'A pet.', category: 'other', published: true }, { photo: new Blob(['p'], { type: 'image/png' }) })
    page()
    await screen.findByTestId('library-summary')
    fireEvent.change(screen.getByLabelText('Search cards'), { target: { value: 'dog' } })
    expect(rowFor('dog')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Show cards'), { target: { value: 'no-photo' } })
    expect(screen.queryByText('dog')).toBeNull()
  })
  it('Edit on a built-in card opens the same dialog, pre-filled; saving a photo and a clip creates the shared_cards row and the list shows both checks', async () => {
    page()
    await screen.findByTestId('library-summary')
    fireEvent.click(within(rowFor('water')).getByRole('button', { name: /^Edit/ }))
    const dlg = await screen.findByTestId('shared-card-dialog')
    expect((within(dlg).getByLabelText('Shared word') as HTMLInputElement).value).toBe('WATER')
    expect((within(dlg).getByLabelText('Definition') as HTMLTextAreaElement).value).toMatch(/clear drink/)
    expect((within(dlg).getByLabelText('Group') as HTMLSelectElement).value).toBe('home')
    fireEvent.change(within(dlg).getByLabelText('Shared animation'), { target: { files: [new File(['x'], 'water.mp4', { type: 'video/mp4' })] } })
    fireEvent.change(within(dlg).getByLabelText('Shared photo'), { target: { files: [new File(['x'], 'water.gif', { type: 'image/gif' })] } })
    await waitFor(() => expect(within(dlg).getByTestId('file-status-photo')).toBeInTheDocument())
    fireEvent.click(within(dlg).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(screen.queryByTestId('shared-card-dialog')).toBeNull())
    const row = lib.rows.find((r) => r.word === 'WATER')!
    expect(row).toMatchObject({ published: true, category: 'home' })
    expect(row.photoPath).toBeTruthy(); expect(row.animationPath).toBeTruthy()
    await waitFor(() => expect(within(rowFor('water')).getByTestId('check-photo')).toBeInTheDocument())
    expect(within(rowFor('water')).getByTestId('check-clip')).toBeInTheDocument()
    expect(within(rowFor('water')).getByRole('button', { name: /^Unpublish/ })).toBeInTheDocument()
  })
  it('a card whose name is over 24 letters is listed but cannot be edited, with the reason', async () => {
    page()
    await screen.findByTestId('library-summary')
    const row = rowFor('Do you want to go outside?')
    expect(row).toHaveTextContent('longer than 24 letters')
    expect(within(row).queryByRole('button')).toBeNull()
  })
  it('a family (not the creator) sees the read-only Flashcard Library: cards to browse and flip, no edit / publish / delete / new controls', async () => {
    render(<MemoryRouter><SessionContext.Provider value={session(family)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    await screen.findByTestId('browse-summary')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Flashcard Library')
    expect(screen.getAllByTestId('library-browse-card').length).toBe(builtInLibrary().length)
    for (const n of [/^Edit/, /^Delete/, /^Publish/, /^Unpublish/, /New shared card/]) expect(screen.queryByRole('button', { name: n })).toBeNull()
    expect(screen.queryByText(/Only the Bloom creator/)).toBeNull()
  })
  it('signed out: the Flashcard Library still browses, and tapping a card opens it big with a Trace & sign link and Flip', async () => {
    render(<MemoryRouter><SessionContext.Provider value={session(null)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    await screen.findByTestId('browse-summary')
    fireEvent.change(screen.getByLabelText('Show group'), { target: { value: 'farm' } })
    expect(screen.getAllByTestId('library-browse-card')).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Open the cow card' }))
    const dlg = await screen.findByTestId('library-card-dialog')
    expect(within(dlg).getByRole('link', { name: /Trace & sign cow/ })).toHaveAttribute('href', '/trace?word=COW')
    expect(within(dlg).getByRole('button', { name: 'Flip the cow card' })).toBeInTheDocument()
    expect(within(dlg).queryByRole('button', { name: /^Edit/ })).toBeNull()
    fireEvent.click(within(dlg).getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('library-card-dialog')).toBeNull()
  })
  it('the creator still gets the manage list with Edit', async () => {
    page()
    await screen.findByTestId('library-summary')
    expect(screen.queryByTestId('flashcard-library-browse')).toBeNull()
    expect(within(rowFor('water')).getByRole('button', { name: /^Edit/ })).toBeInTheDocument()
  })
})

describe('media saved on a built-in card shows where that card lives', () => {
  const photo = () => new Blob(['x'], { type: 'image/png' })
  beforeEach(async () => {
    await lib.save({ word: 'water', definition: 'Water is the clear drink that helps when you are thirsty.', category: 'home', published: true }, { photo: photo() })
    await lib.save({ word: 'dog', definition: 'A furry pet that barks and wags its tail.', category: 'other', published: true }, { photo: photo() })
    await lib.save({ word: 'seven', definition: 'Seven is one more than six.', category: 'other', published: true }, { photo: photo() })
    await lib.save({ word: 'are you hungry', definition: 'Hungry means your tummy is empty and wants food.', category: 'other', published: true }, { photo: photo() })
    creator = false
    await refreshSharedCards()
  })
  it('Talk board: Water (Home food) shows the photo, and no extra Dog / Seven / phrase cards are added', async () => {
    await getStore().set('phrases', [{ id: 'a', text: 'Are you hungry?', uses: 0, lastUsed: null, createdAt: 1, seedOf: 'Are you hungry?' }])
    render(<MemoryRouter><SessionContext.Provider value={session(family)}><Board /></SessionContext.Provider></MemoryRouter>)
    const home = await screen.findByTestId('food-group-home')
    const water = await waitFor(() => { const b = within(home).getAllByRole('button', { name: /^water/i }); expect(b).toHaveLength(1); return b[0] })
    await waitFor(() => expect(water.closest('.flip-card')!.querySelector('img.card-photo-fg')).not.toBeNull())
    expect(screen.queryByRole('button', { name: /^dog/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^seven/i })).toBeNull()
    expect(screen.getAllByRole('button', { name: /^are you hungry/i }).length).toBe(1)
    const hungry = screen.getByRole('button', { name: /^are you hungry/i })
    await waitFor(() => expect(hungry.closest('.flip-card')!.querySelector('img.card-photo-fg')).not.toBeNull())
  })
  it('foodItemsFor: a shared Water card replaces the starter but keeps its drink picture', async () => {
    const [w] = foodItemsFor('home', [], (await lib.list()).filter((c) => c.word === 'WATER'))
    expect(w).toMatchObject({ text: 'Water', pictogram: 'drink' })
    expect(foodItemsFor('home', [], (await lib.list()).filter((c) => c.word === 'WATER')).filter((f) => f.text === 'Water')).toHaveLength(1)
  })
  it('lessons: the word picture shows the photo for animals and numbers; the daily words pool does not gain dog / seven / phrases', async () => {
    for (const w of ['DOG', 'SEVEN']) {
      const { unmount } = render(<WordPicture word={w} />)
      await waitFor(() => expect(screen.getByTestId('word-photo')).toBeInTheDocument())
      unmount()
    }
    const pool = await loadPool()
    for (const w of ['DOG', 'SEVEN', 'ARE YOU HUNGRY']) expect(pool).not.toContain(w)
    expect(pool).toContain('APPLE')
    expect(isLibraryOnlyWord('Dog')).toBe(true); expect(isLibraryOnlyWord('Pizza')).toBe(false)
  })
  it('a Food card saved in the library still joins the daily words like the produce cards do', async () => {
    creator = true
    await lib.save({ word: 'pizza', definition: 'Pizza is round and cheesy.', category: 'fast', published: true })
    await refreshSharedCards()
    expect(await loadPool()).toContain('PIZZA')
  })
})
