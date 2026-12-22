import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { ParentAccount } from './lib/auth/auth'

const h = vi.hoisted(() => {
  const state = {
    session: null as null | { id: string; email: string; createdAt: number },
    role: 'parent' as 'parent' | 'teacher' | 'staff' | 'admin' | 'signer',
    listeners: new Set<(p: unknown) => void>(),
    refresh: null as null | (() => Promise<unknown>),
  }
  const signOut = vi.fn(async () => { state.session = null })
  const stopFamilySync = vi.fn(async () => {})
  return { state, signOut, stopFamilySync }
})

vi.mock('./lib/cloud/cloud', async (orig) => {
  const actual = await orig<typeof import('./lib/cloud/cloud')>()
  return {
    ...actual,
    cloudConfigured: true,
    auth: {
      mode: 'supabase',
      current: async () => h.state.session,
      refresh: () => (h.state.refresh ? h.state.refresh() : Promise.resolve(h.state.session)),
      onChange: (cb: (p: unknown) => void) => { h.state.listeners.add(cb); return () => { h.state.listeners.delete(cb) } },
      signOut: h.signOut,
      signInWithPassword: async () => { throw new Error('unused') },
      setPassword: async () => {},
      requestMagicLink: async () => ({ email: 'x' }),
      verify: async () => { throw new Error('unused') },
    },
    checkAdmin: async () => h.state.role === 'admin',
    checkSigner: async () => h.state.role === 'signer',
    checkTeacher: async () => h.state.role === 'teacher',
    checkRoles: async () => (h.state.role === 'staff' ? { teacher: false, staff: true, bii: false } : { teacher: false, staff: false, bii: false }),
    startPublicSync: () => {},
    startFamilySync: async () => {},
    stopFamilySync: h.stopFamilySync,
    setCurrentUser: () => {},
    onPulled: () => () => {},
    onSyncStatus: (l: (s: string) => void) => { l('synced'); return () => {} },
  }
})

import App from './App'

const who: ParentAccount = { id: 'u1', email: 'person@example.com', createdAt: 0 }
function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname + l.search}</output> }
const mount = (url = '/') => render(<MemoryRouter initialEntries={[url]}><App /><Where /></MemoryRouter>)
const where = () => screen.getByTestId('where').textContent

beforeEach(() => { localStorage.clear(); h.state.session = who; h.state.role = 'parent'; h.state.listeners.clear(); h.state.refresh = null; h.signOut.mockClear(); h.stopFamilySync.mockClear() })
afterEach(() => cleanup())

const ROLES = [
  ['parent', null],
  ['teacher', 'Classroom'],
  ['staff', 'Staff dashboard'],
  ['admin', 'Upload ASL clip'],
  ['signer', null],
] as const

describe('sign-in is restored when the app starts', () => {
  it.each(ROLES)('%s: a saved session is restored on reload, with the role-specific menu', async (role, link) => {
    h.state.role = role
    mount('/')
    await screen.findByRole('button', { name: 'Sign out' })
    if (link) await screen.findByRole('link', { name: link })
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Grown-up sign in' })).toBeNull()
  })

  it('a gated page waits for the restore instead of flashing the login, then opens', async () => {
    mount('/settings')
    expect(screen.getByText('Checking your sign-in…')).toBeInTheDocument()
    expect(screen.queryByText('Who is signing in?')).toBeNull()
    await screen.findByRole('heading', { name: 'Grown-up settings' })
    expect(screen.queryByText('Who is signing in?')).toBeNull()
  })

  it('an admin opening an admin page is never told "Bloom team only" while the admin check runs', async () => {
    h.state.role = 'admin'
    mount('/admin/signers')
    expect(screen.queryByText('Bloom team only')).toBeNull()
    await waitFor(() => expect(screen.queryByText(/Checking your (sign-in|access)/)).toBeNull())
    expect(screen.queryByText('Bloom team only')).toBeNull()
  })

  it('with no saved session a gated page shows the login', async () => {
    h.state.session = null
    mount('/settings')
    await screen.findByText('Who is signing in?')
  })
})

