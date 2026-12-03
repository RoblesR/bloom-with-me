import type { SignLanguageCode } from '../i18n/languages'

/** What the SERVER says about the signed-in user right now (never just what the screen remembered). */
export type ClipAccess =
  | { status: 'ok'; role: 'admin' | 'signer' | 'anonymous'; /** May replace or delete a locked clip (Ricardo's admin account). */ canUnlock: boolean }
  | { status: 'expired' }
  | { status: 'denied' }

export type ClipFlush = { ok: true } | { ok: false; reason: 'expired' | 'denied' | 'offline' | 'error'; message: string }

export interface SubmitInput { gloss: string; signLanguage: SignLanguageCode; kind: 'word' | 'fingerspell'; file: File; name: string; email: string; grant?: string }
export type SubmitResult = { ok: true } | { ok: false; reason: 'locked' | 'rate' | 'invalid' | 'error'; message: string }
export interface RedeemInput { gloss: string; signLanguage: SignLanguageCode; email: string; code: string }
export type RedeemResult = { ok: true; grant: string; email: string } | { ok: false; reason: 'wrong' | 'expired' | 'used' | 'too_many' | 'error'; message: string; attemptsLeft?: number }
export interface IssueInput { gloss: string; signLanguage: SignLanguageCode; email?: string }
export type IssueResult = { ok: true; code: string; email: string; expiresAt: string } | { ok: false; message: string }

/** Cloud side of the clip flow. Registered by cloud.ts when Supabase is configured; absent in demo mode. */
export interface ClipBackend {
  verifyAccess(): Promise<ClipAccess>
  /** Push these keys now and report the server's answer. */
  flush(keys: string[]): Promise<ClipFlush>
  /** Undo a write the server refused and bring the server's copy back. */
  discard(keys: string[]): Promise<void>
  /** No-login contribution (and unlock-grant replacement): the server stores it locked and unverified. */
  submit?(input: SubmitInput): Promise<SubmitResult>
  /** Contributor enters the one-time code Ricardo sent. */
  redeem?(input: RedeemInput): Promise<RedeemResult>
  /** Admin only: make a one-time code (shown to the admin, never emailed by the server). */
  issue?(input: IssueInput): Promise<IssueResult>
  /** Admin only: the contributor's email on record for a clip. */
  ownerEmail?(gloss: string, signLanguage: SignLanguageCode): Promise<string | null>
  /** Pull the newest clips down. */
  refresh?(): Promise<void>
}

let backend: ClipBackend | null = null
export const setClipBackend = (b: ClipBackend | null) => { backend = b }
export const getClipBackend = () => backend

export function verifyClipAccess(local: { isAdmin: boolean; isSigner?: boolean }): Promise<ClipAccess> {
  if (backend) return backend.verifyAccess()
  // Demo mode (no server): fall back to the on-screen roles.
  if (local.isAdmin) return Promise.resolve({ status: 'ok', role: 'admin', canUnlock: true })
  if (local.isSigner) return Promise.resolve({ status: 'ok', role: 'signer', canUnlock: false })
  return Promise.resolve({ status: 'denied' })
}

export async function flushClips(keys: string[]): Promise<ClipFlush> {
  return backend ? backend.flush(keys) : { ok: true }
}
export async function discardClips(keys: string[]) { await backend?.discard(keys) }

/** Turn a server error message into what the person should be told. */
export function classifyPushError(message: string): 'expired' | 'denied' | 'error' {
  if (/jwt|expired|not authenticated|invalid claim|PGRST30[0-9]|\b401\b/i.test(message)) return 'expired'
  if (/clip_locked|42501|row-level security|permission denied|not allowed|\b403\b/i.test(message)) return 'denied'
  return 'error'
}

const NEEDS_SERVER = 'Contributing clips needs the Bloom server (Supabase). This is local demo mode.'
export const submitClip = async (i: SubmitInput): Promise<SubmitResult> => backend?.submit ? backend.submit(i) : { ok: false, reason: 'error', message: NEEDS_SERVER }
export const redeemCode = async (i: RedeemInput): Promise<RedeemResult> => backend?.redeem ? backend.redeem(i) : { ok: false, reason: 'error', message: NEEDS_SERVER }
export const issueCode = async (i: IssueInput): Promise<IssueResult> => backend?.issue ? backend.issue(i) : { ok: false, message: NEEDS_SERVER }
export const clipOwnerEmail = async (gloss: string, sl: SignLanguageCode) => (backend?.ownerEmail ? backend.ownerEmail(gloss, sl) : null)
export const refreshClips = async () => { await backend?.refresh?.() }

export const CONTACT_MESSAGE = 'Saved and locked. To change it, contact Ricardo at sr.rich52@gmail.com, or enter an unlock code if he sends you one.'
export const EXPIRED_MESSAGE = 'Your sign-in expired, please sign in again.'
export const LOCKED_MESSAGE = 'This clip is locked. Only the Bloom admin can unlock or replace it.'

/** Where to come back to after signing in again: the same word's flashcard. */
const RESUME_KEY = 'bloom:clip-resume'
export interface ClipResume { word: string; signLanguage: SignLanguageCode; path: string }
export function saveClipResume(r: ClipResume) { try { localStorage.setItem(RESUME_KEY, JSON.stringify(r)) } catch { /* private mode */ } }
export function takeClipResume(word: string): ClipResume | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as ClipResume
    if (r.word.toUpperCase() !== word.toUpperCase()) return null
    localStorage.removeItem(RESUME_KEY)
    return r
  } catch { return null }
}
export function clearClipResume() { try { localStorage.removeItem(RESUME_KEY) } catch { /* private mode */ } }
export function peekClipResume(): ClipResume | null {
  try { const raw = localStorage.getItem(RESUME_KEY); return raw ? (JSON.parse(raw) as ClipResume) : null } catch { return null }
}
