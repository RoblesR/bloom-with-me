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

const listeners = new Set<() => void>()
let version = 0
export const avatarChoiceVersion = () => version
export function onAvatarChoiceChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }

export async function getSavedAvatarId(childId: string | null | undefined): Promise<string | null> {
  if (!childId) return null
  const c = await getStore().get<AvatarChoice>(avatarChoiceKey(childId))
  return c && typeof c.avatarId === 'string' ? c.avatarId : null
}

/** The avatar to use for this student: their saved choice if it is still unlocked, else the cartoon boy. */
export async function effectiveAvatarId(childId: string | null | undefined): Promise<string> {
  const saved = await getSavedAvatarId(childId)
  if (!saved || !getPickableAvatar(saved)) return DEFAULT_AVATAR_ID
  if (isStarterAvatarId(saved)) return saved
  return isAvatarUnlocked(saved, (await getPoints(childId)).total) ? saved : DEFAULT_AVATAR_ID
}

export class AvatarLockedError extends Error {}

/** Save the student's choice. Only an unlocked avatar can be chosen. */
export async function setAvatarChoice(childId: string, avatarId: string, points?: number): Promise<void> {
  if (!getPickableAvatar(avatarId)) throw new AvatarLockedError('That avatar does not exist.')
  if (!isStarterAvatarId(avatarId) && !isAvatarUnlocked(avatarId, points ?? (await getPoints(childId)).total)) throw new AvatarLockedError('Keep learning to unlock that avatar.')
  await getStore().set<AvatarChoice>(avatarChoiceKey(childId), { avatarId, chosenAt: Date.now() })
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
  return childId ? id : DEFAULT_AVATAR_ID
}
