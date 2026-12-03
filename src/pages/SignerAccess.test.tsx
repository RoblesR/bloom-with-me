import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SignerAccounts, type SignerAccountsApi } from '../components/SignerAccounts'
import { SignerLogin } from './SignerLogin'
import { SessionContext } from '../lib/auth/Session'
import { SupabaseAuth, type AuthLike } from '../lib/cloud/supabaseAuth'
import { safeNext } from '../lib/auth/next'
import { classifyPushError } from '../lib/sign/clipAccess'

const signIn = vi.fn()
vi.mock('../lib/cloud/cloud', () => ({
  cloudConfigured: true,
  auth: { mode: 'supabase', signInWithPassword: (...a: unknown[]) => signIn(...a) },
}))

afterEach(() => { cleanup(); signIn.mockReset() })

describe('admin creates a signer login (server function mocked)', () => {
  const api = (over: Partial<SignerAccountsApi> = {}): SignerAccountsApi => ({
    create: vi.fn(async (i) => ({ email: i.email })),
    list: vi.fn(async () => []),
    ...over,
  })
  const fill = (email: string, pw: string, name?: string) => {
    fireEvent.change(screen.getByLabelText(/signer email/i), { target: { value: email } })
    if (name) fireEvent.change(screen.getByLabelText(/name \(optional\)/i), { target: { value: name } })
    fireEvent.change(screen.getByLabelText(/temporary password/i), { target: { value: pw } })
  }

  it('sends only the email, name and temporary password to the server function', async () => {
    const a = api()
    render(<SignerAccounts api={a} />)
    fill('maria@example.com', 'temp-pass-123', 'Maria')
    fireEvent.click(screen.getByRole('button', { name: /create signer login/i }))
    await screen.findByText(/Created a signer login for maria@example\.com/)
    expect(a.create).toHaveBeenCalledWith({ email: 'maria@example.com', password: 'temp-pass-123', displayName: 'Maria' })
    expect((screen.getByLabelText(/signer email/i) as HTMLInputElement).value).toBe('') // form cleared, password not kept
  })

  it('needs an 8+ character password and shows the server\'s refusal for non-admins', async () => {
    const a = api({ create: vi.fn(async () => { throw new Error('Only a Bloom admin can create signer accounts.') }) })
    render(<SignerAccounts api={a} />)
    fill('maria@example.com', 'short')
    expect(screen.getByRole('button', { name: /create signer login/i })).toBeDisabled()
    fill('maria@example.com', 'long-enough-1')
    fireEvent.click(screen.getByRole('button', { name: /create signer login/i }))
    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('Only a Bloom admin can create signer accounts.')
  })
})

describe('signer sign-in page', () => {
  const ui = (parent: null | { id: string; email: string; createdAt: number }, url = '/signer/login') => render(
    <SessionContext.Provider value={{ parent, setParent: vi.fn(), isAdmin: false, signOut: async () => {} }}>
      <MemoryRouter initialEntries={[url]}><SignerLogin /></MemoryRouter>
    </SessionContext.Provider>,
  )
  it('signs in with email and password and has no sign-up', async () => {
    signIn.mockResolvedValue({ id: 's1', email: 'maria@example.com', createdAt: 0 })
    ui(null)
    expect(screen.queryByText(/create an account|sign up/i)).toBeNull()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'maria@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'temp-pass-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('maria@example.com', 'temp-pass-123'))
  })
  it('shows a wrong-password message and the expired notice when sent back here', async () => {
    signIn.mockRejectedValue(new Error('That email or password did not match.'))
    ui(null, '/signer/login?reason=expired&next=%2Ftrace%3Fword%3DAPPLE')
    expect(screen.getByRole('status')).toHaveTextContent('Your sign-in expired, please sign in again.')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'maria@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope-nope-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByText(/did not match/)
  })
})

describe('SupabaseAuth.signInWithPassword and helpers', () => {
  const authLike = (res: { error: { message: string } | null }) => ({
    signInWithPassword: vi.fn(async () => ({ data: { session: null, user: res.error ? null : { id: 's1', email: 'm@x.com' } }, error: res.error })),
  }) as unknown as AuthLike & { signInWithPassword: ReturnType<typeof vi.fn> }
  it('passes a trimmed, lower-cased email and the password through', async () => {
    const a = authLike({ error: null })
    const p = await new SupabaseAuth(a, 'https://b/login').signInWithPassword(' M@X.com ', 'pw-123456')
    expect(a.signInWithPassword).toHaveBeenCalledWith({ email: 'm@x.com', password: 'pw-123456' })
    expect(p.id).toBe('s1')
  })
  it('turns invalid credentials into a plain message', async () => {
    const a = authLike({ error: { message: 'Invalid login credentials' } })
    await expect(new SupabaseAuth(a, 'https://b/login').signInWithPassword('m@x.com', 'bad')).rejects.toThrow(/did not match/)
  })
  it('only returns to same-site paths after sign-in', () => {
    expect(safeNext('/trace?word=APPLE')).toBe('/trace?word=APPLE')
    expect(safeNext('https://evil.example')).toBeNull()
    expect(safeNext('//evil.example')).toBeNull()
    expect(safeNext(null)).toBeNull()
  })
  it('recognizes expired sessions and server denials', () => {
    expect(classifyPushError('kv_put clip:APPLE: JWT expired')).toBe('expired')
    expect(classifyPushError('kv_put clip:APPLE: clip_locked: only the Bloom admin can change a locked sign clip')).toBe('denied')
    expect(classifyPushError('new row violates row-level security policy for table "org_kv"')).toBe('denied')
    expect(classifyPushError('boom')).toBe('error')
  })
})
