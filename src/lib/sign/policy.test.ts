import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { CompositeSignSource, isPlayable, ManifestSignSource, MANIFEST, pickBestClip, planFingerspell, planSigns, refusalReason } from './signSource'
import { AVATAR_IDS, AVATAR_MANIFEST, BUILT_IN_AVATARS, isBuiltInAvatarId } from './avatars'
import { toSteps } from './steps'
import type { SignClip } from './types'

const base: SignClip = { gloss: 'HUNGRY', videoUrl: '/c/HUNGRY.mp4', signer: 'Real Signer', license: 'Bloom talent release v1', source: 'Bloom session', verified: true }
const src = (...clips: SignClip[]) => new ManifestSignSource({ version: 1, wanted: [], clips })

describe('sign playback policy: real, verified, licensed only', () => {
  it('accepts a verified, licensed recording', () => {
    expect(isPlayable(base)).toBe(true)
  })
  it('refuses unverified, unlicensed, synthetic and empty entries', () => {
    expect(refusalReason({ ...base, verified: false })).toBe('unverified')
    expect(refusalReason({ ...base, license: '' })).toBe('unlicensed')
    expect(refusalReason({ ...base, synthetic: true })).toBe('synthetic')
    expect(refusalReason({ ...base, videoUrl: '' })).toBe('no-media')
  })
  it('the player plan never includes a refused clip and shows "clip needed" + fingerspelling instead', async () => {
    const plan = await planSigns('Are you hungry?', src({ ...base, verified: false }, { ...base, gloss: 'YOU', synthetic: true }))
    expect(plan.items.every((i) => i.type === 'fingerspell')).toBe(true)
    expect(plan.missing).toEqual(expect.arrayContaining(['YOU', 'HUNGRY']))
    expect(plan.refused).toEqual(expect.arrayContaining([{ gloss: 'HUNGRY', reason: 'unverified' }, { gloss: 'YOU', reason: 'synthetic' }]))
    expect(toSteps(plan.items).every((s) => s.kind === 'letter')).toBe(true)
  })
  it('fingerspelling uses verified letter clips or verified static diagrams, labeled letter cards otherwise', async () => {
    const plan = await planFingerspell('AB', src(
      { ...base, gloss: 'FS-A', kind: 'diagram', videoUrl: '/diagrams/A.svg' },
      { ...base, gloss: 'FS-B', verified: false },
    ))
    expect(toSteps(plan.items).map((s) => s.kind)).toEqual(['diagram', 'letter'])
    expect(plan.missing).toEqual(['FS-B'])
  })
  it('the shipped manifest only contains verified, licensed, non-synthetic clips', () => {
    for (const c of MANIFEST.clips) expect(refusalReason(c)).toBeNull()
  })
})

const avatarClip: SignClip = {
  gloss: 'HUNGRY', videoUrl: '/avatar-clips/HUNGRY-bloom-girl-cartoon.mp4', signer: 'Bloom Girl', license: "Performed from Ricardo Robles's own recording",
  source: 'Avatar-performed from Ricardo hand clip', verified: true, synthetic: true, kind: 'word',
  avatar: { avatarId: 'bloom-girl-cartoon', sourceClip: 'ricardo-hand-clips/hungry.mp4' },
}

