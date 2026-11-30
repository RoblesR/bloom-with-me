import type { AuthBackend, MagicLinkRequest, ParentAccount } from '../auth/auth'
import { isValidEmail } from '../auth/auth'

interface AuthErr { message: string }
interface User { id: string; email?: string | null; created_at?: string }
interface Session { user: User }

/** The slice of supabase.auth this adapter uses (easy to mock). */
export interface AuthLike {
  signInWithOtp(args: { email: string; options?: { emailRedirectTo?: string; shouldCreateUser?: boolean } }): Promise<{ error: AuthErr | null }>
  verifyOtp(args: { email: string; token: string; type: 'email' }): Promise<{ data: { session: Session | null; user: User | null }; error: AuthErr | null }>
  getSession(): Promise<{ data: { session: Session | null } }>
  signOut(): Promise<{ error: AuthErr | null }>
  onAuthStateChange(cb: (event: string, session: Session | null) => void): { data: { subscription: { unsubscribe(): void } } }
}

const toParent = (u: User): ParentAccount => ({ id: u.id, email: u.email ?? '', createdAt: u.created_at ? Date.parse(u.created_at) : Date.now() })

/**
 * Real parent sign-in with Supabase email OTP. The email contains a magic link (opens the app
 * signed in) and, if the template includes {{ .Token }}, a 6-digit code for signing in on a
 * different device than the one that opened the email.
 */
export class SupabaseAuth implements AuthBackend {
  readonly mode = 'supabase' as const
  private auth: AuthLike
  private redirectTo: string
  constructor(auth: AuthLike, redirectTo: string) { this.auth = auth; this.redirectTo = redirectTo }

  async requestMagicLink(email: string): Promise<MagicLinkRequest> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new Error('Please enter a valid email.')
    const { error } = await this.auth.signInWithOtp({ email: clean, options: { emailRedirectTo: this.redirectTo, shouldCreateUser: true } })
    if (error) throw new Error(error.message)
    return { email: clean, token: '', expiresAt: Date.now() + 60 * 60_000 } // no devLink: the link only goes by email
  }

  async verify(code: string, email?: string): Promise<ParentAccount> {
    if (!email) throw new Error('Enter your email first.')
    const { data, error } = await this.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
    if (error || !data.user) throw new Error(error?.message ?? 'That code did not work. Please try again.')
    return toParent(data.user)
  }

  async current() {
    const { data } = await this.auth.getSession()
    return data.session ? toParent(data.session.user) : null
  }

  async signOut() { await this.auth.signOut() }

  onChange(cb: (p: ParentAccount | null) => void) {
    const { data } = this.auth.onAuthStateChange((_e, session) => cb(session ? toParent(session.user) : null))
    return () => data.subscription.unsubscribe()
  }
}
