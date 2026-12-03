import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { SessionContext } from '../lib/auth/Session'
import { KEEP_PREF_KEY } from '../lib/auth/keepSignedIn'
import { Login } from './Login'
import { SignerLogin } from './SignerLogin'

const h = vi.hoisted(() => ({ signIn: vi.fn(), magic: vi.fn(), setPassword: vi.fn() }))
vi.mock('../lib/cloud/cloud', () => ({
  cloudConfigured: true,
  auth: {
    mode: 'supabase',
    signInWithPassword: (...a: unknown[]) => h.signIn(...a),
    requestMagicLink: (...a: unknown[]) => h.magic(...a),
    setPassword: (...a: unknown[]) => h.setPassword(...a),
    verify: vi.fn(),
  },
}))

const acct = { id: 'u1', email: 'a@b.co', createdAt: 0 }
function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname}</output> }
const ui = (el: React.ReactElement, parent: typeof acct | null = null, setParent = vi.fn()) => render(
  <SessionContext.Provider value={{ parent, setParent, isAdmin: false, signOut: async () => {} }}>
    <MemoryRouter initialEntries={['/x']}>{el}<Where /></MemoryRouter>
  </SessionContext.Provider>,
)
beforeEach(() => { localStorage.clear(); h.signIn.mockReset(); h.magic.mockReset(); h.setPassword.mockReset() })
afterEach(() => cleanup())

describe('grown-up sign-in: password option and keep-signed-in', () => {
  it('keeps "Keep me signed in on this device" ON by default and remembers when it is turned off', () => {
    ui(<Login />)
    const box = screen.getByLabelText('Keep me signed in on this device') as HTMLInputElement
    expect(box.checked).toBe(true)
    fireEvent.click(box)
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBe('0')
    expect(screen.getByText(/signed out when you close this tab/i)).toBeInTheDocument()
    fireEvent.click(box)
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBeNull()
  })

  it('grown-ups can choose a password instead of a code', async () => {
    h.signIn.mockResolvedValue(acct)
    const setParent = vi.fn()
    ui(<Login />, null, setParent)
    fireEvent.click(screen.getByRole('radio', { name: 'Use my password' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'my-password-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(setParent).toHaveBeenCalledWith(acct))
    expect(h.signIn).toHaveBeenCalledWith('a@b.co', 'my-password-1')
    expect(localStorage.getItem('bloom:login-kind')).toBe('grownup')
  })

  it('a wrong password shows the plain message and the code option is one tap away', async () => {
    h.signIn.mockRejectedValue(new Error('That email or password did not match. No password yet?'))
    ui(<Login />)
    fireEvent.click(screen.getByRole('radio', { name: 'Use my password' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope-nope-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('radio', { name: 'Email me a code' }))
    expect(screen.getByRole('button', { name: /send my sign-in link/i })).toBeInTheDocument()
  })

  it('choosing OFF is saved before the code email is requested, so the session lands in sessionStorage', async () => {
    h.magic.mockResolvedValue({ email: 'a@b.co' })
    ui(<Login />)
    fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.click(screen.getByRole('button', { name: /send my sign-in link/i }))
    await waitFor(() => expect(h.magic).toHaveBeenCalled())
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBe('0')
  })

  it('a signed-in grown-up can add an optional password', async () => {
    h.setPassword.mockResolvedValue(undefined)
    ui(<Login />, acct)
    fireEvent.change(screen.getByLabelText(/new password/i), { target: { value: 'my-password-1' } })
    fireEvent.change(screen.getByLabelText(/type it again/i), { target: { value: 'my-password-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }))
    await screen.findByText(/Password saved/)
    expect(h.setPassword).toHaveBeenCalledWith('my-password-1')
  })

  it('refuses a password that does not match its confirmation', async () => {
    ui(<Login />, acct)
    fireEvent.change(screen.getByLabelText(/new password/i), { target: { value: 'my-password-1' } })
    fireEvent.change(screen.getByLabelText(/type it again/i), { target: { value: 'different-one' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }))
    await screen.findByText('The two passwords do not match.')
    expect(h.setPassword).not.toHaveBeenCalled()
  })
})

describe('signer sign-in: keep-signed-in', () => {
  it('has the same checkbox, default ON, and records that this person is a signer', async () => {
    h.signIn.mockResolvedValue(acct)
    const setParent = vi.fn()
    ui(<SignerLogin />, null, setParent)
    expect((screen.getByLabelText('Keep me signed in on this device') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'temp-pass-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(setParent).toHaveBeenCalled())
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBe('0')
    expect(localStorage.getItem('bloom:login-kind')).toBe('signer')
  })
})
