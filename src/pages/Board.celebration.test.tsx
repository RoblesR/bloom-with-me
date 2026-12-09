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
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function mount(session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Board /></SessionContext.Provider></MemoryRouter>)
}
const appleCard = async () => (await screen.findAllByRole('button', { name: /^apple$/i })).find((b) => b.classList.contains('phrase-btn'))!

beforeEach(async () => {
  localStorage.clear(); setStore(new MemoryStore()); setGrownUpMode(false)
  URL.createObjectURL = vi.fn(() => 'blob:apple-clip')
  URL.revokeObjectURL = vi.fn()
  await getStore().set('phrases', [{ id: 'a', text: 'Apple', uses: 0, lastUsed: null, createdAt: 1 }])
})
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('card celebration pop-up on the Talk board', () => {
  it('kid mode, locked card: tapping Apple plays the saved MP4 in a pop-up (muted, inline, autoplay) with neon A P P L E', async () => {
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    await setCardLocked(phrasePhotoKey('Apple'), true)
    mount()
    tap(await appleCard())
    const overlay = await screen.findByTestId('celebration-overlay')
    const video = screen.getByTestId('celebration-video') as HTMLVideoElement
    expect(overlay).toContainElement(video)
    expect(video).toHaveAttribute('src', 'blob:apple-clip')
    expect(video.muted).toBe(true)
    expect(video).toHaveAttribute('playsinline')
    expect(video).toHaveAttribute('autoplay')
    const letters = Array.from(screen.getByTestId('neon-word').querySelectorAll('.neon-letter')).map((e) => e.textContent)
    expect(letters).toEqual(['A', 'p', 'p', 'l', 'e'])
  })
  it('closes when the clip ends, and when tapped', async () => {
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    mount()
    tap(await appleCard())
    fireEvent.ended(await screen.findByTestId('celebration-video'))
    await waitFor(() => expect(screen.queryByTestId('celebration-overlay')).toBeNull())
    tap(await appleCard())
    tap(await screen.findByTestId('celebration-overlay'))
    await waitFor(() => expect(screen.queryByTestId('celebration-overlay')).toBeNull())
  })
  it('cards without an animation show no pop-up', async () => {
    mount()
    tap(await appleCard())
    await new Promise((r) => setTimeout(r, 40))
    expect(screen.queryByTestId('celebration-overlay')).toBeNull()
  })
  it('reduced motion: the saved video still shows, the word is shown static', async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    await saveCardAnimation(phrasePhotoKey('Apple'), new Blob([new Uint8Array(20)], { type: 'video/mp4' }))
    mount()
    tap(await appleCard())
    await screen.findByTestId('celebration-overlay')
    expect(screen.getByTestId('celebration-video')).toBeInTheDocument()
    expect(screen.getByTestId('neon-word')).toHaveClass('is-static')
  })
})
