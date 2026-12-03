import type { SignLanguageCode } from '../i18n/languages'

/** What the SERVER says about the signed-in user right now (never just what the screen remembered). */
export type ClipAccess =
  | { status: 'ok'; role: 'admin' | 'signer'; /** May replace or delete a locked clip (Ricardo's admin account). */ canUnlock: boolean }
  | { status: 'expired' }
  | { status: 'denied' }

export type ClipFlush = { ok: true } | { ok: false; reason: 'expired' | 'denied' | 'offline' | 'error'; message: string }

/** Cloud side of the clip flow. Registered by cloud.ts when Supabase is configured; absent in demo mode. */
export interface ClipBackend {
  verifyAccess(): Promise<ClipAccess>
  /** Push these keys now and report the server's answer. */
  flush(keys: string[]): Promise<ClipFlush>
  /** Undo a write the server refused and bring the server's copy back. */
  discard(keys: string[]): Promise<void>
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
export function peekClipResume(): ClipResume | null {
  try { const raw = localStorage.getItem(RESUME_KEY); return raw ? (JSON.parse(raw) as ClipResume) : null } catch { return null }
}
