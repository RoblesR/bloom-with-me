import type { AuthBackend, MagicLinkRequest, ParentAccount } from '../auth/auth'
import { cleanDisplayName, isValidEmail } from '../auth/auth'

interface AuthErr { message: string }
interface User { id: string; email?: string | null; created_at?: string; user_metadata?: { display_name?: string } }
interface Session { user: User }

/** The slice of supabase.auth this adapter uses (easy to mock). */
export interface AuthLike {
  signInWithOtp(args: {
    email: string
    options?: { emailRedirectTo?: string; shouldCreateUser?: boolean; data?: { display_name?: string } }
  }): Promise<{ error: AuthErr | null }>
  verifyOtp(args: { email: string; token: string; type: 'email' }): Promise<{ data: { session: Session | null; user: User | null }; error: AuthErr | null }>
  signInWithPassword?(args: { email: string; password: string }): Promise<{ data: { session: Session | null; user: User | null }; error: AuthErr | null }>
  resetPasswordForEmail?(email: string, opts?: { redirectTo?: string }): Promise<{ error: AuthErr | null }>
  updateUser(args: { data?: { display_name: string }; password?: string }): Promise<{ error: AuthErr | null }>
  getSession(): Promise<{ data: { session: Session | null }; error?: AuthErr | null }>
  signOut(): Promise<{ error: AuthErr | null }>
  onAuthStateChange(cb: (event: string, session: Session | null) => void): { data: { subscription: { unsubscribe(): void } } }
}

