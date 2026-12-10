import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Layout } from './Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { listCustomWords } from '../lib/lessons/customWords'
import { listPhrases } from '../lib/phrases/phrases'
import { sayPhrase } from '../lib/i18n/say'

vi.mock('../lib/i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const teacher = { id: 't1', email: 't@school.org', createdAt: 1 } as SessionValue['parent']
function mount(session: Partial<SessionValue>) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<MemoryRouter><SessionContext.Provider value={value}><Layout nav={[]}><p>page</p></Layout></SessionContext.Provider></MemoryRouter>)
}
beforeEach(() => { localStorage.clear(); setStore(new MemoryStore()); vi.mocked(sayPhrase).mockClear() })
afterEach(() => cleanup())

describe('Text to talk is not Text to assignment', () => {
  it('Text to talk speaks and shows the phrase but creates no custom word, assignment, day set or saved card', async () => {
    mount({ parent: teacher, isTeacher: true })
    expect(screen.getByRole('heading', { name: 'Text to talk', hidden: true })).toBeInTheDocument()
    tap(screen.getByRole('button', { name: /type a phrase/i }))
    fireEvent.change(screen.getByPlaceholderText(/restroom/i), { target: { value: 'please sit down' } })
    tap(screen.getByRole('button', { name: 'Speak' }))
    await screen.findByRole('dialog', { name: /saying: please sit down/i })
    expect(sayPhrase).toHaveBeenCalledWith('please sit down', 'both', expect.anything())
    expect(await listCustomWords()).toEqual([])
    const keys = await getStore().keys('')
    expect(keys.filter((k) => k.startsWith('lessons:'))).toEqual([]) // no assignment, day set or custom word
    expect(await listPhrases().then((l) => l.some((p) => p.text === 'please sit down'))).toBe(false) // not saved without a Yes
    expect(screen.queryByTestId('custom-word-dialog')).toBeNull()
  })
  it('Text to assignment is a separate, teacher-only box; a parent only sees Text to talk', () => {
    mount({ parent: teacher, isTeacher: true })
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.getByTestId('text-to-assignment')).toBeInTheDocument()
    expect(screen.getByTestId('text-to-talk').contains(screen.getByTestId('text-to-assignment'))).toBe(false)
    cleanup()
    mount({ parent: null })
    expect(screen.getByTestId('text-to-talk')).toBeInTheDocument()
    expect(screen.queryByTestId('text-to-assignment')).toBeNull()
  })
})
