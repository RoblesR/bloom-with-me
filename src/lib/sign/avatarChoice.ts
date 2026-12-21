import { useEffect, useState, useSyncExternalStore } from 'react'
import { getStore } from '../storage/store'
import { getPoints } from '../progress/points'
import { isAvatarUnlocked, isStarterAvatarId, getPickableAvatar } from './avatarUnlocks'

/**
 * Which avatar performs a student's signs. One small record per student: "avatarpref:<childId>", kept in the same key/value
 * store as the rest of the child's data (it syncs with the family's rows, no schema change). A classroom student uses the same childId as their profile.
 * A student with no saved choice gets the cartoon boy. The app has no reliable way to tell which profile is Ricardo's son, so this default applies to every student.
 */
export const DEFAULT_AVATAR_ID = 'bloom-boy-cartoon'
export interface AvatarChoice { avatarId: string; chosenAt: number }
export const avatarChoiceKey = (childId: string) => `avatarpref:${childId}`
/**
 * With no kid picked (a signed-out visitor, or an admin opening My signer on their own), the choice is kept for this device,
 * so anyone can still pick one of the four starter signers and it sticks across reloads. Each kid's own saved choice still wins for that kid.
 */
export const DEVICE_AVATAR_KEY = 'avatarpref-device'

const listeners = new Set<() => void>()
let version = 0
export const avatarChoiceVersion = () => version
export function onAvatarChoiceChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }

/**
 * The no-kid (device) choice lives in localStorage, not the key/value store: the word loop looks the avatar up before planning signs,
 * and IndexedDB reads can stall under fake timers in tests, while localStorage is instant and still survives reloads.
 */
function readDeviceChoice(): string | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEVICE_AVATAR_KEY) : null
    const c = raw ? (JSON.parse(raw) as AvatarChoice) : null
    return c && typeof c.avatarId === 'string' ? c.avatarId : null
  } catch { return null }
}

async function readChoice(key: string): Promise<string | null> {
  try {
    const c = await getStore().get<AvatarChoice>(key)
    return c && typeof c.avatarId === 'string' ? c.avatarId : null
  } catch { return null }
}

export async function getSavedAvatarId(childId: string | null | undefined): Promise<string | null> {
  if (!childId) return null
  return readChoice(avatarChoiceKey(childId))
}

async function pointsFor(childId: string | null | undefined): Promise<number> {
  if (!childId) return 0
  try { return (await getPoints(childId)).total } catch { return 0 }
}

/** The avatar to use for this student: their saved choice if it is still unlocked, else the cartoon boy. */
export async function effectiveAvatarId(childId: string | null | undefined): Promise<string> {
  const saved = childId ? await getSavedAvatarId(childId) : readDeviceChoice()
  if (!saved || !getPickableAvatar(saved)) return DEFAULT_AVATAR_ID
  if (isStarterAvatarId(saved)) return saved
  return childId && isAvatarUnlocked(saved, await pointsFor(childId)) ? saved : DEFAULT_AVATAR_ID
}

export class AvatarLockedError extends Error {}

/** Save the student's choice. Only an unlocked avatar can be chosen. */
export async function setAvatarChoice(childId: string | null | undefined, avatarId: string, points?: number): Promise<void> {
  if (!getPickableAvatar(avatarId)) throw new AvatarLockedError('That avatar does not exist.')
  if (!isStarterAvatarId(avatarId) && (!childId || !isAvatarUnlocked(avatarId, points ?? (await pointsFor(childId))))) throw new AvatarLockedError('Keep learning to unlock that avatar.')
  const choice: AvatarChoice = { avatarId, chosenAt: Date.now() }
  if (childId) await getStore().set<AvatarChoice>(avatarChoiceKey(childId), choice)
  else localStorage.setItem(DEVICE_AVATAR_KEY, JSON.stringify(choice))
  version++
  listeners.forEach((f) => f())
}

/** The student's chosen avatar (cartoon boy when no student or no choice), kept up to date when the choice changes. */
export function useChosenAvatarId(childId: string | null | undefined): string {
  const v = useSyncExternalStore(onAvatarChoiceChange, avatarChoiceVersion, avatarChoiceVersion)
  const [id, setId] = useState(DEFAULT_AVATAR_ID)
  useEffect(() => {
    let alive = true
    effectiveAvatarId(childId).then((a) => { if (alive) setId(a) }).catch(() => { if (alive) setId(DEFAULT_AVATAR_ID) })
    return () => { alive = false }
  }, [childId, v])
  return id
}
