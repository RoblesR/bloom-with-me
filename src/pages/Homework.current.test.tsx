import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { TopBarSlot } from '../components/TopBar'
import { MemoryRouter } from 'react-router-dom'
import { Homework } from './Homework'
import { advanceCurrentSet, currentSetKey, getCurrentSet } from '../lib/lessons/lessons'
import type { ChildProfile } from '../lib/profile/types'

const kid = { id: 'c1', name: 'Lia', sex: 'girl' } as unknown as ChildProfile
const adult = { id: 'p1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })

function Harness({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return <TopBarSlot.Provider value={slot}><div ref={setSlot} role="toolbar" aria-label="Page tools" /><main>{children}</main></TopBarSlot.Provider>
}
function mount(session: Partial<SessionValue> = {}, child: ChildProfile | null = kid) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child, setChild: () => {} }}><Harness><Homework /></Harness></CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
}
const weekBox = () => screen.getByRole('spinbutton') as HTMLInputElement
const markBtn = () => screen.queryByRole('button', { name: /mark as learned/i })

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => cleanup())

describe('per-child current set', () => {
  it('is stored as lessons:current:<childId>, defaults to 1, is capped at 40, and only moves one step', async () => {
    expect(currentSetKey('c1')).toBe('lessons:current:c1')
    expect(await getCurrentSet('c1')).toBe(1)
    expect(await advanceCurrentSet('c1')).toBe(2)
    expect(await getStore().get(currentSetKey('c1'))).toBe(2)
    await getStore().set(currentSetKey('c1'), 40)
    expect(await advanceCurrentSet('c1')).toBe(40)
    await getStore().set(currentSetKey('c1'), 'junk')
    expect(await getCurrentSet('c1')).toBe(1)
  })

  it('the page opens on the child\'s set and shows "Set N"; the Week box still works', async () => {
    await getStore().set(currentSetKey('c1'), 3)
    mount()
    await waitFor(() => expect(weekBox().value).toBe('3'))
    expect(screen.getByTestId('current-set')).toHaveTextContent('Set 3')
    fireEvent.change(weekBox(), { target: { value: '7' } })
    expect(weekBox().value).toBe('7')
    expect(screen.getByTestId('current-set')).toHaveTextContent('Set 3') // browsing does not move the child
  })

  it('kids (no grown-up session) and signer-only accounts never see the unlock button', async () => {
    mount({}); await screen.findByTestId('current-set')
    expect(markBtn()).toBeNull(); cleanup()
    mount({ parent: adult, isSigner: true }); await screen.findByTestId('current-set')
    expect(markBtn()).toBeNull()
  })

  it.each([['parent', {}], ['teacher', { isTeacher: true }], ['staff', { isStaff: true }], ['admin', { isAdmin: true }]])('%s sees it; a wrong grown-up answer does nothing, the right one moves to set+1 and saves it', async (_n, extra) => {
    mount({ parent: adult, ...extra })
    await screen.findByTestId('current-set')
    tap(markBtn()!)
    let dlg = screen.getByRole('dialog')
    fireEvent.change(within(dlg).getByLabelText('Answer'), { target: { value: '1' } })
    fireEvent.submit(dlg)
    expect(await getCurrentSet('c1')).toBe(1)
    const m = /what is (\d+) × (\d+)/.exec(screen.getByRole('dialog').textContent ?? '')!
    dlg = screen.getByRole('dialog')
    fireEvent.change(within(dlg).getByLabelText('Answer'), { target: { value: String(Number(m[1]) * Number(m[2])) } })
    fireEvent.submit(dlg)
    await waitFor(() => expect(screen.getByTestId('current-set')).toHaveTextContent('Set 2'))
    expect(await getCurrentSet('c1')).toBe(2)
    expect(weekBox().value).toBe('2')
    expect(screen.getByRole('status')).toHaveTextContent('Lia is now on set 2')
  })

  it('cancelling the confirm leaves the set alone; at set 40 there is no button', async () => {
    mount({ parent: adult })
    await screen.findByTestId('current-set')
    tap(markBtn()!); tap(screen.getByRole('button', { name: 'Cancel' }))
    expect(await getCurrentSet('c1')).toBe(1)
    cleanup()
    await getStore().set(currentSetKey('c1'), 40)
    mount({ parent: adult })
    await waitFor(() => expect(screen.getByTestId('current-set')).toHaveTextContent('Set 40'))
    expect(markBtn()).toBeNull()
  })

  it('no child chosen: no Set label and no unlock control', async () => {
    mount({ parent: adult }, null)
    await waitFor(() => expect(weekBox().value).toBe('1'))
    expect(screen.queryByTestId('current-set')).toBeNull(); expect(markBtn()).toBeNull()
  })
})
