import { describe, expect, it } from 'vitest'
import { avatarClipNeedsFace } from './avatarPlayback'
import { AVATAR_MANIFEST } from './avatars'
import type { SignClip } from './types'

describe('avatar clip face fallback', () => {
  it('cartoon boy A/P/L/E are hand close-ups, so the face overlay is required', () => {
    for (const l of ['A', 'P', 'L', 'E']) {
      const c = AVATAR_MANIFEST.clips.find((x) => x.avatar?.avatarId === 'bloom-boy-cartoon' && x.gloss === 'FS-' + l) as SignClip
      expect(avatarClipNeedsFace(c), l).toBe(true)
    }
  })
  it('the other three signers already show their own head on A, so no hand-only fallback', () => {
    for (const id of ['bloom-girl-cartoon', 'bloom-girl-real', 'bloom-boy-real']) {
      const c = AVATAR_MANIFEST.clips.find((x) => x.avatar?.avatarId === id && x.gloss === 'FS-A') as SignClip
      expect(c.avatar?.showsHead, id).toBe(true)
      expect(avatarClipNeedsFace(c), id).toBe(false)
    }
  })
})
