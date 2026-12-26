import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Board } from './Board'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { I_WANT_STARTERS } from '../lib/board/starters'
import { addPhrase, listPhrases } from '../lib/phrases/phrases'
import { clearSharedCards, setSharedCards, type SharedCard } from '../lib/shared/sharedCards'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return <>
    <output data-testid="location">{location.pathname + location.search}</output>
    <button type="button" data-testid="forward" onClick={() => navigate(1)}>Forward</button>
  </>
}

function mount(start = '/board') {
  window.history.replaceState(null, '', '/')
  if (start !== '/') window.history.pushState(null, '', start)
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }
  render(<StrictMode><BrowserRouter><SessionContext.Provider value={value}>
    <Probe />
    <Routes>
      <Route path="/" element={<><h1>Home screen</h1><Link to="/board">Open board</Link></>} />
      <Route path="/board" element={<Board />} />
    </Routes>
  </SessionContext.Provider></BrowserRouter></StrictMode>)
}

const location = () => screen.getByTestId('location').textContent
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const sectionWords = () => [...screen.getByTestId('i-want-items').querySelectorAll('.phrase-btn')].map((b) => b.getAttribute('data-card-word'))
const open = async (id: string) => {
  tap(await screen.findByTestId('i-want-' + id))
  await waitFor(() => expect(screen.getByTestId('i-want-items')).toHaveAttribute('data-section', id))
  await waitFor(() => expect(location()).toBe('/board?section=' + id))
}
const browserBack = async () => { await act(async () => { window.history.back() }) }
const expectPicker = async () => {
  await waitFor(() => expect(screen.queryByTestId('i-want-items')).toBeNull())
  expect(location()).toBe('/board')
  expect(screen.queryByText('Home screen')).toBeNull()
  expect(screen.queryByTestId('talk-board-back')).toBeNull()
  for (const st of I_WANT_STARTERS) expect(screen.getByTestId('i-want-' + st.id)).toHaveAttribute('aria-pressed', 'false')
}

beforeEach(async () => {
  localStorage.clear()
  setStore(new MemoryStore())
  setGrownUpMode(false)
  clearSharedCards()
  await getStore().set('phrases', [])
})
afterEach(() => {
  cleanup()
  clearSharedCards()
  setGrownUpMode(false)
  window.history.replaceState(null, '', '/')
})

describe('Talk board back navigation', () => {
  it.each(I_WANT_STARTERS.map((s) => s.id))('Back arrow returns from %s to the starter picker, and the next browser Back goes Home', async (id) => {
    mount()
    await open(id)
    const back = within(screen.getByTestId('i-want-section')).getByRole('button', { name: 'Back to Talk board choices' })
    tap(back)
    await expectPicker()
    await browserBack()
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
  })

  it('browser Back returns from a section to the picker, and Forward reopens the section', async () => {
    mount()
    await waitFor(() => expect(location()).toBe('/board?section=want'))
    await browserBack()
    await expectPicker()

    await open('eat')
    await open('drink') // switching sections still takes only one Back to reach the picker
    await browserBack()
    await expectPicker()

    tap(screen.getByTestId('forward'))
    await waitFor(() => expect(screen.getByTestId('i-want-items')).toHaveAttribute('data-section', 'drink'))
    await browserBack()
    await expectPicker()
    await browserBack()
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
  })

  it('a direct link to a section also goes back to the picker', async () => {
    mount('/board?section=go')
    await waitFor(() => expect(screen.getByTestId('i-want-items')).toHaveAttribute('data-section', 'go'))
    await browserBack()
    await expectPicker()
  })
})

describe('Talk board: I want and starter pictures', () => {
  it('removes the built-in Car from I want on existing devices and keeps Help', async () => {
    await getStore().set('phrases', [
      { id: 'seed-car', text: 'Car', uses: 0, lastUsed: null, createdAt: 1, seedOf: 'Car' },
    ])
    localStorage.setItem('bloom:i-want-items:device', JSON.stringify({ want: ['Blanket'] }))
    setSharedCards([{ id: 'shared-car', word: 'CAR', category: 'other', published: true, signVerified: false, updatedAt: '' } as SharedCard])
    mount()
    await waitFor(() => expect(screen.getByTestId('i-want-items')).toHaveAttribute('data-section', 'want'))
    await waitFor(async () => expect((await listPhrases()).some((p) => p.id === 'seed-car')).toBe(false))
    expect(sectionWords()).toEqual(['Help', 'Blanket'])
    expect(screen.queryByRole('button', { name: /^car$/i })).toBeNull()
    expect(JSON.parse(localStorage.getItem('bloom:i-want-items:device')!)).toEqual({ want: ['Blanket'] })
  })

  it('keeps a Car card that a grown-up explicitly added to I want', async () => {
    localStorage.setItem('bloom:i-want-items:device', JSON.stringify({ want: ['Car'] }))
    mount()
    await waitFor(() => expect(sectionWords()).toEqual(['Help', 'Car']))
  })

  it('keeps a Car word that a grown-up saved themselves', async () => {
    await addPhrase('Car')
    mount()
    await waitFor(() => expect(sectionWords()).toEqual(['Help', 'Car']))
  })

  it('shows a distinct picture on every starter button and keeps kids mode view-only', async () => {
    mount()
    await screen.findByTestId('i-want-items')
    for (const st of I_WANT_STARTERS) {
      const button = screen.getByTestId('i-want-' + st.id)
      const icon = button.querySelector('svg[data-starter-icon]')
      expect(icon).toHaveAttribute('data-starter-icon', st.id)
      expect(icon).toHaveAttribute('aria-hidden', 'true')
    }
    expect(screen.queryByRole('button', { name: /add to i want/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^edit /i })).toBeNull()
  })
})
