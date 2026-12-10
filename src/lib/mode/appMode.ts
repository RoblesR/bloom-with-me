import { useSyncExternalStore } from 'react'

/**
 * Home / School mode, remembered per device (localStorage).
 *  - Home: the Talk board with Text to talk for everyday communication (English speech, English + Spanish text, signer with real clips). No tracing, lessons or homework.
 *  - School: everything: Trace & sign, Homework and the daily words, Text to assignment, classroom roster and teacher features.
 * Only a signed-in grown-up can flip it, and only after the grown-up question (see ModeToggle).
 * The default is School, which is the whole app as it was before the switch existed.
 */
export type AppMode = 'home' | 'school'
export const MODE_KEY = 'bloom:app-mode'
/** Pages that only exist in School mode. */
export const SCHOOL_ONLY_PATHS = ['/trace', '/homework', '/classroom', '/staff'] as const

export const isSchoolOnly = (path: string) => SCHOOL_ONLY_PATHS.some((p) => path === p || path.startsWith(p + '/'))

export function getAppMode(): AppMode {
  try { return localStorage.getItem(MODE_KEY) === 'home' ? 'home' : 'school' } catch { return 'school' }
}
const listeners = new Set<() => void>()
export function setAppMode(mode: AppMode) {
  try { localStorage.setItem(MODE_KEY, mode) } catch { /* private mode: keep it for this visit only */ memory = mode }
  listeners.forEach((f) => f())
}
let memory: AppMode | null = null
const read = () => memory ?? getAppMode()
const subscribe = (f: () => void) => {
  listeners.add(f)
  const onStorage = (e: StorageEvent) => { if (e.key === MODE_KEY) f() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(f); window.removeEventListener('storage', onStorage) }
}
export const useAppMode = (): AppMode => useSyncExternalStore(subscribe, read, () => 'school')

/** The nav the current mode shows (Home hides the school-only pages). */
export const navForMode = <T extends { to: string }>(items: T[], mode: AppMode): T[] => (mode === 'home' ? items.filter((n) => !isSchoolOnly(n.to)) : items)
