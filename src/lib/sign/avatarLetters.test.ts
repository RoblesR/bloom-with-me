import { describe, expect, it } from 'vitest'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { AVATAR_MANIFEST, AVATAR_IDS } from './avatars'
import { CompositeSignSource, ManifestSignSource, isPlayable, planFingerspell, planSigns } from './signSource'
import { toSteps } from './steps'
import type { SignClip, SignManifest } from './types'

const LIVE = ['A', 'B', 'I', 'S', 'V', 'W', 'L', 'D', 'F', 'C', 'H', 'O', 'Y', 'E', 'P', 'G', 'J', 'K', 'Q', 'R', 'U', 'X', 'Z', 'T', 'M', 'N']
const SRC: Record<string, string> = { A: '09', B: '10', I: '18', S: '01', V: '04', W: '05', L: '21', D: '12', F: '14', C: '11', H: '17', O: '23', Y: '07', E: '13', P: 'clip-0155', G: '15', J: '20', K: '03', Q: '26', R: '27', U: '31', X: '06', Z: '08', T: '29', M: '22', N: '24' }
const WORD_CLIPS = ['SODA-POP', 'SODA']
const boy = () => AVATAR_MANIFEST.clips.filter((c) => c.avatar?.avatarId === 'bloom-boy-cartoon')
const girlReal = () => AVATAR_MANIFEST.clips.filter((c) => c.avatar?.avatarId === 'bloom-girl-real')
const girlCartoon = () => AVATAR_MANIFEST.clips.filter((c) => c.avatar?.avatarId === 'bloom-girl-cartoon')
const avatarSource = () => new CompositeSignSource([new ManifestSignSource({ version: 1, clips: [], wanted: [] }, 'real'), new ManifestSignSource(AVATAR_MANIFEST, 'avatar')])
const videoGlosses = (steps: ReturnType<typeof toSteps>) => steps.filter((s) => s.kind === 'video').map((s) => (s as { clip: SignClip }).clip.gloss)

