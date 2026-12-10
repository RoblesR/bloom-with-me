import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Board } from './Board'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function mount(session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
}
beforeEach(async () => {
  localStorage.clear(); setStore(new MemoryStore()); setGrownUpMode(false)
  await getStore().set('phrases', [
    { id: 'a', text: 'Are you hungry?', uses: 0, lastUsed: null, createdAt: 3, seedOf: 'Are you hungry?' },
    { id: 'b', text: 'Do you want to play?', uses: 0, lastUsed: null, createdAt: 2 },
    { id: 'c', text: 'Pizza', uses: 0, lastUsed: null, createdAt: 1 },
  ])
})
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('Talk board: one Food section with four subgroups', () => {
  it('shows Food as its own section with Fast food, Home food, Fruits and Candy; saved food cards are inside it, other cards stay outside', async () => {
    mount()
    const food = await screen.findByTestId('food-section')
    for (const id of ['fast', 'home', 'fruits', 'candy']) expect(within(food).getByTestId(`food-group-${id}`)).toBeInTheDocument()
    expect(within(screen.getByTestId('food-group-home')).getByRole('button', { name: /^are you hungry/i })).toBeInTheDocument()
    expect(within(screen.getByTestId('food-group-fast')).getByRole('button', { name: /^pizza$/i })).toBeInTheDocument()
    const main = screen.getByRole('list', { name: 'Saved phrases, most used first' })
    expect(within(main).getByRole('button', { name: /^do you want to play/i })).toBeInTheDocument()
    expect(within(main).queryByRole('button', { name: /^(are you hungry|pizza)/i })).toBeNull() // nothing food is scattered outside Food
  })
  it('each subgroup can be browsed on its own', async () => {
    mount()
    await screen.findByTestId('food-section')
    tap(screen.getByTestId('food-tab-fruits'))
    expect(screen.getByTestId('food-group-fruits')).toBeInTheDocument()
    expect(screen.queryByTestId('food-group-fast')).toBeNull()
    expect(within(screen.getByTestId('food-group-fruits')).getByRole('button', { name: /^mango$/i })).toBeInTheDocument()
    tap(screen.getByTestId('food-tab-candy'))
    expect(within(screen.getByTestId('food-group-candy')).getByRole('button', { name: /^chocolate$/i })).toBeInTheDocument()
  })
  it('a starter food card still gives all three channels: voice, sign and picture', async () => {
    mount()
    await screen.findByTestId('food-section')
    await waitFor(() => expect(within(screen.getByTestId('food-group-candy')).getByRole('button', { name: /^candy$/i })).toBeInTheDocument())
    tap(within(screen.getByTestId('food-group-candy')).getByRole('button', { name: /^candy$/i }))
    const out = await screen.findByRole('region', { name: /saying: candy/i }).catch(() => screen.getByLabelText(/saying: candy/i))
    expect(out).toBeInTheDocument()
    expect(within(out).getByRole('heading', { name: 'Picture', hidden: true })).toBeInTheDocument() // picture
    expect(screen.getByTestId('sign-slot')).toHaveTextContent('Candy') // sign
    const { sayPhrase } = await import('../lib/i18n/say')
    expect(sayPhrase).toHaveBeenCalled() // voice
  })
})
