import avatarManifestJson from '../../../sign-library/avatar-clips.json'
import type { SignClip, SignManifest } from './types'

/**
 * The four built-in Bloom avatar signers. Ricardo Robles (owner) allowed these four, and only these four, to
 * perform signs on screen. Every avatar-performed clip must point back to his own filmed hand clip
 * (SignClip.avatar.sourceClip). Any other generated, animated or avatar signing is still refused.
 * All four wear a "Bloom with me" shirt. Pictures are original art, with no real company logos.
 */
export interface BuiltInAvatar {
  readonly id: string
  readonly name: string
  readonly style: 'cartoon' | 'realistic'
  /** Always true: lets lists tell a built-in avatar apart from a real featured signer. */
  readonly isAvatar: true
  /** Path under /public. */
  readonly image: string
  /** Short description for screen readers. */
  readonly alt: string
}

export const BUILT_IN_AVATARS: readonly BuiltInAvatar[] = [
  { id: 'bloom-girl-cartoon', name: 'Bloom Girl', style: 'cartoon', isAvatar: true, image: '/avatars/bloom-girl-cartoon.webp', alt: 'Bloom Girl, a cartoon girl in a pink "Bloom with me" shirt with a flower' },
  { id: 'bloom-boy-cartoon', name: 'Bloom Boy', style: 'cartoon', isAvatar: true, image: '/avatars/bloom-boy-cartoon.webp', alt: 'Bloom Boy, a cartoon boy in a yellow "Bloom with me" shirt with a flower' },
  { id: 'bloom-girl-real', name: 'Bloom Girl (realistic)', style: 'realistic', isAvatar: true, image: '/avatars/bloom-girl-real.webp', alt: 'Bloom Girl, a realistic-style girl in a mint "Bloom with me" shirt with a butterfly' },
  { id: 'bloom-boy-real', name: 'Bloom Boy (realistic)', style: 'realistic', isAvatar: true, image: '/avatars/bloom-boy-real.webp', alt: 'Bloom Boy, a realistic-style boy in an orange "Bloom with me" shirt with a sun' },
]

export const AVATAR_IDS: readonly string[] = BUILT_IN_AVATARS.map((a) => a.id)
export const isBuiltInAvatarId = (id: string | null | undefined): id is string => !!id && AVATAR_IDS.includes(id)
export const getAvatar = (id: string | null | undefined): BuiltInAvatar | undefined => BUILT_IN_AVATARS.find((a) => a.id === id)

/** A word's stand-in avatar: stable per word, so a card always shows the same one. */
export function avatarForWord(word: string): BuiltInAvatar {
  let h = 0
  for (const ch of word.trim().toUpperCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return BUILT_IN_AVATARS[h % BUILT_IN_AVATARS.length]
}

/**
 * Avatar-performed clips live in sign-library/avatar-clips.json (no database, no migration). Each entry needs
 * { gloss, videoUrl, signer: avatar name, license, source, verified, avatar: { avatarId, sourceClip } }.
 * videoUrl can be a /public path or an existing storage URL. Empty until Ricardo's hand clips are turned into avatar videos.
 */
export const AVATAR_MANIFEST = avatarManifestJson as unknown as SignManifest
export const avatarClipsFor = (avatarId: string): SignClip[] => AVATAR_MANIFEST.clips.filter((c) => c.avatar?.avatarId === avatarId)
