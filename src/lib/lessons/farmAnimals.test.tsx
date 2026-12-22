import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FARM_ANIMAL_WORDS } from './farmAnimals'
import { ZOO_ANIMAL_WORDS } from './zooAnimals'
import { Homework } from '../../pages/Homework'
import { Trace } from '../../pages/Trace'
import { Layout } from '../../components/Layout'
import { MemoryStore, setStore } from '../storage/store'
import { builtInDefinition } from '../cards/definitions'
import { translate } from '../i18n/translations'
import { builtinPhotoInText, builtinPhotoUrl } from '../cards/builtinPhotos'
import { builtInLibrary } from '../shared/library'

vi.mock('../i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()) })
afterEach(() => { cleanup() })

const TEN = ['COW', 'PIG', 'HORSE', 'SHEEP', 'CHICKEN', 'ROOSTER', 'DUCK', 'GOAT', 'DONKEY', 'TURKEY']

describe('Farm Animals flashcards', () => {
  it('has the 10 farm animals, each with a built-in picture, definition and ES/ZH names', () => {
    expect([...FARM_ANIMAL_WORDS]).toEqual(TEN)
    for (const w of TEN) {
      expect(builtinPhotoUrl(w), w).toBe(`/cards/${w.toLowerCase()}-card.webp`)
      expect(builtInDefinition(w), w).toBeTruthy()
      expect(translate(w.toLowerCase(), 'es'), w).toBeTruthy()
      expect(translate(w.toLowerCase(), 'zh'), w).toBeTruthy()
    }
    expect(builtinPhotoUrl('cows')).toBe('/cards/cow-card.webp')
    expect(builtinPhotoInText('I see a horse')).toBe('/cards/horse-card.webp')
    expect(builtinPhotoInText('chicken nuggets')).toBe('/cards/chicken-nuggets-card.webp')
  })

  it('Trace & sign picker lists Farm Animals once each, with no duplicates anywhere in the picker', () => {
    render(<MemoryRouter><Layout nav={[]}><Trace /></Layout></MemoryRouter>)
    const picker = screen.getByLabelText('Pick a word') as HTMLSelectElement
    const farm = within(picker).getByRole('group', { name: 'Farm Animals' })
    expect(within(farm).getAllByRole('option').map((o) => o.textContent?.toUpperCase())).toEqual(TEN)
    const all = Array.from(picker.querySelectorAll('option')).map((o) => o.value).filter(Boolean)
    expect(all.length).toBe(new Set(all).size)
  })

  it('Homework shows a Farm Animals panel even when signed out, and tapping one starts practice', () => {
    render(<MemoryRouter><Homework /></MemoryRouter>)
    const panel = screen.getByTestId('farm-panel')
    const items = within(panel).getAllByRole('listitem')
    expect(items.map((b) => b.getAttribute('aria-label')?.toUpperCase())).toEqual(TEN)
    fireEvent.click(within(panel).getByRole('listitem', { name: 'pig' }))
    // Practice for PIG opens (the word loop starts by getting the word ready).
    expect(screen.queryByTestId('farm-panel')).toBeNull()
    expect(screen.getByText('Getting the word ready…')).toBeInTheDocument()
  })

  it('Flashcard Library lists each farm animal once under Farm Animals, and never again under Animals', () => {
    const lib = builtInLibrary()
    const farm = lib.filter((c) => c.group === 'farm').map((c) => c.word)
    expect(farm.sort()).toEqual([...TEN].sort())
    for (const w of TEN) expect(lib.filter((c) => c.word === w), w).toHaveLength(1)
    for (const w of ZOO_ANIMAL_WORDS) expect(farm).not.toContain(w)
    const words = lib.map((c) => c.word)
    expect(words.length).toBe(new Set(words).size)
  })
})
