import { getStore, uid } from '../storage/store'

/**
 * Parent auth by email magic link.
 *
 * Real sign-in lives in src/lib/cloud/supabaseAuth.ts and is used whenever Supabase is configured.
 * ⚠️ DEMO ONLY: LocalMagicLinkAuth runs entirely in the browser. It does NOT send email and
 * offers no real security. It exists so the flow can be built and tested. Replace it with a
 * real backend (e.g. Supabase Auth `signInWithOtp`, or Auth.js email provider) before any
 * real family data is stored. The AuthBackend interface is the seam.
 */
export interface ParentAccount { id: string; email: string; createdAt: number; displayName?: string }

export interface MagicLinkRequest { email: string; token: string; expiresAt: number; displayName?: string; /** Only the stub returns this. */ devLink?: string }

export interface AuthBackend {
  /** 'demo' = local stub (no email, no security); 'supabase' = real email sign-in. */
  readonly mode: 'demo' | 'supabase'
  requestMagicLink(email: string, displayName?: string): Promise<MagicLinkRequest>
  /** Demo: the on-screen token. Supabase: the 6-digit code from the email (with the email). */
  verify(token: string, email?: string, displayName?: string): Promise<ParentAccount>
  current(): Promise<ParentAccount | null>
  signOut(): Promise<void>
  /** Supabase only: re-check the session now (wake from sleep, tab focus). Null = the session is gone. Throws when offline. */
  refresh?(): Promise<ParentAccount | null>
  /** Supabase only: set or change the signed-in person's password (optional alternative to email codes). */
  setPassword?(password: string): Promise<void>
  /** Supabase only: grown-ups, teachers, staff, admins and signers can sign in with an email and password. */
  signInWithPassword?(email: string, password: string): Promise<ParentAccount>
  /** Supabase only: email a "reset your password" link. The link opens /reset-password on this site. */
  requestPasswordReset?(email: string): Promise<void>
  /** Supabase only: was this page opened from a reset link? 'ready' = recovery session in hand, 'invalid' = expired or bad link, 'none' = no link. */
  recoveryStatus?(): Promise<'ready' | 'invalid' | 'none'>
  /** Supabase only: the reset link was used up (password saved). */
  clearRecovery?(): void
  /** Supabase only: called when a reset link is opened (also if it landed on another page). */
  onRecovery?(cb: () => void): () => void
  /** Supabase only: notified when the session changes (e.g. after tapping the email link). */
  onChange?(cb: (p: ParentAccount | null) => void): () => void
}

const LINK_TTL = 15 * 60_000
export const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())
/** Trim and cap a parent-typed name. Empty after trim is treated as no name. */
export const cleanDisplayName = (n?: string) => (n ?? '').trim().slice(0, 80)

export class LocalMagicLinkAuth implements AuthBackend {
  readonly mode = 'demo' as const
  async requestMagicLink(email: string, displayName?: string): Promise<MagicLinkRequest> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new Error('Please enter a valid email.')
    const token = uid('ml_')
    const name = cleanDisplayName(displayName)
    const req: MagicLinkRequest = { email: clean, token, expiresAt: Date.now() + LINK_TTL, ...(name ? { displayName: name } : {}) }
    await getStore().set(`magic:${token}`, req)
    return { ...req, devLink: `/login?token=${encodeURIComponent(token)}` }
  }

  async verify(token: string, _email?: string, displayName?: string): Promise<ParentAccount> {
    const store = getStore()
    const req = await store.get<MagicLinkRequest>(`magic:${token}`)
    if (!req) throw new Error('This sign-in link is not valid.')
    await store.del(`magic:${token}`)
    if (Date.now() > req.expiresAt) throw new Error('This sign-in link expired. Please ask for a new one.')
    const name = cleanDisplayName(displayName) || cleanDisplayName(req.displayName)
    let parent = await store.get<ParentAccount>(`parent:${req.email}`)
    if (!parent) {
      parent = { id: uid('parent_'), email: req.email, createdAt: Date.now(), ...(name ? { displayName: name } : {}) }
      await store.set(`parent:${req.email}`, parent)
    } else if (name && parent.displayName !== name) {
      parent = { ...parent, displayName: name }
      await store.set(`parent:${req.email}`, parent)
    }
    await store.set('session', parent.email)
    return parent
  }

  async current() {
    const store = getStore()
    const email = await store.get<string>('session')
    return email ? ((await store.get<ParentAccount>(`parent:${email}`)) ?? null) : null
  }

  async signOut() { await getStore().del('session') }
}

