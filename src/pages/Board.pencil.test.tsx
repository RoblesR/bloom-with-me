import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Board } from './Board'
import { Layout } from '../components/Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const account = { id: 'u1', email: 'a@b.c' } as SessionValue['parent']

function mount(session: Partial<SessionValue>) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Layout nav={[]}><Routes><Route path="*" element={<Board />} /></Routes></Layout></SessionContext.Provider></MemoryRouter>)
}
async function speak(text: string) {
  tap(screen.getByRole('button', { name: /type a phrase/i }))
  fireEvent.change(screen.getByPlaceholderText(/restroom/i), { target: { value: text } })
  tap(screen.getByRole('button', { name: 'Speak' }))
}
const cardButton = async (re: RegExp) => (await screen.findAllByRole('button', { name: re })).find((b) => b.classList.contains('phrase-btn'))!
const passGate = () => {
  const dlg = screen.getByRole('dialog', { name: /grown-ups only/i })
  const m = /what is (\d+) × (\d+)/.exec(dlg.textContent ?? '')!
  fireEvent.change(within(dlg).getByLabelText('Answer'), { target: { value: String(Number(m[1]) * Number(m[2])) } })
  fireEvent.submit(dlg)
}

beforeEach(async () => { localStorage.clear(); setStore(new MemoryStore()); setGrownUpMode(false); await getStore().set('phrases', [{ id: 'x1', text: 'Hello there friend', uses: 0, lastUsed: null, createdAt: 1 }, { id: 'x2', text: 'Good morning sunshine', uses: 0, lastUsed: null, createdAt: 2 }]) })
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('pencil on saved cards', () => {
  it.each([['parent', {}], ['teacher', { isTeacher: true }], ['staff', { isStaff: true }], ['admin', { isAdmin: true }]])('%s accounts see a ✏️ on each saved card', async (_n, extra) => {
    mount({ parent: account, ...extra })
    await screen.findAllByRole('listitem')
    const pencils = screen.getAllByRole('button', { name: /^edit /i })
    expect(pencils.length).toBeGreaterThan(0)
    expect(pencils[0]).toHaveTextContent('✏️')
    expect(pencils[0].closest('.phrase-box')).not.toBeNull()
  })
  it('kids and signer-only accounts see no pencil and no Remove', async () => {
    mount({})
    await screen.findAllByRole('listitem')
    expect(screen.queryAllByRole('button', { name: /^edit /i })).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: /^remove/i })).toHaveLength(0)
    cleanup()
    mount({ parent: account, isSigner: true })
    await screen.findAllByRole('listitem')
    expect(screen.queryAllByRole('button', { name: /^edit /i })).toHaveLength(0)
  })
  it('the pencil asks the grown-up question when edit mode is off, then opens the card edit controls', async () => {
    mount({ parent: account })
    const btn = await cardButton(/hello there friend/i)
    tap(screen.getByRole('button', { name: `Edit ${within(btn).getAllByText(/hello there friend/i)[0].textContent}` }))
    expect(screen.getByRole('dialog', { name: /grown-ups only/i })).toBeInTheDocument()
    passGate()
    await screen.findByTestId('card-edit-controls')
    expect(screen.getByLabelText('Edited phrase')).toBeInTheDocument()
    expect(within(screen.getByTestId('card-edit-controls')).getByRole('button', { name: /^remove/i })).toBeInTheDocument()
  })
  it('edit mode off: tapping the card plays it (speak/sign/picture), no edit controls, no save prompt', async () => {
    mount({ parent: account })
    tap(await cardButton(/hello there friend/i))
    expect(await screen.findByRole('region', { name: /saying:/i })).toBeInTheDocument()
    expect(screen.queryByTestId('card-edit-controls')).toBeNull()
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
  })
  it('edit mode on: tapping the card box opens its edit controls', async () => {
    mount({ parent: account })
    await screen.findAllByRole('listitem')
    tap(screen.getByRole('button', { name: /edit cards, pictures and signs/i }))
    passGate()
    await screen.findByText(/edit mode is on/i)
    tap(await cardButton(/hello there friend/i))
    expect(await screen.findByTestId('card-edit-controls')).toBeInTheDocument()
  })
})

describe('save prompt only for brand-new phrases', () => {
  it('a leftover save prompt from typing a new phrase goes away when a saved card is tapped', async () => {
    mount({ parent: account })
    await speak('I want juice please')
    await screen.findByTestId('save-phrase-prompt')
    tap(await cardButton(/hello there friend/i))
    await waitFor(() => expect(screen.queryByTestId('save-phrase-prompt')).toBeNull())
  })
  it('re-tapping a saved card never shows the save prompt, even for a grown-up', async () => {
    mount({ parent: account })
    for (let i = 0; i < 3; i++) tap(await cardButton(/hello there friend/i))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('save-phrase-prompt')).toBeNull()
  })
  it('after a grown-up saves a new phrase it appears on the board with a pencil', async () => {
    await getStore().set('phrases', [])
    mount({ parent: account })
    await speak('I want juice please')
    tap(await screen.findByRole('button', { name: 'Yes' }))
    expect(await screen.findByRole('button', { name: 'Edit I want juice please' })).toBeInTheDocument()
  })
})
