import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TripleOutput } from './TripleOutput'
import { planOutput } from '../lib/board/plan'
import { placeFor } from '../lib/board/places'
import { savePhoto } from '../lib/board/photos'
import { MemoryStore, setStore } from '../lib/storage/store'
import { SessionContext } from '../lib/auth/Session'
import { setGrownUpMode } from '../lib/board/boardAccess'

const said: string[] = []
vi.mock('../lib/i18n/say', () => ({
  sayPhrase: (t: string) => { said.push(t) },
  sayLine: () => {},
}))
// The real sign panel is covered elsewhere; here it just proves the sign channel got the same phrase.
vi.mock('./SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-panel">{text}</div> }))

beforeEach(() => { said.length = 0; localStorage.clear(); setStore(new MemoryStore()); URL.createObjectURL = vi.fn(() => 'blob:mine'); URL.revokeObjectURL = vi.fn() })
afterEach(() => { cleanup(); setGrownUpMode(false) })

const grownUp = { parent: { id: 'p1', email: 'a@b.c', createdAt: 1 }, setParent: () => {}, isAdmin: false, signOut: async () => {} }
// parentMode here means "grown-up mode unlocked by an allowed account" (Board does the gate).
const show = (phrase: string, parentMode = false) => { setGrownUpMode(parentMode); return render(<MemoryRouter><SessionContext.Provider value={grownUp}><TripleOutput phrase={phrase} nonce={1} parentMode={parentMode} /></SessionContext.Provider></MemoryRouter>) }

describe('place pictures on the board', () => {
  it('"I want to go to McDonald\'s" shows an original place badge with the name, plus voice and sign', async () => {
    show("I want to go to McDonald's")
    const badge = await screen.findByTestId('place-badge')
    expect(badge).toHaveAccessibleName("McDonald's, a place")
    expect(badge).toHaveTextContent("McDonald's")
    expect(badge.querySelector('svg')).not.toBeNull() // a generic burger icon, drawn here
    expect(badge.querySelector('img')).toBeNull() // no logo image anywhere
    expect(said).toEqual(["I want to go to McDonald's"]) // voice
    expect(screen.getByTestId('sign-panel')).toHaveTextContent("I want to go to McDonald's") // sign
  })

  it('other place phrases use the same pattern (park, store, Burger King)', () => {
    expect(placeFor('Do you want to go to the park?')).toMatchObject({ name: 'Park', icon: 'park' })
    expect(placeFor('We are going to the store')).toMatchObject({ name: 'Store', icon: 'store' })
    expect(placeFor('I want Burger King')).toMatchObject({ name: 'Burger King', letter: 'B' })
    const card = planOutput("I want to go to Wendy's").picture
    expect(card.kind === 'single' && card.card.place?.name).toBe("Wendy's")
  })

  it('choice phrases show a badge for each place and the choices still work', async () => {
    show("Do you want to go to McDonald's or Burger King?")
    const group = await screen.findByRole('group', { name: 'Choices' })
    expect(within(group).getAllByTestId('place-badge').map((b) => b.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("McDonald's"), expect.stringContaining('Burger King')]))
    expect(within(group).getByRole('button', { name: "Choose McDonald's" })).toBeInTheDocument()
    expect(said).toHaveLength(1)
    expect(screen.getByTestId('sign-panel')).toBeInTheDocument()
  })

  it('a phrase with no place keeps its current picture', async () => {
    const plan = planOutput('Are you hungry?')
    expect(plan.picture.kind === 'single' && plan.picture.card.place).toBeUndefined()
    show('Are you hungry?')
    await screen.findByTestId('sign-panel')
    expect(screen.queryByTestId('place-badge')).toBeNull()
    expect(document.querySelector('.triple-picture svg')).not.toBeNull() // the original pictogram
    expect(said).toEqual(['Are you hungry?'])
  })

  it('a grown-up\'s own photo wins over the badge', async () => {
    const plan = planOutput("I want to go to McDonald's")
    const key = plan.picture.kind === 'single' ? plan.picture.card.photoKey : ''
    await savePhoto(key, new Blob(['my photo'], { type: 'image/png' }))
    show("I want to go to McDonald's", true)
    await waitFor(() => expect(screen.getByRole('img', { name: "I want to go to McDonald's" })).toHaveAttribute('src', 'blob:mine'))
    expect(screen.queryByTestId('place-badge')).toBeNull()
    expect(screen.getByRole('button', { name: /choose a different picture/i })).toBeInTheDocument() // Grown-up mode swap is still there
  })

  it('Grown-up mode offers "Add my photo" on the badge, and the badge respects reduced motion', async () => {
    show("I want to go to McDonald's", true)
    await screen.findByTestId('place-badge')
    expect(screen.getByRole('button', { name: /choose a picture/i })).toBeInTheDocument()
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.place-badge-art\s*\{\s*animation: none/)
  })
})
