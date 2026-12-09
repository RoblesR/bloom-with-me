/**
 * The creator: Ricardo's Bloom admin account. Only the creator can unlock a locked-in celebration
 * animation (and then swap the video or edit the neon word). Everyone else sees it as permanently locked.
 * Matched by email, case-insensitively. Client-side gating only (see docs/proposals for server enforcement).
 */
export const CREATOR_EMAILS = ['sr.rich52@gmail.com']

export function isCreator(account: { email?: string | null } | null | undefined): boolean {
  const e = account?.email?.trim().toLowerCase()
  return !!e && CREATOR_EMAILS.includes(e)
}