/** What did the page open with? A reset link carries type=recovery (or a code); a dead one carries an error. */
export function classifyResetUrl(hash: string, search: string): 'none' | 'link' | 'error' {
  if (/[#&?](error|error_code|error_description)=/.test(hash) || /[?&](error|error_code|error_description)=/.test(search)) return 'error'
  if (/type=recovery/.test(hash) || /type=recovery/.test(search) || /[?&]code=/.test(search)) return 'link'
  return 'none'
}

/** Own-row upsert into public.parents (RLS: the signed-in user). */
export interface ParentsTable {
  upsert(row: { id: string; email: string; display_name: string }, opts: { onConflict: 'id' }): Promise<{ error: AuthErr | null }>
}

const PENDING_NAME = 'bloom:pending-display-name'

const toParent = (u: User, name?: string): ParentAccount => {
  const displayName = cleanDisplayName(name) || cleanDisplayName(u.user_metadata?.display_name)
  return { id: u.id, email: u.email ?? '', createdAt: u.created_at ? Date.parse(u.created_at) : Date.now(), ...(displayName ? { displayName } : {}) }
}

/**
 * Real parent sign-in with Supabase email OTP. The email leads with a 6-digit code (when the
 * template includes {{ .Token }}) and a fallback magic link that opens the app signed in, for signing in on a
 * different device than the one that opened the email.
 */
export class SupabaseAuth implements AuthBackend {
  readonly mode = 'supabase' as const
  private auth: AuthLike
  private redirectTo: string
  private parents?: ParentsTable
  private pendingName = ''
  private clearLocal?: () => void
  private recoverySeen = false
  private openedWith: 'none' | 'link' | 'error' = 'none'
  private recoveryListeners = new Set<() => void>()
  constructor(auth: AuthLike, redirectTo: string, parents?: ParentsTable, clearLocal?: () => void) {
    this.auth = auth
    this.redirectTo = redirectTo
    this.parents = parents
    this.clearLocal = clearLocal
    // Look at the address before supabase-js cleans it, and listen from the start so the PASSWORD_RECOVERY event is not missed.
    if (typeof window !== 'undefined') this.openedWith = classifyResetUrl(window.location.hash, window.location.search)
    try {
      this.auth.onAuthStateChange?.((event) => {
        if (event === 'PASSWORD_RECOVERY') { this.recoverySeen = true; this.recoveryListeners.forEach((f) => f()) }
      })
    } catch { /* a mock without a listener */ }
  }

  /** "Forgot password?": email a link that opens /reset-password here (the Reset Password email template). */
  async requestPasswordReset(email: string): Promise<void> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new Error('Please enter a valid email.')
    if (!this.auth.resetPasswordForEmail) throw new Error('Password reset is not available here.')
    let origin = ''
    try { origin = new URL(this.redirectTo).origin } catch { origin = typeof window !== 'undefined' ? window.location.origin : '' }
    const { error } = await this.auth.resetPasswordForEmail(clean, { redirectTo: `${origin}/reset-password` })
    if (error) throw new Error(/rate limit|too many|seconds/i.test(error.message) ? 'Too many emails were sent. Please wait a minute and try again.' : error.message)
  }

  async recoveryStatus(): Promise<'ready' | 'invalid' | 'none'> {
    if (this.recoverySeen) return 'ready'
    if (this.openedWith === 'error') return 'invalid'
    if (this.openedWith === 'none') return 'none'
    await new Promise<void>((resolve) => {
      const done = () => { clearTimeout(timer); this.recoveryListeners.delete(done); resolve() }
      const timer = setTimeout(done, 5000)
      this.recoveryListeners.add(done)
    })
    return this.recoverySeen ? 'ready' : 'invalid'
  }
  clearRecovery() { this.recoverySeen = false; this.openedWith = 'none' }
  onRecovery(cb: () => void) {
    if (this.recoverySeen) cb()
    this.recoveryListeners.add(cb)
    return () => { this.recoveryListeners.delete(cb) }
  }

  async requestMagicLink(email: string, displayName?: string): Promise<MagicLinkRequest> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new Error('Please enter a valid email.')
    const name = cleanDisplayName(displayName)
    this.setPending(name)
    const options: { emailRedirectTo: string; shouldCreateUser: boolean; data?: { display_name: string } } = {
      emailRedirectTo: this.redirectTo,
      shouldCreateUser: true,
      ...(name ? { data: { display_name: name } } : {}),
    }
    const { error } = await this.auth.signInWithOtp({ email: clean, options })
    if (error) throw new Error(error.message)
    return { email: clean, token: '', expiresAt: Date.now() + 60 * 60_000 } // no devLink: the link only goes by email
  }

  async verify(code: string, email?: string, displayName?: string): Promise<ParentAccount> {
    if (!email) throw new Error('Enter your email first.')
    const name = cleanDisplayName(displayName) || this.getPending()
    const { data, error } = await this.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
    if (error || !data.user) throw new Error(error?.message ?? 'That code did not work. Please try again.')
    await this.applyName(data.user, name)
    return toParent(data.user, name)
  }

  /** Signer accounts: email + password (created by an admin; there is no sign-up). */
  async signInWithPassword(email: string, password: string): Promise<ParentAccount> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new Error('Please enter a valid email.')
    if (!this.auth.signInWithPassword) throw new Error('Password sign-in is not available here.')
    const { data, error } = await this.auth.signInWithPassword({ email: clean, password })
    if (error || !data.user) throw new Error(/invalid login/i.test(error?.message ?? '') ? 'That email or password did not match.' : (error?.message ?? 'Could not sign in.'))
    return toParent(data.user)
  }

  /** Wake-from-sleep check: supabase-js refreshes an expired access token here. Offline errors are thrown, not treated as sign-out. */
  async refresh(): Promise<ParentAccount | null> {
    const { data, error } = await this.auth.getSession()
    if (!data.session) {
      if (error && /fetch|network|timeout|offline|failed to/i.test(error.message)) throw new Error(error.message)
      return null
    }
    return toParent(data.session.user)
  }

  async setPassword(password: string): Promise<void> {
    if (password.length < 8) throw new Error('Use at least 8 characters.')
    const { error } = await this.auth.updateUser({ password })
    if (error) throw new Error(/different from the old|same password/i.test(error.message) ? 'That is already your password.' : /reauth|recent/i.test(error.message) ? 'For safety, please sign out, sign in again with an email code, then set your password right away.' : error.message)
  }

  async current() {
    const { data } = await this.auth.getSession()
    if (!data.session) return null
    const name = this.getPending()
    try { await this.applyName(data.session.user, name) } catch { /* session is still valid */ }
    return toParent(data.session.user, name)
  }

  /** Always ends the session on this device, even if the server cannot be reached. */
  async signOut() {
    this.setPending('')
    try { await this.auth.signOut() } catch { /* offline: still clear this device below */ }
    this.clearLocal?.()
  }

  onChange(cb: (p: ParentAccount | null) => void) {
    const { data } = this.auth.onAuthStateChange((_e, session) => {
      void this.withPendingName(session).then(cb)
    })
    return () => data.subscription.unsubscribe()
  }

  private async withPendingName(session: Session | null): Promise<ParentAccount | null> {
    if (!session) return null
    const name = this.getPending()
    try { await this.applyName(session.user, name) } catch { /* session is still valid */ }
    return toParent(session.user, name)
  }

  /** Write a typed name onto the user and their public.parents row. Never called with an empty name. */
  private async applyName(user: User, name: string) {
    if (!name) return
    const { error } = await this.auth.updateUser({ data: { display_name: name } })
    if (error) throw new Error(error.message)
    if (this.parents) {
      const { error: upErr } = await this.parents.upsert(
        { id: user.id, email: user.email ?? '', display_name: name },
        { onConflict: 'id' },
      )
      if (upErr) throw new Error(upErr.message)
    }
    this.setPending('')
  }

  private setPending(name: string) {
    this.pendingName = name
    try {
      if (name) sessionStorage.setItem(PENDING_NAME, name)
      else sessionStorage.removeItem(PENDING_NAME)
    } catch { /* private mode */ }
  }

  private getPending() {
    if (this.pendingName) return this.pendingName
    try { return cleanDisplayName(sessionStorage.getItem(PENDING_NAME) ?? '') } catch { return '' }
  }
}
