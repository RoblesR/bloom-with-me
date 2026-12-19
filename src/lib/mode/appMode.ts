import { useSyncExternalStore } from 'react'

/**
 * Homework / School mode, remembered per device (localStorage).
 *  - Homework (stored as 'home', the value used before the switch was renamed): the child is at home after school, ready for
 *    the teacher's assignments. Homework, Trace & sign and the rest of the app stay available.
 *  - School: the child is at school; everything is available too.
 * "Home" is only the nav tab back to the home screen.
 * Only a signed-in grown-up can flip it, and only after the grown-up question (see ModeToggle).
 * The default is School, which is the whole app as it was before the switch existed.
 */
export type AppMode = 'home' | 'school'
export const MODE_KEY = 'bloom:app-mode'
/**
 * Pages that only exist in School mode. Empty since the switch became Homework | School: Homework mode is for doing the
 * teacher's assignments at home, so tracing, homework and classroom pages stay open in both modes.
 */
export const SCHOOL_ONLY_PATHS: readonly string[] = []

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