describe('shipped cartoon-boy avatar letter clips', () => {
  it('every shipped avatar clip is a verified, licensed, playable clip with a video file in public/', () => {
    expect(AVATAR_MANIFEST.clips.length).toBeGreaterThanOrEqual(LIVE.length)
    for (const c of AVATAR_MANIFEST.clips) {
      expect(AVATAR_IDS).toContain(c.avatar?.avatarId)
      if (WORD_CLIPS.includes(c.gloss)) {
        // Word signs made from Ricardo's own filmed word clips (SODA POP, Dec 21, 2026), also played for SODA.
        expect(c.kind).toBe('word')
        expect(c.videoUrl.split('?')[0]).toBe('/avatar-clips/SODA-POP-' + c.avatar!.avatarId + '.mp4')
        expect(c.avatar?.showsHead).toBe(true)
      } else {
        expect(c.gloss).toMatch(/^FS-[A-Z]$/)
        expect(c.kind).toBe('fingerspell')
      }
      expect(c.verified).toBe(true)
      expect(c.synthetic).toBe(true)
      const file = join(process.cwd(), 'public', c.videoUrl.split('?')[0])
      expect(existsSync(file), c.videoUrl).toBe(true)
      expect(statSync(file).size).toBeLessThan(1_500_000)
    }
    for (const l of LIVE) {
      const c = boy().find((x) => x.gloss === 'FS-' + l)!
      expect(c, l).toBeTruthy()
      // N carries a ?v=n4 cache-bust so tablets fetch the corrected N clip.
      // J carries a ?v=j2 cache-bust so tablets fetch the corrected J clip (pinky already out at the start).
      // K carries a ?v=k3 cache-bust so tablets fetch the corrected K clip (thumb clearly defined between index and middle).
      const bust = l === 'N' ? '?v=n4' : l === 'J' ? '?v=j2' : l === 'K' ? '?v=k3' : ''
      expect(c.videoUrl).toBe('/avatar-clips/' + l + '-bloom-boy-cartoon.mp4' + bust)
      expect(c.avatar?.sourceClip).toBe('ricardo-hand-clips/' + SRC[l] + '-' + l + '.mp4')
      expect(c.signer).toBe('Bloom Boy')
    }
    // All 26 letters are shipped, including M and N redone from Ricardo's new Dec 19 videos.
    expect(new Set(boy().map((c) => c.gloss)).size).toBe(26 + WORD_CLIPS.length)
    for (const l of ['G', 'J', 'K', 'Q', 'R', 'U', 'X', 'Z', 'D', 'T', 'M', 'N']) {
      expect(boy().find((c) => c.gloss === 'FS-' + l)!.avatar?.showsHead, l).toBe(true)
    }
  })
  it('fingerspelling a word plays the avatar clip for each live letter and a letter card for the rest', async () => {
    const plan = await planFingerspell('abim', avatarSource(), 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(videoGlosses(toSteps(plan.items))).toEqual(['FS-A', 'FS-B', 'FS-I', 'FS-M'])
    expect(plan.missing).toEqual([])
  })
  it('a single letter typed as a word (sign player) also gets the avatar letter clip', async () => {
    for (const l of LIVE) {
      const plan = await planSigns(l, avatarSource(), 'ASL', { avatarId: 'bloom-boy-cartoon' })
      expect(videoGlosses(toSteps(plan.items)), l).toEqual(['FS-' + l])
    }
  })
  it('a kid who picked Bloom Girl (realistic) sees her own clip instead of falling back to Bloom Boy', async () => {
    const plan = await planFingerspell('A', avatarSource(), 'ASL', { avatarId: 'bloom-girl-real' })
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { avatar: { avatarId: 'bloom-girl-real' } } })
  })
  it('a real verified recording of a letter always plays before the avatar clip', async () => {
    const real: SignClip = { gloss: 'FS-A', videoUrl: 'https://cdn.example/FS-A.mp4', signer: 'Maria', license: 'Bloom talent release v1', source: 'real', verified: true, kind: 'fingerspell' }
    const src = new CompositeSignSource([new ManifestSignSource({ version: 1, clips: [real], wanted: [] } as SignManifest, 'real'), new ManifestSignSource(AVATAR_MANIFEST, 'avatar')])
    const plan = await planFingerspell('A', src, 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { signer: 'Maria' } })
    expect(isPlayable(real)).toBe(true)
  })
  it('APPLE fingerspelling uses each chosen avatar\'s own letter clips, never another signer', async () => {
    for (const id of AVATAR_IDS) {
      const plan = await planFingerspell('APPLE', avatarSource(), 'ASL', { avatarId: id })
      const clips = plan.items.flatMap((it) => (it.type === 'clip' ? [it.clip] : it.type === 'fingerspell' ? it.letters.map((l) => l.clip) : []))
      expect(clips.map((c) => c?.gloss), id).toEqual(['FS-A', 'FS-P', 'FS-P', 'FS-L', 'FS-E'])
      for (const c of clips) expect(c?.avatar?.avatarId, id).toBe(id)
    }
  })
})

describe('shipped realistic-girl avatar letter & SODA POP clips', () => {
  it('ships all 26 A-Z letters plus SODA-POP and SODA for bloom-girl-real with head visible', async () => {
    expect(new Set(girlReal().map((c) => c.gloss)).size).toBe(26 + WORD_CLIPS.length)
    for (const l of LIVE) {
      const c = girlReal().find((x) => x.gloss === 'FS-' + l)!
      expect(c, l).toBeTruthy()
      expect(c.videoUrl).toBe('/avatar-clips/' + l + '-bloom-girl-real.mp4')
      expect(c.avatar?.sourceClip).toBe('ricardo-hand-clips/' + SRC[l] + '-' + l + '.mp4')
      expect(c.avatar?.showsHead, l).toBe(true)
      expect(c.signer).toBe('Bloom Girl (realistic)')
    }
    for (const phrase of ['soda pop', 'Soda Pop', 'soda', 'SODA']) {
      const plan = await planSigns(phrase, avatarSource(), 'ASL', { avatarId: 'bloom-girl-real' })
      expect(plan.items.map((i) => i.type), phrase).toEqual(['clip'])
      const clip = (plan.items[0] as { clip: SignClip }).clip
      expect(clip.videoUrl, phrase).toBe('/avatar-clips/SODA-POP-bloom-girl-real.mp4')
      expect(clip.avatar?.avatarId).toBe('bloom-girl-real')
      expect(isPlayable(clip)).toBe(true)
    }
  })
})

