import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Sideboard } from './Sideboard'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { talkLabel } from '../lib/roles/talkLabel'
import { STAFF_ROLE_LABEL } from '../lib/roles/types'
import { resetUiLang, setUiLang } from '../lib/i18n/ui'
import { MemoryStore, setStore } from '../lib/storage/store'

const adult = { id: 'p1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
function mount(s: Partial<SessionValue>) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...s }
  render(<SessionContext.Provider value={value}><Sideboard onSubmit={() => {}} /></SessionContext.Provider>)
}
const panel = () => document.getElementById('sideboard')!

beforeEach(() => { localStorage.clear(); resetUiLang(); setStore(new MemoryStore()) })
afterEach(() => { cleanup(); resetUiLang() })

describe('talk screen label by role', () => {
  it('parents and signed-out visitors: "Talk to your child"', () => {
    expect(talkLabel({ signedIn: true })).toBe('Talk to your child')
    expect(talkLabel({ signedIn: false, isAdmin: true })).toBe('Talk to your child')
    mount({ parent: adult })
    expect(panel()).toHaveAttribute('aria-label', 'Talk to your child')
    expect(panel().querySelector('h2')).toHaveTextContent('Talk to your child')
  })
  it.each([['staff / BII', { isStaff: true }], ['teacher', { isTeacher: true }], ['admin', { isAdmin: true }]])('%s: "Talk to your student" in the heading and the panel name', (_n, extra) => {
    mount({ parent: adult, ...extra })
    expect(panel()).toHaveAttribute('aria-label', 'Talk to your student')
    expect(panel().querySelector('h2')).toHaveTextContent('Talk to your student')
    expect(screen.queryByText('Talk to your child')).toBeNull()
  })
  it('is translated (draft) in the app language', () => {
    setUiLang('es')
    mount({ parent: adult })
    expect(panel().querySelector('h2')).toHaveTextContent('Habla con tu hijo/a')
    cleanup(); mount({ parent: adult, isStaff: true })
    expect(panel().querySelector('h2')).toHaveTextContent('Habla con tu estudiante')
  })
  it('BII is a staff-type role option with a full name', () => {
    expect(STAFF_ROLE_LABEL.bii).toBe('Behavioral interventionist (BII)')
  })
})
