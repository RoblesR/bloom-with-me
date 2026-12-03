import { describe, it, expect, beforeEach } from 'vitest'
import { toGloss, fingerspellLetters } from './gloss'
import { CompositeSignSource, ManifestSignSource, LocalUploadSignSource, planSigns, saveLocalClip, MANIFEST } from './signSource'
import { MemoryStore, setStore } from '../storage/store'
import type { SignClip } from './types'

const g = (p: string) => toGloss(p).tokens.map((t) => t.gloss)

describe('toGloss', () => {
  it('drops articles/copulas and maps words', () => {
    expect(g('Are you hungry?')).toEqual(['YOU', 'HUNGRY'])
    expect(toGloss('Are you hungry?').question).toBe('yes-no')
  })
  it('matches multi-word phrases longest first', () => {
    expect(g('Do you need to go to the restroom?')).toEqual(['YOU', 'NEED', 'BATHROOM'])
    expect(g('Thank you')).toEqual(['THANK-YOU'])
  })
  it('moves WH words to the end', () => {
    const r = toGloss('Where is your car?')
    expect(r.tokens.map((t) => t.gloss)).toEqual(['YOUR', 'CAR', 'WHERE'])
    expect(r.question).toBe('wh')
  })
  it('marks capitalized names for fingerspelling, passes unknown words through', () => {
    const r = toGloss("Do you want to go to Rosa's or the zoo?")
    expect(r.tokens.map((t) => t.gloss)).toEqual(['YOU', 'WANT', 'GO', 'ROSAS', 'OR', 'ZOO'])
    expect(r.tokens.find((t) => t.gloss === 'ROSAS')?.fingerspell).toBe(true)
    expect(r.tokens.find((t) => t.gloss === 'ZOO')?.fingerspell).toBe(false)
  })
  it('fingerspells letters only', () => {
    expect(fingerspellLetters("Rosa's")).toEqual(['R', 'O', 'S', 'A', 'S'])
  })
})

const clip = (gloss: string, verified = true, signer = 'Test Signer'): SignClip => ({
  gloss, videoUrl: `/clips/${gloss}.mp4`, signer, license: 'Bloom release v1', source: 'test', verified,
})

describe('sign sources', () => {
  beforeEach(() => setStore(new MemoryStore()))
  it('ships no third-party clips by default', () => {
    expect(MANIFEST.clips).toEqual([])
    expect(MANIFEST.wanted).toContain('HUNGRY')
  })
  it('prefers verified clips across sources', async () => {
    const a = new ManifestSignSource({ version: 1, wanted: [], clips: [clip('HUNGRY', false, 'A')] }, 'a')
    const b = new ManifestSignSource({ version: 1, wanted: [], clips: [clip('HUNGRY', true, 'B')] }, 'b')
    expect((await new CompositeSignSource([a, b]).resolve('hungry'))?.signer).toBe('B')
  })
  it('plans clips back-to-back and reports missing glosses with fingerspelling fallback', async () => {
    const src = new ManifestSignSource({ version: 1, wanted: [], clips: [clip('YOU'), clip('FS-H')] })
    const plan = await planSigns('Are you hungry?', src)
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { gloss: 'YOU' } })
    expect(plan.items[1]).toMatchObject({ type: 'fingerspell', clipNeeded: true })
    expect(plan.missing).toContain('HUNGRY')
    expect(plan.missing).not.toContain('FS-H')
    expect(plan.missing).toContain('FS-U')
  })
  it('resolves locally uploaded clips', async () => {
    await saveLocalClip({ gloss: 'water', blob: new Blob(['x']), signer: 'Mom', license: 'family', source: 'upload', verified: false })
    const c = await new LocalUploadSignSource().resolve('WATER')
    expect(c).toMatchObject({ gloss: 'WATER', signer: 'Mom', verified: false })
    // stored, but not playable until a Deaf reviewer verifies it
    const plan = await planSigns('water', new LocalUploadSignSource())
    expect(plan.refused).toEqual([{ gloss: 'WATER', reason: 'unverified' }])
  })
})

import { ClipLockedError, deleteLocalClip, getLocalClip, saveLocalClip as saveClip } from './signSource'
describe('clip lock (device side; the database trigger is the real gate)', () => {
  beforeEach(() => setStore(new MemoryStore()))
  const base = { gloss: 'APPLE', signLanguage: 'ASL' as const, blob: new Blob(['1']), signer: 'Maria', license: 'v1', source: 's', verified: false, kind: 'word' as const }
  it('locks automatically on save', async () => {
    await saveClip(base)
    expect((await getLocalClip('APPLE'))?.locked).toBe(true)
  })
  it('refuses to replace or delete a locked clip unless the caller is an unlocker', async () => {
    await saveClip(base)
    await expect(saveClip({ ...base, blob: new Blob(['2']) })).rejects.toBeInstanceOf(ClipLockedError)
    await expect(deleteLocalClip('APPLE')).rejects.toBeInstanceOf(ClipLockedError)
    await saveClip({ ...base, blob: new Blob(['2']) }, { unlocker: true })
    expect(await (await getLocalClip('APPLE'))!.blob.text()).toBe('2')
    expect((await getLocalClip('APPLE'))?.locked).toBe(true) // replacing locks it again
    await deleteLocalClip('APPLE', undefined, { unlocker: true })
    expect(await getLocalClip('APPLE')).toBeUndefined()
  })
  it('locks per sign language: an ASL lock does not block a first LSM clip', async () => {
    await saveClip(base)
    await saveClip({ ...base, signLanguage: 'LSM' })
    expect((await getLocalClip('APPLE', 'LSM'))?.locked).toBe(true)
  })
})
