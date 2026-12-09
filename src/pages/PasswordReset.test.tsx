import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { ForgotPassword } from './ForgotPassword'
import { ResetPassword } from './ResetPassword'
import { Settings } from './Settings'
import { MemoryStore, setStore } from '../lib/storage/store'

const h = vi.hoisted(() => ({ reset: vi.fn(), status: vi.fn(), setPassword: vi.fn(), clear: vi.fn() }))
vi.mock('../lib/cloud/cloud', async (orig) => {
  const real = await orig<typeof import('../lib/cloud/cloud')>()
  return {
    ...real,
    auth: {
      mode: 'supabase',
      requestPasswordReset: (...a: unknown[]) => h.reset(...a),
      recoveryStatus: () => h.status(),
      setPassword: (...a: unknown[]) => h.setPassword(...a),
      clearRecovery: () => h.clear(),
    },
  }
})

const acct = { id: 'u1', email: 'me@x.co', createdAt: 0 }
function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname + l.search}</output> }
function mount(path: string, session: Partial<SessionValue> = {}) {
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  return render(
    <SessionContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/profiles" element={<p>children page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </SessionContext.Provider>,
  )
}
beforeEach(() => { setStore(new MemoryStore()); localStorage.clear(); Object.values(h).forEach((f) => f.mockReset()) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Settings → Your account', () => {
  it('has no password form, keeps Sign out of this device, and a Forgot password? link under it', () => {
    mount('/settings', { parent: acct })
    expect(screen.queryByText(/Sign in with a password/i)).toBeNull()
    expect(screen.queryByLabelText(/new password/i)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save password' })).toBeNull()
    const out = screen.getByRole('button', { name: 'Sign out of this device' })
    const link = screen.getByRole('button', { name: 'Forgot password?' })
    expect(out.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('confirms, signs out fully, then opens the signed-out reset screen with the email filled in', async () => {
    const signOut = vi.fn(async () => {})
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    mount('/settings', { parent: acct, signOut })
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(confirm).toHaveBeenCalledWith('This will sign you out so you can reset your password. Continue?')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/forgot-password?email=me%40x.co'))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
  it('does nothing if they decline', () => {
    const signOut = vi.fn(async () => {})
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    mount('/settings', { parent: acct, signOut })
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(signOut).not.toHaveBeenCalled()
    expect(screen.getByTestId('where')).toHaveTextContent('/settings')
  })
})

describe('/forgot-password', () => {
  it('prefills the email, sends the reset link, and says to check email', async () => {
    h.reset.mockResolvedValue(undefined)
    mount('/forgot-password?email=me%40x.co')
    expect(screen.getByLabelText('Enter your email')).toHaveValue('me@x.co')
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await screen.findByText('Check your email for a link to reset your password.')
    expect(h.reset).toHaveBeenCalledWith('me@x.co')
    expect(screen.getByText(/Email codes still work/)).toBeInTheDocument()
  })
  it('shows a friendly error if sending fails', async () => {
    h.reset.mockRejectedValue(new Error('Too many emails were sent. Please wait a minute and try again.'))
    mount('/forgot-password?email=me%40x.co')
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many emails/i)
  })
  it('is never shown while signed in: goes to Settings', () => {
    mount('/forgot-password', { parent: acct })
    expect(screen.getByTestId('where')).toHaveTextContent('/settings')
  })
})

describe('/reset-password', () => {
  it('opened without a reset link, it goes home', async () => {
    h.status.mockResolvedValue('none')
    mount('/reset-password', { parent: acct })
    await waitFor(() => expect(screen.getByText('home page')).toBeInTheDocument())
  })
  it('an expired or used link says so and offers a new one', async () => {
    h.status.mockResolvedValue('invalid')
    mount('/reset-password')
    expect(await screen.findByRole('heading', { name: /reset link has expired/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Send a new link' })).toHaveAttribute('href', '/forgot-password')
  })
  it('with a valid link: two eye-toggle fields, 8+ characters, must match, then Password saved and signed in', async () => {
    h.status.mockResolvedValue('ready'); h.setPassword.mockResolvedValue(undefined)
    mount('/reset-password')
    const first = await screen.findByLabelText(/^new password/i)
    const again = screen.getByLabelText(/type it again/i)
    expect(first).toHaveAttribute('autocomplete', 'new-password'); expect(again).toHaveAttribute('autocomplete', 'new-password')
    const toggles = screen.getAllByRole('button', { name: 'Show password' })
    expect(toggles).toHaveLength(2)
    fireEvent.click(toggles[0]); expect(first).toHaveAttribute('type', 'text'); expect(again).toHaveAttribute('type', 'password')
    fireEvent.change(first, { target: { value: 'short' } }); fireEvent.change(again, { target: { value: 'short' } })
    expect(screen.getByRole('button', { name: 'Save password' })).toBeDisabled()
    fireEvent.change(first, { target: { value: 'long-enough-1' } }); fireEvent.change(again, { target: { value: 'different-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The two passwords do not match.')
    expect(h.setPassword).not.toHaveBeenCalled()
    fireEvent.change(again, { target: { value: 'long-enough-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByRole('heading', { name: 'Password saved' })).toBeInTheDocument()
    expect(h.setPassword).toHaveBeenCalledWith('long-enough-1')
    expect(h.clear).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('children page')).toBeInTheDocument()
  })
})
