import type { SignClip } from './types'

/** True when an avatar clip is a hand close-up, so the chosen avatar's face must stay on screen beside the hand. */
export function avatarClipNeedsFace(clip: SignClip | null | undefined): boolean {
  return !!clip?.avatar && clip.kind !== 'diagram' && clip.avatar.showsHead !== true
}