describe('cartoon-boy SODA POP word sign, made from Ricardo\'s filmed SODA POP clip', () => {
  it('plays the cartoon boy SODA POP clip for "soda pop" and for "soda" instead of fingerspelling', async () => {
    for (const phrase of ['soda pop', 'Soda Pop', 'soda', 'SODA']) {
      const plan = await planSigns(phrase, avatarSource(), 'ASL', { avatarId: 'bloom-boy-cartoon' })
      expect(plan.items.map((i) => i.type), phrase).toEqual(['clip'])
      const clip = (plan.items[0] as { clip: SignClip }).clip
      expect(clip.videoUrl, phrase).toBe('/avatar-clips/SODA-POP-bloom-boy-cartoon.mp4')
      expect(clip.avatar?.avatarId).toBe('bloom-boy-cartoon')
      expect(isPlayable(clip)).toBe(true)
    }
  })
})

describe('shipped cartoon-girl avatar letter and word clips', () => {
  it('ships all 26 A-Z letters plus SODA-POP and SODA for bloom-girl-cartoon with head visible', async () => {
    expect(new Set(girlCartoon().map((c) => c.gloss)).size).toBe(26 + WORD_CLIPS.length)
    for (const l of LIVE) {
      const c = girlCartoon().find((x) => x.gloss === 'FS-' + l)!
      expect(c, l).toBeTruthy()
      expect(c.videoUrl).toBe('/avatar-clips/' + l + '-bloom-girl-cartoon.mp4')
      expect(c.avatar?.sourceClip).toBe('ricardo-hand-clips/' + SRC[l] + '-' + l + '.mp4')
      expect(c.avatar?.showsHead, l).toBe(true)
      expect(c.signer).toBe('Bloom Girl')
    }
    const planA = await planFingerspell('A', avatarSource(), 'ASL', { avatarId: 'bloom-girl-cartoon' })
    expect(planA.items[0]).toMatchObject({ type: 'clip', clip: { avatar: { avatarId: 'bloom-girl-cartoon' } } })
    for (const phrase of ['soda pop', 'Soda Pop', 'soda', 'SODA']) {
      const plan = await planSigns(phrase, avatarSource(), 'ASL', { avatarId: 'bloom-girl-cartoon' })
      expect(plan.items.map((i) => i.type), phrase).toEqual(['clip'])
      const clip = (plan.items[0] as { clip: SignClip }).clip
      expect(clip.videoUrl, phrase).toBe('/avatar-clips/SODA-POP-bloom-girl-cartoon.mp4')
      expect(clip.avatar?.avatarId).toBe('bloom-girl-cartoon')
      expect(isPlayable(clip)).toBe(true)
    }
  })
})

describe('shipped realistic-boy (bloom-boy-real) avatar letter & SODA POP clips', () => {
  it('ships all 26 A-Z letters plus SODA-POP and SODA for bloom-boy-real with head visible', async () => {
    const boyReal = AVATAR_MANIFEST.clips.filter((c) => c.avatar?.avatarId === 'bloom-boy-real')
    expect(new Set(boyReal.map((c) => c.gloss)).size).toBe(26 + WORD_CLIPS.length)
    for (const l of LIVE) {
      const c = boyReal.find((x) => x.gloss === 'FS-' + l)!
      expect(c, l).toBeTruthy()
      expect(c.videoUrl).toBe('/avatar-clips/' + l + '-bloom-boy-real.mp4')
      expect(c.avatar?.sourceClip).toBe('ricardo-hand-clips/' + SRC[l] + '-' + l + '.mp4')
      expect(c.avatar?.showsHead, l).toBe(true)
      expect(c.signer).toBe('Bloom Boy (realistic)')
    }
    const plan = await planFingerspell('abjnk', avatarSource(), 'ASL', { avatarId: 'bloom-boy-real' })
    expect(videoGlosses(toSteps(plan.items))).toEqual(['FS-A', 'FS-B', 'FS-J', 'FS-N', 'FS-K'])
    for (const step of toSteps(plan.items)) {
      expect(step).toMatchObject({ kind: 'video', clip: { avatar: { avatarId: 'bloom-boy-real' } } })
    }
    for (const phrase of ['soda pop', 'Soda Pop', 'soda', 'SODA']) {
      const sp = await planSigns(phrase, avatarSource(), 'ASL', { avatarId: 'bloom-boy-real' })
      expect(sp.items.map((i) => i.type), phrase).toEqual(['clip'])
      const clip = (sp.items[0] as { clip: SignClip }).clip
      expect(clip.videoUrl, phrase).toBe('/avatar-clips/SODA-POP-bloom-boy-real.mp4')
      expect(clip.avatar?.avatarId).toBe('bloom-boy-real')
      expect(isPlayable(clip)).toBe(true)
    }
  })
})
