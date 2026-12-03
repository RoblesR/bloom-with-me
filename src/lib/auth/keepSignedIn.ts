/**
 * Where the Supabase session lives on this device.
 *  - "Keep me signed in on this device" (default ON): localStorage, so the session survives closing the app,
 *    restarting the tablet and waking it from sleep until the person signs out or the session truly expires.
 *  - OFF: sessionStorage, so the session ends when the tab closes.
 *  - If the browser refuses storage (e.g. some private modes), the session is kept in memory for this page only.
 * The key is stable so a deploy never signs anyone out. Sessions saved under the old default key are picked up once.
 */
export const AUTH_STORAGE_KEY = 'bloom-auth'
export const KEEP_PREF_KEY = 'bloom:keep-signed-in'
export const LOGIN_KIND_KEY = 'bloom:login-kind'

const mem = new Map<string, string>()
function safe<T>(fn: () => T, fallback: T): T { try { return fn() } catch { return fallback } }

/** True unless the person turned "Keep me signed in" off. */
export const keepSignedIn = () => safe(() => localStorage.getItem(KEEP_PREF_KEY) !== '0', true)
export function setKeepSignedIn(keep: boolean) {
  safe(() => { if (keep) localStorage.removeItem(KEEP_PREF_KEY); else localStorage.setItem(KEEP_PREF_KEY, '0') }, undefined)
}

/** Can this browser actually keep a session across page loads? */
export function canPersistSession(): boolean {
  return safe(() => { localStorage.setItem('__bloom_probe', '1'); localStorage.removeItem('__bloom_probe'); return true }, false)
}

/** Which login screen to send someone back to when their session ends. */
export function rememberLoginKind(kind: 'signer' | 'grownup') { safe(() => localStorage.setItem(LOGIN_KIND_KEY, kind), undefined) }
export const lastLoginKind = (): 'signer' | 'grownup' => safe(() => (localStorage.getItem(LOGIN_KIND_KEY) === 'signer' ? 'signer' : 'grownup'), 'grownup')
export const forgetLoginKind = () => safe(() => localStorage.removeItem(LOGIN_KIND_KEY), undefined)

export interface AuthStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createAuthStorage(legacyKey?: string): AuthStorage {
  const isMain = (k: string) => k === AUTH_STORAGE_KEY
  return {
    getItem(k) {
      return safe(() => sessionStorage.getItem(k), null)
        ?? safe(() => localStorage.getItem(k), null)
        ?? (isMain(k) && legacyKey ? safe(() => localStorage.getItem(legacyKey), null) : null)
        ?? mem.get(k) ?? null
    },
    setItem(k, v) {
      // Memory is only the fallback for browsers that refuse storage.
      const stored = safe(() => {
        if (keepSignedIn()) { localStorage.setItem(k, v); sessionStorage.removeItem(k) }
        else { sessionStorage.setItem(k, v); localStorage.removeItem(k) }
        return true
      }, false)
      if (stored) mem.delete(k); else mem.set(k, v)
      if (isMain(k) && legacyKey) safe(() => localStorage.removeItem(legacyKey), undefined)
    },
    removeItem(k) {
      mem.delete(k)
      safe(() => sessionStorage.removeItem(k), undefined)
      safe(() => localStorage.removeItem(k), undefined)
      if (isMain(k) && legacyKey) safe(() => localStorage.removeItem(legacyKey), undefined)
    },
  }
}
