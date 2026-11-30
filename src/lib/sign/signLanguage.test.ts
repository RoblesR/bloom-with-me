import { beforeEach, describe, expect, it } from 'vitest'
import { CompositeSignSource, ManifestSignSource, LocalUploadSignSource, clipId, parseClipId, planFingerspell, planSigns, saveLocalClip } from './signSource'
import { toSteps } from './steps'
import type { SignClip, SignManifest } from './types'
import { setStore, MemoryStore } from '../storage/store'

const c = (gloss: string, extra: Partial<SignClip> = {}): SignClip => ({ gloss, videoUrl: `https://x/${extra.signLanguage ?? 'ASL'}-${gloss}.mp4`, signer: 'S', license: 'release', source: 't', verified: true, kind: 'word', ...extra })
const manifest: SignManifest = { version: 1, wanted: [], clips: [c('FS-A', { kind: 'fingerspell' }), c('APPLE'), c('FS-A', { kind: 'fingerspell', signLanguage: 'LSM' }), c('APPLE', { signLanguage: 'CSL', nativeGloss: '苹果' })] }

beforeEach(() => { setStore(new MemoryStore()) })

describe('sign languages are separate libraries', () => {
  it('clip ids: ASL:FS-A, LSM:FS-A; a bare gloss means ASL', () => {
    expect(clipId('LSM', 'fs-a')).toBe('LSM:FS-A')
    expect(parseClipId('LSM:FS-A')).toEqual({ signLanguage: 'LSM', gloss: 'FS-A' })
    expect(parseClipId('FS-A')).toEqual({ signLanguage: 'ASL', gloss: 'FS-A' })
    expect(parseClipId('THANK-YOU', 'CSL')).toEqual({ signLanguage: 'CSL', gloss: 'THANK-YOU' })
  })
  it('resolve() only returns clips in the requested sign language, never ASL for LSM', async () => {
    const m = new ManifestSignSource(manifest)
    expect((await m.resolve('FS-A'))?.videoUrl).toContain('ASL-FS-A')
    expect((await m.resolve('FS-A', 'LSM'))?.videoUrl).toContain('LSM-FS-A')
    expect(await m.resolve('APPLE', 'LSM')).toBeNull() // ASL APPLE exists, LSM doesn't: no substitute
    expect((await m.resolve('CSL:APPLE'))?.nativeGloss).toBe('苹果')
  })
  it('composite source filters out a misbehaving source that ignores the language', async () => {
    const sloppy = { id: 'sloppy', resolve: async () => c('APPLE'), list: async () => [] }
    expect(await new CompositeSignSource([sloppy]).resolve('APPLE', 'LSM')).toBeNull()
  })
  it('planSigns in LSM: a missing concept is a "not yet recorded" placeholder, not ASL and not English fingerspelling', async () => {
    const plan = await planSigns('apple', new ManifestSignSource(manifest), 'LSM')
    expect(plan.items.map((i) => i.type)).toEqual(['missing'])
    expect(toSteps(plan.items)).toEqual([{ kind: 'missing', signLanguage: 'LSM', label: 'APPLE' }])
    const csl = await planSigns('apple', new ManifestSignSource(manifest), 'CSL')
    expect(csl.items[0]).toMatchObject({ type: 'clip', clip: { signLanguage: 'CSL' } })
  })
  it('planFingerspell in LSM uses LSM letter clips only; letters without one are labeled cards', async () => {
    const p = await planFingerspell('AB', new ManifestSignSource(manifest), 'LSM')
    const letters = p.items[0].type === 'fingerspell' ? p.items[0].letters : []
    expect(letters[0].clip?.signLanguage).toBe('LSM')
    expect(letters[1].clip).toBeNull()
    const asl = await planFingerspell('AB', new ManifestSignSource(manifest))
    expect(asl.items[0].type === 'fingerspell' && asl.items[0].letters[0].clip?.signLanguage).toBeUndefined()
  })
  it('uploads keep their sign language; ASL uploads keep their old keys', async () => {
    const blob = new Blob(['x'])
    await saveLocalClip({ gloss: 'fs-a', blob, signer: 'S', license: 'r', source: 'u', verified: true })
    await saveLocalClip({ gloss: 'fs-a', signLanguage: 'LSM', blob, signer: 'S', license: 'r', source: 'u', verified: true })
    const src = new LocalUploadSignSource()
    expect((await src.resolve('FS-A'))?.signLanguage).toBe('ASL')
    expect((await src.resolve('FS-A', 'LSM'))?.signLanguage).toBe('LSM')
    expect(await src.resolve('FS-A', 'CSL')).toBeNull()
    expect((await src.list()).map((x) => x.signLanguage).sort()).toEqual(['ASL', 'LSM'])
  })
})
