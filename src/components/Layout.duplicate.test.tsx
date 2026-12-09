import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from './Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { listPhrases, type SavedPhrase } from '../lib/phrases/phrases'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
const adult = { id: 'u1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })

function mount(session: Partial<SessionValue>) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Layout nav={[]}><p>page</p></Layout></SessionContext.Provider></MemoryRouter>)
}
async function speak(text: string) {
  tap(screen.getByRole('button', { name: /type a phrase/i }))
  fireEvent.change(screen.getByPlaceholderText(/restroom/i), { target: { value: text } })
  tap(screen.getByRole('button', { name: 'Speak' }))
}
const seed = (rows: Array<[string, string]>) => getStore().set('phrases', rows.map(([id, text], i) => ({ id, text, uses: 0, lastUsed: null, createdAt: i } as SavedPhrase)))

beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()) })
afterEach(() => cleanup())

describe('adding a card that already exists', () => {
  it('a grown-up typing a phrase that is already saved gets no save or replace prompt; it plays as the existing card', async () => {
    await seed([['a', "Do you want to go to McDonald's?"]])
    mount({ parent: adult })
    await speak('do you want to go to mcdonalds')
    await screen.findByRole('dialog', { name: /saying: do you want to go to mcdonalds/i })
    await new Promise((r) => setTimeout(r, 80))
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
    expect(screen.queryByText(/already been added/i)).toBeNull()
    expect((await listPhrases()).map((p) => p.text)).toEqual(["Do you want to go to McDonald's?"])
  })
  it('a new phrase still gets the normal add prompt', async () => {
    await seed([['a', 'Are you hungry?']])
    mount({ parent: adult })
    await speak('I want juice')
    expect(await screen.findByText('Add this to your saved phrases?')).toBeInTheDocument()
  })
  it('kids (signed out) never get a prompt for a phrase that is already saved', async () => {
    await seed([['a', "Do you want to go to McDonald's?"]])
    mount({})
    await speak("Do you want to go to McDonald's")
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(/already been added/i)).toBeNull()
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
  })
})
