import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { SessionContext } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { addChild } from '../lib/profile/children'
import type { ChildProfile } from '../lib/profile/types'
import { LocalClassroom } from '../lib/classroom/backend'
import { rememberClassroom } from '../lib/classroom/lastClassroom'
import { KidsSignIn } from './KidsSignIn'

vi.mock('../lib/board/speech', () => ({ speak: vi.fn((_t: string, o?: { onEnd?: () => void }) => { o?.onEnd?.(); return true }), speechAvailable: () => false, KID_RATE: 0.8, pickVoice: () => undefined }))
vi.mock('../lib/i18n/voice', async (orig) => ({ ...(await orig<typeof import('../lib/i18n/voice')>()), sayQueue: vi.fn(async () => {}), speakOne: vi.fn(async () => {}) }))

const ctxStub = new Proxy({}, { get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 0 }) : () => {}), set: () => true })
HTMLCanvasElement.prototype.getContext = (() => ctxStub) as unknown as HTMLCanvasElement['getContext']

let current: ChildProfile | null = null
const session = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); current = null })
afterEach(() => { cleanup(); localStorage.clear() })

function ui(backend?: LocalClassroom) {
  return render(
    <SessionContext.Provider value={session}>
      <CurrentChildContext.Provider value={{ child: current, setChild: (c) => { current = c } }}>
        <MemoryRouter initialEntries={['/kids']}>
          <Routes>
            <Route path="/kids" element={<KidsSignIn backend={backend} />} />
            <Route path="/board" element={<p>Talk board</p>} />
            <Route path="/login" element={<p>Grown-up sign in</p>} />
          </Routes>
        </MemoryRouter>
      </CurrentChildContext.Provider>
    </SessionContext.Provider>,
  )
}

describe('Kids sign-in', () => {
  it('never asks for an email, and tells a grown-up to add the child when this device has no profiles', async () => {
    ui()
    expect(await screen.findByRole('heading', { name: /no kids on this device yet/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/email/i)).toBeNull()
    expect(screen.getByRole('link', { name: 'Grown-up sign in' })).toHaveAttribute('href', '/login?grownup=1')
  })

  it('lets a child pick their family profile with no grown-up session and no email', async () => {
    await addChild('parent-1', { name: 'Jayden', sex: 'boy' })
    ui()
    fireEvent.click(await screen.findByRole('button', { name: "I'm Jayden" }))
    expect(await screen.findByText('Talk board')).toBeInTheDocument()
    expect(current?.name).toBe('Jayden')
    expect(localStorage.getItem('bloom:childId')).toBe(current!.id)
    expect(screen.queryByLabelText(/email/i)).toBeNull()
  })

  it('in classroom mode, uses the existing photo-card and secret-picture check, not an email', async () => {
    const backend = new LocalClassroom(() => 'teacher-1')
    const room = await backend.createClassroom('Room 4')
    await backend.join({ code: room.joinCode, childId: 'c_e', displayName: 'Eva', consent: true, picturePassword: 'car' })
    rememberClassroom(room.id)
    ui(backend)
    fireEvent.click(await screen.findByRole('button', { name: 'Eva' }))
    expect(screen.getByRole('heading', { name: /which picture is yours/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/email/i)).toBeNull()
    const group = screen.getByRole('group', { name: 'Pick your favorite picture' })
    const wrong = [...group.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') !== 'Car')!
    fireEvent.click(wrong)
    expect(screen.getByRole('status')).toHaveTextContent(/try again/i)
    fireEvent.click(screen.getByRole('button', { name: 'Car' }))
    expect(await screen.findByRole('heading', { name: "Eva's turn" })).toBeInTheDocument()
  })
})
