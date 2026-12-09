import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { CardPictureControls } from './CardPictureControls'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { MemoryStore, setStore } from '../lib/storage/store'
import { planOutput } from '../lib/board/plan'
import { saveCardAnimation, setCardLocked } from '../lib/board/cardMedia'
import { isCreator } from '../lib/board/creator'

const acct = (email: string) => ({ id: email, email, createdAt: 1 }) as SessionValue['parent']
const card = planOutput('Apple', null).picture
const appleCard = card.kind === 'single' ? card.card : card.cards[0]

function mount(email: string | null, extra: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: email ? acct(email) : null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...extra }
  render(<SessionContext.Provider value={value}><CardPictureControls card={appleCard} /></SessionContext.Provider>)
}

beforeEach(async () => {
  setStore(new MemoryStore()); setGrownUpMode(true)
  await saveCardAnimation(appleCard.photoKey, new Blob([new Uint8Array(10)], { type: 'video/mp4' }))
  await setCardLocked(appleCard.photoKey, true)
})
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('creator-only unlock of a locked-in celebration', () => {
  it('the creator is sr.rich52@gmail.com, matched case-insensitively', () => {
    expect(isCreator({ email: 'sr.rich52@gmail.com' })).toBe(true)
    expect(isCreator({ email: ' SR.Rich52@gmail.com ' })).toBe(true)
    expect(isCreator({ email: 'sir.rich52@gmail.com' })).toBe(false)
    expect(isCreator(null)).toBe(false)
  })
  it('the creator sees the unlock toggle on a locked card', async () => {
    mount('sr.rich52@gmail.com', { isAdmin: true })
    expect(await screen.findByTestId('picture-locked')).toBeInTheDocument()
    expect(await screen.findByTestId('creator-unlock')).toBeInTheDocument()
  })
  it.each([['parent', 'mom@example.com', {}], ['teacher', 't@example.com', { isTeacher: true }], ['staff', 's@example.com', { isStaff: true }], ['other admin', 'boss@example.com', { isAdmin: true }]])(
    '%s sees the lock but no unlock and no animation controls', async (_n, email, extra) => {
      mount(email, extra)
      expect(await screen.findByTestId('picture-locked')).toBeInTheDocument()
      await new Promise((r) => setTimeout(r, 20))
      expect(screen.queryByTestId('creator-unlock')).toBeNull()
      expect(screen.queryByRole('button', { name: /unlock/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /animation/i })).toBeNull()
    })
  it('kids see no controls at all', async () => {
    mount(null)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('card-picture-controls')).toBeNull()
  })
  it('unlocked: only the creator gets the neon word editor', async () => {
    await setCardLocked(appleCard.photoKey, false)
    mount('sr.rich52@gmail.com', { isAdmin: true })
    expect(await screen.findByTestId('neon-word-input')).toBeInTheDocument()
    cleanup()
    mount('mom@example.com')
    await waitFor(() => expect(screen.getByRole('button', { name: /Take a photo/ })).toBeInTheDocument())
    expect(screen.queryByTestId('neon-word-input')).toBeNull()
  })
})
