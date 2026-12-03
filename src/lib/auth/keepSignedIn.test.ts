import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STORAGE_KEY, KEEP_PREF_KEY, createAuthStorage, keepSignedIn, setKeepSignedIn } from './keepSignedIn'
import { SupabaseAuth, type AuthLike } from '../cloud/supabaseAuth'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('where the sign-in is kept on this device', () => {
  it('defaults to staying signed in: the session goes to localStorage and survives a reload', () => {
    expect(keepSignedIn()).toBe(true)
    createAuthStorage().setItem(AUTH_STORAGE_KEY, '{"s":1}')
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBe('{"s":1}')
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    expect(createAuthStorage().getItem(AUTH_STORAGE_KEY)).toBe('{"s":1}') // a "reload" builds a new adapter
  })

  it('with "Keep me signed in" OFF the session is in sessionStorage only, so it ends with the tab', () => {
    setKeepSignedIn(false)
    expect(localStorage.getItem(KEEP_PREF_KEY)).toBe('0')
    const s = createAuthStorage()
    s.setItem(AUTH_STORAGE_KEY, '{"s":2}')
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBe('{"s":2}')
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    // A new tab (fresh sessionStorage) has no session.
    sessionStorage.clear()
    expect(createAuthStorage().getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('switching back to ON moves the session into localStorage on the next write', () => {
    setKeepSignedIn(false)
    createAuthStorage().setItem(AUTH_STORAGE_KEY, 'a')
    setKeepSignedIn(true)
    createAuthStorage().setItem(AUTH_STORAGE_KEY, 'b')
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBe('b')
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('removeItem clears both stores', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, 'x'); sessionStorage.setItem(AUTH_STORAGE_KEY, 'y')
    createAuthStorage().removeItem(AUTH_STORAGE_KEY)
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('picks up a session saved under the old default key once, so this update signs nobody out', () => {
    localStorage.setItem('sb-abc-auth-token', '{"old":1}')
    const s = createAuthStorage('sb-abc-auth-token')
    expect(s.getItem(AUTH_STORAGE_KEY)).toBe('{"old":1}')
    s.setItem(AUTH_STORAGE_KEY, '{"new":1}')
    expect(localStorage.getItem('sb-abc-auth-token')).toBeNull()
  })
})

describe('SupabaseAuth session handling', () => {
  const user = { id: 'u1', email: 'a@b.co', created_at: '2026-01-01T00:00:00Z', user_metadata: {} }
  const fake = (over: Partial<AuthLike> = {}): AuthLike => ({
    signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signInWithPassword: vi.fn(), updateUser: vi.fn(async () => ({ error: null })),
    getSession: vi.fn(async () => ({ data: { session: { user } } })), signOut: vi.fn(async () => ({ error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe() {} } } })),
    ...over,
  } as unknown as AuthLike)

  it('sign out clears this device even when the server cannot be reached', async () => {
    localStorage.setItem(AUTH_STORAGE_KEY, 'token')
    const clear = vi.fn(() => createAuthStorage().removeItem(AUTH_STORAGE_KEY))
    const a = new SupabaseAuth(fake({ signOut: vi.fn(async () => { throw new Error('Failed to fetch') }) }), 'https://x/login', undefined, clear)
    await a.signOut()
    expect(clear).toHaveBeenCalled()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('refresh returns the account, null when the session is gone, and throws when offline (so nobody is signed out by bad wifi)', async () => {
    const ok = new SupabaseAuth(fake(), 'https://x/login')
    expect((await ok.refresh!())?.id).toBe('u1')
    const gone = new SupabaseAuth(fake({ getSession: vi.fn(async () => ({ data: { session: null }, error: { message: 'Invalid Refresh Token: Refresh Token Not Found' } })) }), 'https://x/login')
    expect(await gone.refresh!()).toBeNull()
    const offline = new SupabaseAuth(fake({ getSession: vi.fn(async () => ({ data: { session: null }, error: { message: 'Failed to fetch' } })) }), 'https://x/login')
    await expect(offline.refresh!()).rejects.toThrow(/fetch/)
  })

  it('setPassword needs 8+ characters and passes the password to updateUser', async () => {
    const f = fake()
    const a = new SupabaseAuth(f, 'https://x/login')
    await expect(a.setPassword!('short')).rejects.toThrow(/8 characters/)
    await a.setPassword!('long-enough-1')
    expect(f.updateUser).toHaveBeenCalledWith({ password: 'long-enough-1' })
  })
})
