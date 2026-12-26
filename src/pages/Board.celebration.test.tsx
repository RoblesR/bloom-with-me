import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Board } from './Board'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { saveCardAnimation, setCardLocked } from '../lib/board/cardMedia'
import { phrasePhotoKey } from '../lib/board/plan'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => <div data-testid="sign-panel-stub">signer</div> }))

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function mount(session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
}
const appleCard = async () => { tap(await screen.findByTestId('i-want-eat')); return (await screen.findAllByRole('button', { name: /^apple$/i })).find((b) => b.classList.contains('phrase-btn'))! }

beforeEach(async () => {
  localStorage.clear(); setStore(new MemoryStore()); setGrownUpMode(false)
  URL.createObjectURL = vi.fn(() => 'blob:apple-clip')
  URL.revokeObjectURL = vi.fn()
  await getStore().set('phrases', [{ id: 'a', text: 'Apple', uses: 0, lastUsed: null, createdAt: 1 }, { id: 'b', text: 'Banana', uses: 0, lastUsed: null, createdAt: 1 }])
})
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('card celebration dancing inside the card on the Talk board', () => {
  it('kid mode, locked card: tapping Apple plays the saved MP4 inside the Apple card (muted, inline, autoplay) with neon A P P L E', async () => {
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    await setCardLocked(phrasePhotoKey('Apple'), true)
    mount()
    const apple = await appleCard()
    tap(apple)
    const dance = await screen.findByTestId('card-celebration-incard')
    // Inside the Apple card itself, not a pop-up over the page.
    expect(apple).toContainElement(dance)
    expect(dance.closest('[data-testid="flip-card"]')).not.toBeNull()
    expect(dance.parentElement).not.toBe(document.body)
    expect(document.querySelector('.celebration-overlay')).toBeNull()
    const video = screen.getByTestId('celebration-video') as HTMLVideoElement
    expect(dance).toContainElement(video)
    expect(video).toHaveAttribute('src', 'blob:apple-clip')
    expect(video.muted).toBe(true)
    expect(video).toHaveAttribute('playsinline')
    expect(video).toHaveAttribute('autoplay')
    const letters = Array.from(screen.getByTestId('neon-word').querySelectorAll('.neon-letter')).map((e) => e.textContent)
    expect(letters).toEqual(['A', 'p', 'p', 'l', 'e'])
  })
  it('never covers the signer: the celebration stays in the tapped card, outside the picture + signer view', async () => {
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    mount()
    tap(await appleCard())
    const dance = await screen.findByTestId('card-celebration-incard')
    const signer = await screen.findByTestId('sign-panel-stub')
    const triple = signer.closest('.triple')!
    expect(triple).not.toBeNull()
    expect(triple.contains(dance)).toBe(false)
    expect(signer.contains(dance)).toBe(false)
    // Only the tapped card dances; other cards do not.
    expect(document.querySelectorAll('[data-testid="card-celebration-incard"]').length).toBe(1)
    const banana = (await screen.findAllByRole('button', { name: /^banana$/i })).find((b) => b.classList.contains('phrase-btn'))!
    expect(banana.querySelector('[data-testid="card-celebration-incard"]')).toBeNull()
    // Nothing is portalled onto the page on top of everything.
    expect(Array.from(document.body.children).some((el) => el.querySelector?.('[data-testid="card-celebration-incard"]') && !el.querySelector('.phrase-btn'))).toBe(false)
  })
  it('closes when the clip ends, and when tapped', async () => {
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    mount()
    tap(await appleCard())
    fireEvent.ended(await screen.findByTestId('celebration-video'))
    await waitFor(() => expect(screen.queryByTestId('card-celebration-incard')).toBeNull())
    tap(await appleCard())
    tap(await screen.findByTestId('card-celebration-incard'))
    await waitFor(() => expect(screen.queryByTestId('card-celebration-incard')).toBeNull())
  })
  it('cards without an animation show no celebration', async () => {
    mount()
    tap(await appleCard())
    await new Promise((r) => setTimeout(r, 40))
    expect(screen.queryByTestId('card-celebration-incard')).toBeNull()
  })
  it('reduced motion: the saved video still shows inside the card, the word is shown static', async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    mount()
    const apple = await appleCard()
    tap(apple)
    const dance = await screen.findByTestId('card-celebration-incard')
    expect(apple).toContainElement(dance)
    expect(dance).toHaveClass('is-reduced')
    expect(screen.getByTestId('celebration-video')).toBeInTheDocument()
    expect(screen.getByTestId('neon-word')).toHaveClass('is-static')
  })
})
