import { afterEach, describe, expect, it, vi } from 'vitest'
import { SupabaseAuth, classifyResetUrl, type AuthLike } from './supabaseAuth'

function fake() {
  let listener: ((e: string, s: null) => void) | null = null
  const reset = vi.fn().mockResolvedValue({ error: null })
  const auth = {
    signInWithOtp: vi.fn(), verifyOtp: vi.fn(), updateUser: vi.fn(), getSession: vi.fn(), signOut: vi.fn(),
    resetPasswordForEmail: reset,
    onAuthStateChange: (cb: (e: string, s: null) => void) => { listener = cb; return { data: { subscription: { unsubscribe() {} } } } },
  } as unknown as AuthLike
  return { auth, reset, fire: (e: string) => listener?.(e, null) }
}
afterEach(() => { window.history.replaceState(null, '', '/'); vi.useRealTimers() })

describe('password reset link', () => {
  it('classifies the address the page opened with', () => {
    expect(classifyResetUrl('#access_token=a&type=recovery', '')).toBe('link')
    expect(classifyResetUrl('', '?code=abc')).toBe('link')
    expect(classifyResetUrl('#error=access_denied&error_code=otp_expired', '')).toBe('error')
    expect(classifyResetUrl('', '')).toBe('none')
  })
  it('requestPasswordReset asks Supabase for a link back to /reset-password on this site', async () => {
    const { auth, reset } = fake()
    await new SupabaseAuth(auth, 'https://bloom-with-me-blue.vercel.app/login').requestPasswordReset(' Me@X.co ')
    expect(reset).toHaveBeenCalledWith('me@x.co', { redirectTo: 'https://bloom-with-me-blue.vercel.app/reset-password' })
    await expect(new SupabaseAuth(auth, 'https://x/login').requestPasswordReset('nope')).rejects.toThrow(/valid email/i)
  })
  it('no link: none. Dead link: invalid. Good link: ready once PASSWORD_RECOVERY arrives; clearing uses it up', async () => {
    const a = fake(); const none = new SupabaseAuth(a.auth, 'https://x/login')
    expect(await none.recoveryStatus()).toBe('none')

    window.history.replaceState(null, '', '/reset-password#error=access_denied&error_code=otp_expired')
    expect(await new SupabaseAuth(fake().auth, 'https://x/login').recoveryStatus()).toBe('invalid')

    window.history.replaceState(null, '', '/reset-password#access_token=t&type=recovery')
    const b = fake(); const ok = new SupabaseAuth(b.auth, 'https://x/login')
    const seen = vi.fn(); ok.onRecovery(seen)
    const p = ok.recoveryStatus()
    b.fire('PASSWORD_RECOVERY')
    expect(await p).toBe('ready'); expect(seen).toHaveBeenCalled()
    ok.clearRecovery()
    expect(await ok.recoveryStatus()).toBe('none')
  })
  it('a link that never produces a recovery session is invalid after a wait', async () => {
    vi.useFakeTimers()
    window.history.replaceState(null, '', '/reset-password#access_token=t&type=recovery')
    const s = new SupabaseAuth(fake().auth, 'https://x/login')
    const p = s.recoveryStatus()
    await vi.advanceTimersByTimeAsync(5100)
    expect(await p).toBe('invalid')
  })
})
