import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { TripleOutput } from './TripleOutput'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { setCardLocked } from '../lib/board/cardMedia'
import type { SignSource } from '../lib/sign/signSource'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))
vi.mock('./WordTraceLine', () => ({ WordTraceLine: () => <div data-testid="trace-stub" /> }))

const creator = { id: 'r', email: 'SR.rich52@gmail.com', createdAt: 1 } as SessionValue['parent']
const source: SignSource = { id: 't', resolve: async () => null, list: async () => [] }
function session(parent: SessionValue['parent'], extra: Partial<SessionValue> = {}): SessionValue {
  return { parent, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...extra }
}
beforeEach(async () => { setStore(new MemoryStore()); localStorage.clear(); setGrownUpMode(false); await setCardLocked('phrase-apple', true) })
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('lock controls live outside the card face', () => {
  it('homework word view: lock label and creator unlock are under the tracing section, not in the card; Flip stays on the card', async () => {
    render(<MemoryRouter><SessionContext.Provider value={session(creator, { isAdmin: true })}><WordLoopView word="APPLE" source={source} pauseMs={0} speak={(_t, _r, e) => e()} languages={() => ['en']} announceLetters={false} /></SessionContext.Provider></MemoryRouter>)
    const zone = await screen.findByTestId('below-trace-controls')
    await waitFor(() => expect(zone.querySelector('[data-testid="picture-locked"]')).not.toBeNull())
    expect(zone.querySelector('[data-testid="creator-unlock"]')).not.toBeNull()
    const card = document.querySelector('article.word-card')!
    expect(card.querySelector('[data-testid="picture-locked"]')).toBeNull()
    const trace = document.querySelector('.trace-section')!
    expect(trace.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Flip the apple card' }).closest('.flip-card')).not.toBeNull()
  })
  it('Talk board card view: picture/lock controls are below the card grid, not inside the picture card', async () => {
    render(<MemoryRouter><SessionContext.Provider value={session(creator, { isAdmin: true })}><TripleOutput phrase="Apple" nonce={1} /></SessionContext.Provider></MemoryRouter>)
    const zone = await screen.findByTestId('below-card-controls')
    const triple = document.querySelector('section.triple')!
    expect(triple.querySelector('[data-testid="card-picture-controls"]')).toBeNull()
    await waitFor(() => expect(zone.querySelector('[data-testid="picture-locked"]')).not.toBeNull())
    expect(triple.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
