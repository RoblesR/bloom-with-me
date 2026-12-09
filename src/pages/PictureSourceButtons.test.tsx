import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Homework } from './Homework'
import { WordLoopView } from '../components/WordLoopView'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { TopBarSlot } from '../components/TopBar'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setGrownUpMode } from '../lib/board/boardAccess'
import type { SignSource } from '../lib/sign/signSource'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))
vi.mock('../components/WordTraceLine', () => ({ WordTraceLine: () => <div data-testid="trace-stub" /> }))

const adult = { id: 'p1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
function withSession(ui: ReactNode, session: Partial<SessionValue>) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  return <MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: null, setChild: () => {} }}><Harness>{ui}</Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>
}
/** Image file inputs inside a container, in DOM order, with whether each opens the camera. */
const imageInputs = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLInputElement>('input[type="file"]'))
    .filter((i) => i.accept === 'image/*')
    .map((i) => ({ label: i.getAttribute('aria-label') ?? i.parentElement?.textContent?.trim() ?? '', camera: i.getAttribute('capture') === 'environment' }))

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); setGrownUpMode(false) })
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('picture sources: Take a photo first (camera), Choose a picture second (library)', () => {
  it('Homework "Edit this week" AddCard: the old "Photo" input is replaced by Take a photo then Choose a picture', async () => {
    render(withSession(<Homework />, { parent: adult }))
    tap(await screen.findByRole('button', { name: 'Edit this week' }))
    const form = (await screen.findAllByLabelText('New word'))[0].closest('form')!
    expect(within(form).queryByText('Photo')).toBeNull()
    const inputs = imageInputs(form)
    expect(inputs.map((i) => i.camera)).toEqual([true, false])
    expect(form.textContent!.indexOf('Take a photo')).toBeLessThan(form.textContent!.indexOf('Choose a picture'))
  })

  it('Homework word card: grown-ups get Take a photo (camera) then Choose a picture, before the celebration animation button', async () => {
    const source: SignSource = { id: 't', resolve: async () => null, list: async () => [] }
    render(withSession(<WordLoopView word="APPLE" source={source} pauseMs={0} speak={(_t, _r, e) => e()} languages={() => ['en']} announceLetters={false} />, { parent: adult }))
    const controls = await screen.findByTestId('card-picture-controls')
    const buttons = within(controls).getAllByRole('button').map((b) => b.textContent?.replace(/ for .*/, '').trim())
    expect(buttons.indexOf('Take a photo')).toBe(0)
    expect(buttons.findIndex((b) => b?.startsWith('Choose a'))).toBe(1)
    const inputs = imageInputs(controls)
    expect(inputs.map((i) => i.camera)).toEqual([true, false])
    // animation controls are untouched and come after the picture controls
    const anim = screen.getByTestId('word-animation-controls')
    expect(controls.compareDocumentPosition(anim) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(controls).queryByRole('button', { name: /animation/i })).toBeNull()
  })

  it('Homework word card: kids see no picture controls', async () => {
    const source: SignSource = { id: 't', resolve: async () => null, list: async () => [] }
    render(withSession(<WordLoopView word="APPLE" source={source} pauseMs={0} speak={(_t, _r, e) => e()} languages={() => ['en']} announceLetters={false} />, {}))
    await screen.findByTestId('word-card-art')
    await waitFor(() => expect(screen.queryByTestId('card-picture-controls')).toBeNull())
  })
})
