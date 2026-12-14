import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LocalSharedCards, clearSharedCards, setSharedCardsBackend } from './sharedCards'
import { MemoryStore, setStore } from '../storage/store'
import { SharedLibraryPage } from '../../components/SharedCards'
import { SessionContext, type SessionValue } from '../auth/Session'

vi.mock('../i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))

const ricardo = { id: 'r1', email: 'SR.Rich52@gmail.com', createdAt: 1 } as SessionValue['parent']
const session: SessionValue = { parent: ricardo, setParent: () => {}, isAdmin: false, signOut: async () => {} } as SessionValue
const png = () => new Blob(['p'], { type: 'image/png' })
const mp4 = () => new Blob(['v'], { type: 'video/mp4' })

beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()); setSharedCardsBackend(new LocalSharedCards(() => true)) })
afterEach(() => { cleanup(); clearSharedCards(); setSharedCardsBackend(null) })

const rowOf = (word: string) => screen.getAllByTestId('shared-row').find((r) => r.querySelector('strong')?.textContent === word)!

describe('shared cards list: photo and video clip checkmarks', () => {
  it('shows the photo check, the video clip check, both, or neither, from the same photo/clip paths the Edit dialog uses', async () => {
    const lib = new LocalSharedCards(() => true)
    setSharedCardsBackend(lib)
    const base = { definition: 'A test card.', category: 'vegetables' as const, published: true }
    await lib.save({ ...base, word: 'BOTH' }, { photo: png(), animation: mp4() })
    await lib.save({ ...base, word: 'PHOTOONLY' }, { photo: png() })
    await lib.save({ ...base, word: 'CLIPONLY' }, { animation: mp4() })
    await lib.save({ ...base, word: 'NEITHER' })
    render(<MemoryRouter><SessionContext.Provider value={session}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    await screen.findAllByTestId('shared-row')

    const both = rowOf('both')
    expect(within(both).getByRole('img', { name: 'Photo added' })).toBeInTheDocument()
    expect(within(both).getByRole('img', { name: 'Video clip added' })).toBeInTheDocument()
    expect(within(both).getByTestId('check-photo')).toHaveTextContent('✓ Photo added')

    const po = rowOf('photoonly')
    expect(within(po).getByRole('img', { name: 'Photo added' })).toBeInTheDocument()
    expect(within(po).queryByRole('img', { name: 'Video clip added' })).toBeNull()

    const co = rowOf('cliponly')
    expect(within(co).queryByRole('img', { name: 'Photo added' })).toBeNull()
    expect(within(co).getByRole('img', { name: 'Video clip added' })).toBeInTheDocument()

    const none = rowOf('neither')
    expect(within(none).queryByRole('img', { name: 'Photo added' })).toBeNull()
    expect(within(none).queryByRole('img', { name: 'Video clip added' })).toBeNull()
    expect(within(none).queryByTestId('media-checks')).toBeNull()
  })
})