describe('when the session ends on its own', () => {
  it('a refresh failure sends a grown-up to the login with the expired message and the page to return to', async () => {
    mount('/settings')
    await screen.findByRole('heading', { name: 'Grown-up settings' })
    act(() => { h.state.session = null; h.state.listeners.forEach((l) => l(null)) })
    await screen.findByText('Your sign-in expired, please sign in again.')
    expect(where()).toBe('/login?reason=expired&next=%2Fsettings')
  })

  it('a signer is sent to the signer login, back to the word they were on', async () => {
    h.state.role = 'signer'
    mount('/settings')
    await screen.findByRole('button', { name: 'Sign out' })
    await waitFor(() => expect(localStorage.getItem('bloom:login-kind')).toBe('signer'))
    act(() => { h.state.session = null; h.state.listeners.forEach((l) => l(null)) })
    await screen.findByText('Your sign-in expired, please sign in again.')
    expect(where()).toBe('/signer/login?reason=expired&next=%2Fsettings')
  })

  it('waking the tablet with a dead session shows the same prompt; waking offline keeps the sign-in', async () => {
    mount('/settings')
    await screen.findByRole('heading', { name: 'Grown-up settings' })
    h.state.refresh = async () => { throw new Error('Failed to fetch') }
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve() })
    expect(screen.queryByText('Your sign-in expired, please sign in again.')).toBeNull()
    expect(where()).toBe('/settings')
    h.state.refresh = async () => null
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    try { await screen.findByText('Your sign-in expired, please sign in again.') } catch (e) { console.log('WHERE', where(), document.body.textContent?.slice(0, 400)); throw e }
    expect(where()).toContain('reason=expired')
  })
})

describe('Sign out is easy to find and ends everything on this device', () => {
  it.each(ROLES)('%s: top-bar Sign out clears the session and the cached role state', async (role, link) => {
    h.state.role = role
    localStorage.setItem('bloom:childId', 'kid1')
    localStorage.setItem('bloom:clip-resume', JSON.stringify({ word: 'APPLE', signLanguage: 'asl', path: '/trace?word=APPLE' }))
    mount('/')
    if (link) await screen.findByRole('link', { name: link })
    else await screen.findByRole('button', { name: 'Sign out' })
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('link', { name: 'Grown-up sign in' })
    expect(h.signOut).toHaveBeenCalledTimes(1)
    expect(h.stopFamilySync).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('bloom:childId')).toBeNull()
    expect(localStorage.getItem('bloom:clip-resume')).toBeNull()
    expect(localStorage.getItem('bloom:login-kind')).toBeNull()
    for (const gone of ['Upload ASL clip', 'Signers admin', 'Classroom', 'Staff dashboard', 'Children', 'Settings'] as const) {
      expect(screen.queryByRole('link', { name: gone })).toBeNull()
    }
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    expect(where()).toBe('/')
  })

  it('after signing out, an admin page asks for sign-in instead of showing admin content', async () => {
    h.state.role = 'admin'
    mount('/')
    await screen.findByRole('link', { name: 'Upload ASL clip' })
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('link', { name: 'Grown-up sign in' })
    act(() => { /* an old tab's token event after sign-out must not resurrect anything */ h.state.listeners.forEach((l) => l(null)) })
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    expect(screen.queryByText(/expired/)).toBeNull()
  })

  it('is also in the phone More menu', async () => {
    mount('/')
    await screen.findByRole('button', { name: 'Sign out' })
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const panel = document.getElementById('topbar-more') as HTMLElement
    expect(within(panel).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})

describe('Flashcard Library is in the menu for everyone', () => {
  it.each([['signed out', null], ['a family', who]] as const)('%s: More / menu lists Flashcard Library once, and /shared-cards opens without the login', async (_who, sess) => {
    h.state.session = sess
    mount('/shared-cards')
    await screen.findByTestId('flashcard-library-browse')
    expect(screen.queryByText('Who is signing in?')).toBeNull()
    const links = within(screen.getByRole('banner')).getAllByRole('link', { name: 'Flashcard Library' })
    expect(links.length).toBeGreaterThan(0)
    expect(links[0]).toHaveAttribute('href', '/shared-cards')
    // Not a primary top-bar tab: it lives with the secondary pages (inside More on phones / portrait).
    expect(links.every((l) => l.classList.contains('nav-desktop-only') || l.closest('.topbar-more-nav'))).toBe(true)
  })
})
