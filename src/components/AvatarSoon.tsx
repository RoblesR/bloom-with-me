import { AVATAR_MANIFEST, avatarForWord, getAvatar, type BuiltInAvatar } from '../lib/sign/avatars'
import { getPickableAvatar } from '../lib/sign/avatarUnlocks'
import { normalizeGloss } from '../lib/sign/gloss'
import { isPlayable } from '../lib/sign/signSource'

/**
 * Stand-in shown where a sign would play when no clip exists yet: the student's chosen avatar's picture (or a word-based one when no student is picked) and a gentle label.
 * It is a still picture. It never moves and never pretends to be signing.
 */
export function AvatarSoon({ word, avatarId, size = 96, label = 'Sign coming soon', fill = false }: { word?: string; avatarId?: string; size?: number; label?: string; /** Fill the sign square beside a word card (the avatar's still picture, sized to the square). */ fill?: boolean }) {
  const a: BuiltInAvatar = getPickableAvatar(avatarId) ?? avatarForWord(word ?? '')
  return (
    <figure className={`avatar-soon${fill ? ' avatar-soon-fill' : ''}`} data-testid="avatar-soon" data-avatar={a.id} style={{ margin: 0 }}>
      <img src={a.image} alt={a.alt} width={size} height={size} loading="lazy" decoding="async" style={fill ? undefined : { width: size, height: size }} />
      <figcaption className="badge" data-testid="avatar-soon-label">{label}</figcaption>
    </figure>
  )
}

/** The avatar-performed clip for a word, if one is in the avatar manifest and the policy allows it. */
export const avatarClipForWord = (word: string) =>
  AVATAR_MANIFEST.clips.find((c) => normalizeGloss(c.gloss) === normalizeGloss(word) && isPlayable(c)) ?? null

/** Small row chip for the card library: which avatar stands in for this word and whether its sign is ready. Shown only when the card has no real sign clip. */
export function AvatarSignChip({ word }: { word: string }) {
  const ready = avatarClipForWord(word)
  const a = (ready?.avatar && getAvatar(ready.avatar.avatarId)) || avatarForWord(word)
  return (
    <span className="avatar-chip" data-testid="avatar-chip">
      <img src={a.image} alt="" loading="lazy" decoding="async" />
      <span className="badge">{ready ? `${a.name} sign ready` : 'Sign coming soon'}</span>
    </span>
  )
}
