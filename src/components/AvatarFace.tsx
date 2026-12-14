import { getPickableAvatar } from '../lib/sign/avatarUnlocks'
import { avatarForWord, type BuiltInAvatar } from '../lib/sign/avatars'

/**
 * The chosen avatar's face, shown in a corner of the sign square while an avatar-performed sign clip plays.
 * The avatar clips are hand close-ups (the head is not in the video), so this keeps the avatar's face visible
 * the whole time the hand is signing, for every avatar (cartoon girl/boy, realistic girl/boy).
 */
export function AvatarFace({ avatarId, word }: { avatarId?: string; word?: string }) {
  const a: BuiltInAvatar = getPickableAvatar(avatarId) ?? avatarForWord(word ?? '')
  return (
    <span className="avatar-face" data-testid="avatar-face" data-avatar={a.id} aria-hidden="true">
      <img src={a.image} alt="" decoding="async" />
    </span>
  )
}
