import { useSyncExternalStore } from 'react'
import { useSession } from '../auth/Session'
import { useCurrentChild } from '../profile/CurrentChild'
import type { ChildSex } from '../profile/types'

/**
 * Who may edit or remove talk-board phrases (and reset the starter phrases): signed-in grown-up
 * accounts only. That is a parent/family account, a teacher, staff, or an admin. A signer account that
 * has none of those roles has no edit rights outside sign clips, so it does not get board edits.
 * Signed-out visitors and kids (a child profile, kids sign-in) can use the board but never edit it.
 */
export function canManageBoard(s: { signedIn: boolean; isAdmin?: boolean; isStaff?: boolean; isTeacher?: boolean; isSigner?: boolean }): boolean {
  if (!s.signedIn) return false
  if (s.isSigner && !s.isAdmin && !s.isStaff && !s.isTeacher) return false
  return true
}

/** Board sets this while the grown-up gate is unlocked, so every picture on screen follows the grown-up view. */
let grownUpMode = false
const listeners = new Set<() => void>()
export function setGrownUpMode(on: boolean) { if (grownUpMode !== on) { grownUpMode = on; listeners.forEach((f) => f()) } }
export const isGrownUpMode = () => grownUpMode
export function useGrownUpMode(): boolean { return useSyncExternalStore(subscribe, () => grownUpMode, () => false) }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

/**
 * Whose eyes is the restroom sign for? Kids (a child profile in kid mode) get the one sign that matches
 * their profile (`child.sex`: boy → man, girl → girl); a kid with no sex set gets the combined sign.
 * Teachers, staff, admins, and parents who unlocked grown-up mode get the combined sign (boy + girl side by side).
 * Returns the sex to pass to the pictogram code; null means "show the combined sign".
 */
export function viewerSex(child: { sex?: ChildSex | null } | null | undefined, grownUpView: boolean): ChildSex | null {
  if (grownUpView) return null
  return child?.sex === 'boy' || child?.sex === 'girl' ? child.sex : null
}

export function useViewerSex(): ChildSex | null {
  const { child } = useCurrentChild()
  const { parent, isAdmin, isStaff, isTeacher } = useSession()
  const unlocked = useSyncExternalStore(subscribe, () => grownUpMode, () => false)
  return viewerSex(child, unlocked || (!!parent && (!!isAdmin || !!isStaff || !!isTeacher)))
}

/**
 * One grown-up check for the whole talk board. Edit controls are always VISIBLE to grown-up accounts; if edit
 * mode is not on yet, tapping one asks the grown-up question first and then does what was tapped.
 */
type GateFn = (then: () => void) => void
let gateFn: GateFn | null = null
export function setGateRequester(fn: GateFn | null) { gateFn = fn }
/** Run `then` now if edit mode is on, otherwise ask the grown-up question and run it after a correct answer. */
export function requestEdit(then: () => void) {
  if (grownUpMode) { then(); return }
  gateFn?.(then)
}
/** Enter edit mode directly (the visible "Edit" button, after the gate). */
export function enterEditMode() { setGrownUpMode(true) }
