import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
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
const ui = (el: React.ReactElement, parent: typeof acct | null = null, setParent = vi.fn(), extra: { isAdmin?: boolean; isStaff?: boolean; isSigner?: boolean; signOut?: () => Promise<void> } = {}) => {
  const signOut = extra.signOut ?? (async () => {})
  return render(
    <SessionContext.Provider value={{ parent, setParent, isAdmin: extra.isAdmin ?? false, isStaff: extra.isStaff, isSigner: extra.isSigner, signOut }}>
      <MemoryRouter initialEntries={['/x']}>{el}<Where /></MemoryRouter>
    </SessionContext.Provider>,
  )
}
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
    fireEvent.click(screen.getByRole('radio', { name: 'Log in' }))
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
    fireEvent.click(screen.getByRole('radio', { name: 'Log in' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope-nope-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('radio', { name: 'Email me a code' }))
    expect(screen.getByRole('button', { name: /email me a code/i })).toBeInTheDocument()
  })

  it('choosing OFF is saved before the code email is requested, so the session lands in sessionStorage', async () => {
    h.magic.mockResolvedValue({ email: 'a@b.co' })
    ui(<Login />)
    fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.click(screen.getByRole('button', { name: /email me a code/i }))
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

  it('both set-password fields can be shown and keep the new-password autocomplete', () => {
    ui(<Login />, acct)
    const first = screen.getByLabelText(/new password/i)
    const again = screen.getByLabelText(/type it again/i)
    expect(first).toHaveAttribute('type', 'password')
    expect(first).toHaveAttribute('autocomplete', 'new-password')
    expect(again).toHaveAttribute('type', 'password')
    expect(again).toHaveAttribute('autocomplete', 'new-password')
    const toggles = screen.getAllByRole('button', { name: 'Show password' })
    expect(toggles).toHaveLength(2)
    fireEvent.click(toggles[0])
    expect(screen.getByLabelText(/new password/i)).toHaveAttribute('type', 'text')
    expect(screen.getByLabelText(/type it again/i)).toHaveAttribute('type', 'password')
    fireEvent.click(toggles[1])
    expect(screen.getByLabelText(/type it again/i)).toHaveAttribute('type', 'text')
    expect(h.setPassword).not.toHaveBeenCalled()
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


  it('the send button says Email me a code, and after sending the code box is focused with the type-it-here hint', async () => {
    h.magic.mockResolvedValue({ email: 'a@b.co' })
    ui(<Login />)
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /send my sign-in link/i })).toBeNull()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    await screen.findByText(/check your email for a 6-digit code and type it here/i)
    const box = screen.getByLabelText('6-digit code')
    expect(box).toHaveAttribute('autocomplete', 'one-time-code')
    expect(box).toHaveAttribute('inputmode', 'numeric')
    expect(box).toHaveFocus()
    expect(screen.getByText(/or tap the link in the email/i)).toBeInTheDocument()
  })

  it('a grown-up already signed in sees a friendly signed-in page, not a request to type a code', () => {
    ui(<Login />, acct)
    expect(screen.getByRole('heading', { name: "You're signed in" })).toBeInTheDocument()
    expect(screen.getByText(/no need to type a code/i)).toBeInTheDocument()
    expect(screen.getByText(/a@b.co/)).toBeInTheDocument()
  })

  it('the password field can be shown and hidden without submitting the form', async () => {
    h.signIn.mockResolvedValue(acct)
    ui(<Login />)
    fireEvent.click(screen.getByRole('radio', { name: 'Log in' }))
    const input = screen.getByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('autocomplete', 'current-password')
    const toggle = screen.getByRole('button', { name: 'Show password' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(toggle).toHaveAttribute('type', 'button')
    fireEvent.click(toggle)
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(h.signIn).not.toHaveBeenCalled()
  })


  it('signed-out shows Parent or family and a Log in tab that opens the password form', () => {
    ui(<Login />)
    expect(screen.getByRole('radio', { name: 'Parent or family' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Teacher, BII or staff' })).toBeInTheDocument()
    const login = screen.getByRole('radio', { name: 'Log in' })
    expect(login).toBeInTheDocument()
    fireEvent.click(login)
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByLabelText('Keep me signed in on this device')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('the signed-in card shows the email and role, and offers Sign out and Switch account', async () => {
    const signOut = vi.fn()
    function Harness() {
      const [parent, setParent] = useState<typeof acct | null>(acct)
      return (
        <SessionContext.Provider value={{ parent, setParent, isAdmin: true, isStaff: true, signOut: async () => { signOut(); setParent(null) } }}>
          <MemoryRouter initialEntries={['/login']}><Login /></MemoryRouter>
        </SessionContext.Provider>
      )
    }
    render(<Harness />)
    expect(screen.getByText(/you're signed in as/i).textContent).toMatch(/a@b\.co \(admin\)/)
    expect(screen.getByRole('link', { name: 'Open staff dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Switch account / sign in as a parent' }))
    await waitFor(() => expect(signOut).toHaveBeenCalled())
    expect(screen.getByRole('radio', { name: 'Parent or family' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

describe('signer sign-in: keep-signed-in', () => {
  it('has the same checkbox, default ON, and records that this person is a signer', async () => {
    h.signIn.mockResolvedValue(acct)
    const setParent = vi.fn()
    ui(<SignerLogin />, null, setParent)
    expect((screen.getByLabelText('Keep me signed in on this device') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } })
    const pw = screen.getByLabelText('Password')
    expect(pw).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'temp-pass-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(setParent).toHaveBeenCalled())
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBe('0')
    expect(localStorage.getItem('bloom:login-kind')).toBe('signer')
  })
})
