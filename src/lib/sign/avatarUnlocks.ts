import { BUILT_IN_AVATARS, getAvatar, type BuiltInAvatar } from './avatars'

/**
 * Which avatars a kid can pick. The four built-in Bloom avatars are the starter pool: unlocked for every kid from the start.
 * More avatars are unlocked with points (src/lib/progress/points.ts). No extra avatar art exists yet, so EXTRA_AVATARS is empty.
 * To add one later: put its picture in public/avatars/ and add an entry here with its pointsRequired; the picker, unlocking and saving all work from this list.
 * NOTE: avatar-performed sign clips are still limited to the four built-in avatars by the playback policy (refusalReason), until the owner extends that rule.
 */
export interface UnlockableAvatar extends BuiltInAvatar { readonly pointsRequired: number }
export const EXTRA_AVATARS: readonly UnlockableAvatar[] = []

/** Point targets shown as locked "coming soon" slots while no extra avatar exists. They show a lock, never a made-up picture. */
export const COMING_SOON_TIERS: readonly number[] = [100, 250, 500]

export const STARTER_AVATARS: readonly BuiltInAvatar[] = BUILT_IN_AVATARS
export const isStarterAvatarId = (id: string | null | undefined) => !!id && STARTER_AVATARS.some((a) => a.id === id)

/** Any avatar a kid could pick: the four starters or an unlockable extra. */
export const getPickableAvatar = (id: string | null | undefined, extras: readonly UnlockableAvatar[] = EXTRA_AVATARS): BuiltInAvatar | undefined =>
  getAvatar(id) ?? extras.find((a) => a.id === id)

export const isAvatarUnlocked = (id: string | null | undefined, points: number, extras: readonly UnlockableAvatar[] = EXTRA_AVATARS): boolean =>
  isStarterAvatarId(id) || extras.some((a) => a.id === id && points >= a.pointsRequired)

export const unlockedAvatars = (points: number, extras: readonly UnlockableAvatar[] = EXTRA_AVATARS): BuiltInAvatar[] =>
  [...STARTER_AVATARS, ...extras.filter((a) => points >= a.pointsRequired)]

export const lockedAvatars = (points: number, extras: readonly UnlockableAvatar[] = EXTRA_AVATARS): UnlockableAvatar[] =>
  extras.filter((a) => points < a.pointsRequired).sort((a, b) => a.pointsRequired - b.pointsRequired)

/** The next point target the kid is working toward (a real avatar, or a coming-soon slot), or null when everything is unlocked. */
export function nextUnlock(points: number, extras: readonly UnlockableAvatar[] = EXTRA_AVATARS, tiers: readonly number[] = COMING_SOON_TIERS): { pointsRequired: number; avatar: UnlockableAvatar | null } | null {
  const locked = lockedAvatars(points, extras)
  if (locked.length) return { pointsRequired: locked[0].pointsRequired, avatar: locked[0] }
  const t = [...tiers].sort((a, b) => a - b).find((n) => points < n)
  return t === undefined ? null : { pointsRequired: t, avatar: null }
}
