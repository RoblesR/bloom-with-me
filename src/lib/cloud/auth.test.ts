import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SupabaseAuth, type AuthLike, type ParentsTable } from './supabaseAuth'
import { readConfig } from './config'

function mockAuth(): AuthLike & { [k: string]: ReturnType<typeof vi.fn> } {
  return {
    signInWithOtp: vi.fn(async () => ({ error: null })),
    verifyOtp: vi.fn(async () => ({ data: { session: { user: { id: 'u1', email: 'r@x.com' } }, user: { id: 'u1', email: 'r@x.com' } }, error: null })),
    updateUser: vi.fn(async () => ({ error: null })),
    getSession: vi.fn(async () => ({ data: { session: null } })),
    signOut: vi.fn(async () => ({ error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  } as never
}

function mockParents(): ParentsTable & { upsert: ReturnType<typeof vi.fn> } {
  return { upsert: vi.fn(async () => ({ error: null })) }
}

describe('SupabaseAuth', () => {
  beforeEach(() => { try { sessionStorage.clear() } catch { /* jsdom */ } })

  it('sends a magic link by email with the app redirect, and never returns an on-screen link', async () => {
    const a = mockAuth()
    const req = await new SupabaseAuth(a, 'https://bloom.example/login').requestMagicLink(' Ricardo@Example.com ')
    expect(a.signInWithOtp).toHaveBeenCalledWith({ email: 'ricardo@example.com', options: { emailRedirectTo: 'https://bloom.example/login', shouldCreateUser: true } })
    expect(req.devLink).toBeUndefined()
  })
  it('passes a typed display name as user metadata when requesting the link', async () => {
    const a = mockAuth()
    await new SupabaseAuth(a, 'https://bloom.example/login').requestMagicLink('r@x.com', '  Ricardo Robles  ')
    expect(a.signInWithOtp).toHaveBeenCalledWith({
      email: 'r@x.com',
      options: { emailRedirectTo: 'https://bloom.example/login', shouldCreateUser: true, data: { display_name: 'Ricardo Robles' } },
    })
  })
  it('does not send an empty display name in sign-in metadata', async () => {
    const a = mockAuth()
    await new SupabaseAuth(a, 'https://bloom.example/login').requestMagicLink('r@x.com', '   ')
    expect(a.signInWithOtp).toHaveBeenCalledWith({ email: 'r@x.com', options: { emailRedirectTo: 'https://bloom.example/login', shouldCreateUser: true } })
  })
  it('verifies the 6-digit code from the email', async () => {
    const a = mockAuth()
    const p = await new SupabaseAuth(a, '/login').verify(' 123456 ', 'r@x.com')
    expect(a.verifyOtp).toHaveBeenCalledWith({ email: 'r@x.com', token: '123456', type: 'email' })
    expect(a.updateUser).not.toHaveBeenCalled()
    expect(p).toMatchObject({ id: 'u1', email: 'r@x.com' })
    expect(p.displayName).toBeUndefined()
  })
  it('saves a typed name on the user and their parents row after the code is verified', async () => {
    const a = mockAuth()
    const parents = mockParents()
    const p = await new SupabaseAuth(a, '/login', parents).verify('123456', 'r@x.com', '  Ana  ')
    expect(a.updateUser).toHaveBeenCalledWith({ data: { display_name: 'Ana' } })
    expect(parents.upsert).toHaveBeenCalledWith({ id: 'u1', email: 'r@x.com', display_name: 'Ana' }, { onConflict: 'id' })
    expect(p.displayName).toBe('Ana')
  })
  it('does not overwrite an existing name with a blank one', async () => {
    const a = mockAuth()
    const parents = mockParents()
    a.verifyOtp.mockResolvedValueOnce({
      data: { session: { user: { id: 'u1', email: 'r@x.com', user_metadata: { display_name: 'Ana' } } }, user: { id: 'u1', email: 'r@x.com', user_metadata: { display_name: 'Ana' } } },
      error: null,
    })
    const p = await new SupabaseAuth(a, '/login', parents).verify('123456', 'r@x.com', '   ')
    expect(a.updateUser).not.toHaveBeenCalled()
    expect(parents.upsert).not.toHaveBeenCalled()
    expect(p.displayName).toBe('Ana')
  })
  it('surfaces errors', async () => {
    const a = mockAuth()
    a.signInWithOtp.mockResolvedValueOnce({ error: { message: 'Email rate limit exceeded' } })
    await expect(new SupabaseAuth(a, '/login').requestMagicLink('r@x.com')).rejects.toThrow('rate limit')
    await expect(new SupabaseAuth(a, '/login').requestMagicLink('nope')).rejects.toThrow()
  })
  it('reports the current session', async () => {
    const a = mockAuth()
    a.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'u9', email: 'p@x.com' } } } })
    expect((await new SupabaseAuth(a, '/login').current())?.id).toBe('u9')
  })
})

describe('readConfig', () => {
  it('falls back to demo mode when env vars are missing or placeholders', () => {
    expect(readConfig({})).toBeNull()
    expect(readConfig({ VITE_SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull()
    expect(readConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'your-anon-public-key' })).toBeNull()
    expect(readConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co/', VITE_SUPABASE_ANON_KEY: 'eyJ' })).toEqual({ url: 'https://abc.supabase.co', anonKey: 'eyJ' })
  })
})
