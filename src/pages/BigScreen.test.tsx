import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { BigScreen } from './BigScreen'
import { MemoryStore, setStore } from '../lib/storage/store'
import { LocalClassroom } from '../lib/classroom/backend'

vi.mock('../lib/board/speech', () => ({ speak: vi.fn((_t: string, o?: { onEnd?: () => void }) => { o?.onEnd?.(); return true }), speechAvailable: () => false, KID_RATE: 0.8, pickVoice: () => undefined }))
import { speak } from '../lib/board/speech'
vi.mock('../lib/i18n/voice', async (orig) => ({ ...(await orig<typeof import('../lib/i18n/voice')>()), sayQueue: vi.fn(async () => {}), speakOne: vi.fn(async () => {}) }))
import { sayQueue } from '../lib/i18n/voice'

// jsdom has no 2D canvas: give the tracer a no-op context.
const ctxStub = new Proxy({}, { get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 0 }) : () => {}), set: () => true })
HTMLCanvasElement.prototype.getContext = (() => ctxStub) as unknown as HTMLCanvasElement['getContext']

let backend: LocalClassroom
let roomId = ''
beforeEach(async () => {
  setStore(new MemoryStore())
  backend = new LocalClassroom(() => 'parent-1')
  const room = await backend.createClassroom('Room 4')
  roomId = room.id
  await backend.join({ code: room.joinCode, childId: 'c_j', displayName: 'Jayden', consent: true })
  await backend.join({ code: room.joinCode, childId: 'c_e', displayName: 'Eva', consent: true, picturePassword: 'car' })
  await backend.join({ code: room.joinCode, childId: 'c_m', displayName: 'Mia', consent: true })
  await backend.setConsent(roomId, 'c_m', false)
  vi.mocked(speak).mockClear()
  vi.mocked(sayQueue).mockClear()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const ui = (idleMs = 60_000) => render(
  <MemoryRouter><Layout nav={[]} kiosk><BigScreen backend={backend} classroomId={roomId} idleMs={idleMs} /></Layout></MemoryRouter>,
)
// top-bar buttons need a deliberate tap; keyboard-style activation (detail 0) is allowed
const press = (el: Element) => fireEvent.click(el, { detail: 0 })

describe('big-screen classroom', () => {
  it('shows a roster of consented students only', async () => {
    ui()
    await screen.findByRole('button', { name: 'Jayden' })
    expect(screen.getByRole('button', { name: 'Eva' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mia' })).toBeNull()
  })

  it('call up highlights the card and speaks the invitation', async () => {
    ui()
    await screen.findByRole('button', { name: 'Jayden' })
    fireEvent.change(screen.getByLabelText('Call up a student'), { target: { value: 'c_j' } })
    expect(screen.getByRole('button', { name: 'Jayden, called up' })).toHaveClass('called')
    expect(sayQueue).toHaveBeenCalledWith([{ text: 'Hey Jayden, come show what you learned!', lang: 'en' }])
  })

  it('tap your card, run the session, log it, and "Done" returns to the roster', async () => {
    ui()
    press(await screen.findByRole('button', { name: 'Jayden' }))
    expect(await screen.findByRole('heading', { name: "Jayden's turn" })).toBeInTheDocument()
    press(screen.getByRole('button', { name: /signs/i }))
    press(screen.getByRole('button', { name: /did it/i }))
    await waitFor(async () => expect(await backend.listDemos(roomId, 0)).toHaveLength(1))
    const [d] = await backend.listDemos(roomId, 0)
    expect(d).toMatchObject({ childId: 'c_j', activity: 'signs', outcome: 'success', items: ['HELLO'] })
    press(screen.getByRole('button', { name: /needs help/i }))
    await waitFor(async () => expect(await backend.listDemos(roomId, 0)).toHaveLength(2))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    press(screen.getByRole('button', { name: /done, great job/i }))
    expect(screen.getByRole('status')).toHaveTextContent('Done, great job, Jayden!')
    act(() => { vi.advanceTimersByTime(3000) })
    expect(await screen.findByRole('list', { name: 'Class roster' })).toBeInTheDocument()
  })

  it('favorite-picture check: the right picture opens the session', async () => {
    ui()
    press(await screen.findByRole('button', { name: 'Eva' }))
    expect(screen.getByRole('heading', { name: /which picture is yours/i })).toBeInTheDocument()
    press(screen.getByRole('button', { name: 'Car' }))
    expect(await screen.findByRole('heading', { name: "Eva's turn" })).toBeInTheDocument()
  })

  it('returns to the roster after inactivity', async () => {
    ui(5_000)
    press(await screen.findByRole('button', { name: 'Jayden' }))
    await screen.findByRole('heading', { name: "Jayden's turn" })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    act(() => { vi.advanceTimersByTime(4_000) })
    fireEvent.pointerDown(window) // activity restarts the countdown
    act(() => { vi.advanceTimersByTime(4_000) })
    expect(screen.getByRole('heading', { name: "Jayden's turn" })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1_500) })
    expect(await screen.findByRole('list', { name: 'Class roster' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: "Jayden's turn" })).toBeNull()
  })
})
