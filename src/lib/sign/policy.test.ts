import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isPlayable, ManifestSignSource, MANIFEST, planFingerspell, planSigns, refusalReason } from './signSource'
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

describe('no generated or animated signing character anywhere in the app', () => {
  const files: string[] = []
  const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f) && files.push(p) })
  walk(join(__dirname, '..', '..'))
  it('has no avatar / 3D / text-to-video signing code or dependencies', () => {
    const banned = /from\s+['"](three|@react-three\/[\w-]+|@?babylonjs[\w/-]*|pixi[\w.-]*|lottie[\w-]*|@?spine[\w/-]*|live2d[\w-]*)['"]|\b(SignAvatar|signingAvatar|AvatarSigner|textToVideo|generateVideo|SiGML|CWASA)\b/
    const offenders = files.filter((f) => banned.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
    const pkg = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'package.json'), 'utf8'))
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(deps.filter((d) => /three|babylon|pixi|lottie|avatar|spine|live2d/.test(d))).toEqual([])
  })
})