describe('avatar-performed signs: only the four built-in avatars, only from Ricardo\'s own clip', () => {
  it('there are exactly four built-in avatars, each flagged isAvatar, with pictures', () => {
    expect(BUILT_IN_AVATARS).toHaveLength(4)
    expect(new Set(AVATAR_IDS).size).toBe(4)
    for (const a of BUILT_IN_AVATARS) { expect(a.isAvatar).toBe(true); expect(a.image).toMatch(/^\/avatars\/.+\.webp$/); expect(isBuiltInAvatarId(a.id)).toBe(true) }
    expect(isBuiltInAvatarId('someone-else')).toBe(false)
  })
  it('plays an avatar clip for each of the four avatars when it names a source hand clip', () => {
    for (const id of AVATAR_IDS) expect(isPlayable({ ...avatarClip, avatar: { avatarId: id, sourceClip: 'a.mp4' } })).toBe(true)
  })
  it('refuses an avatar clip for any other avatar id', () => {
    expect(refusalReason({ ...avatarClip, avatar: { avatarId: 'robot-9000', sourceClip: 'a.mp4' } })).toBe('synthetic')
    expect(refusalReason({ ...avatarClip, signerId: 'bloom-boy-cartoon' })).toBe('synthetic') // signer must match the avatar
  })
  it('refuses an avatar clip with no source hand clip', () => {
    expect(refusalReason({ ...avatarClip, avatar: { avatarId: 'bloom-girl-cartoon', sourceClip: '' } })).toBe('no-source')
    expect(refusalReason({ ...avatarClip, avatar: { avatarId: 'bloom-girl-cartoon', sourceClip: '   ' } })).toBe('no-source')
  })
  it('still refuses other synthetic clips, and avatar clips that are unverified, unlicensed or empty', () => {
    expect(refusalReason({ ...base, synthetic: true })).toBe('synthetic')
    expect(refusalReason({ ...avatarClip, avatar: undefined })).toBe('synthetic') // generated, no avatar provenance
    expect(refusalReason({ ...avatarClip, verified: false })).toBe('unverified')
    expect(refusalReason({ ...avatarClip, license: '' })).toBe('unlicensed')
    expect(refusalReason({ ...avatarClip, videoUrl: '' })).toBe('no-media')
  })
  it('the shipped avatar manifest only contains clips the policy allows', () => {
    for (const c of AVATAR_MANIFEST.clips) { expect(c.avatar).toBeTruthy(); expect(refusalReason(c)).toBeNull() }
  })
})

describe('fallback order: real verified clip, then avatar clip, then fallback', () => {
  it('picks the real verified clip over an avatar clip, whatever the order', () => {
    expect(pickBestClip([avatarClip, base])).toBe(base)
    expect(pickBestClip([base, avatarClip])).toBe(base)
  })
  it('picks the avatar clip when the real clip is missing or not yet verified', () => {
    expect(pickBestClip([avatarClip])).toBe(avatarClip)
    expect(pickBestClip([{ ...base, verified: false }, avatarClip])).toBe(avatarClip)
  })
  it('never picks a refused avatar clip over a clip the player may use', () => {
    const bad = { ...avatarClip, avatar: { avatarId: 'robot-9000', sourceClip: 'a.mp4' } }
    expect(pickBestClip([bad, base])).toBe(base)
  })
  it('the player plan uses the real clip first', async () => {
    const plan = await planSigns('hungry', new CompositeSignSource([src(avatarClip), src(base)]))
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { signer: 'Real Signer' } })
  })
  it('the player plan uses the avatar clip when no real clip exists', async () => {
    const plan = await planSigns('hungry', new CompositeSignSource([src(avatarClip)]))
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { signer: 'Bloom Girl' } })
    expect(plan.missing).toEqual([])
  })
  it('falls back to "clip needed" + fingerspelling when there is neither, and when the avatar clip is refused', async () => {
    const none = await planSigns('hungry', new CompositeSignSource([src()]))
    expect(none.items[0].type).toBe('fingerspell')
    expect(none.missing).toContain('HUNGRY')
    const refused = await planSigns('hungry', new CompositeSignSource([src({ ...avatarClip, avatar: { avatarId: 'robot-9000', sourceClip: 'a.mp4' } })]))
    expect(refused.items[0].type).toBe('fingerspell')
    expect(refused.refused).toEqual([{ gloss: 'HUNGRY', reason: 'synthetic' }])
  })
})

describe('no signing-character renderer anywhere in the app (avatar signs are plain videos)', () => {
  const files: string[] = []
  const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f) && files.push(p) })
  walk(join(__dirname, '..', '..'))
  it('has no 3D / animated-character / text-to-video signing code or dependencies', () => {
    const banned = /from\s+['"](three|@react-three\/[\w-]+|@?babylonjs[\w/-]*|pixi[\w.-]*|lottie[\w-]*|@?spine[\w/-]*|live2d[\w-]*)['"]|\b(SignAvatar|signingAvatar|AvatarSigner|textToVideo|generateVideo|SiGML|CWASA)\b/
    const offenders = files.filter((f) => banned.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
    const pkg = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'package.json'), 'utf8'))
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(deps.filter((d) => /three|babylon|pixi|lottie|avatar|spine|live2d/.test(d))).toEqual([])
  })
})
