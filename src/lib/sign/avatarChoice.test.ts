import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { recordTracing } from '../progress/tracing'
import { getPoints, POINTS } from '../progress/points'
import { markCardDone } from '../lessons/lessons'
import { learnedKey } from '../lessons/daily'
import { getStore } from '../storage/store'
import { scopeOf } from '../cloud/syncedStore'
import { BUILT_IN_AVATARS } from './avatars'
import { COMING_SOON_TIERS, EXTRA_AVATARS, isAvatarUnlocked, lockedAvatars, nextUnlock, unlockedAvatars, getPickableAvatar, type UnlockableAvatar } from './avatarUnlocks'
import { AvatarLockedError, DEFAULT_AVATAR_ID, avatarChoiceKey, effectiveAvatarId, getSavedAvatarId, setAvatarChoice } from './avatarChoice'
import { ManifestSignSource, CompositeSignSource, pickBestClip, planSigns, planFingerspell } from './signSource'
import type { SignClip, SignManifest } from './types'

beforeEach(() => { setStore(new MemoryStore()) })

const extra = (id: string, pointsRequired: number): UnlockableAvatar => ({ id, name: id, style: 'cartoon', isAvatar: true, image: `/avatars/${id}.webp`, alt: id, pointsRequired })

describe('avatar unlocks', () => {
  it('the four Bloom avatars are unlocked for every kid with zero points', () => {
    expect(unlockedAvatars(0).map((a) => a.id)).toEqual(['bloom-girl-cartoon', 'bloom-boy-cartoon', 'bloom-girl-real', 'bloom-boy-real'])
    for (const a of BUILT_IN_AVATARS) expect(isAvatarUnlocked(a.id, 0)).toBe(true)
    expect(isAvatarUnlocked('nope', 9999)).toBe(false)
  })
  it('no extra avatar art exists yet: the extra list is empty and only "coming soon" targets are offered', () => {
    expect(EXTRA_AVATARS).toHaveLength(0)
    expect(COMING_SOON_TIERS.length).toBeGreaterThan(0)
    expect(nextUnlock(0)).toEqual({ pointsRequired: COMING_SOON_TIERS[0], avatar: null })
    expect(nextUnlock(1_000_000)).toBeNull()
  })
  it('an extra avatar unlocks exactly at its point threshold', () => {
    const extras = [extra('star', 100), extra('moon', 40)]
    expect(unlockedAvatars(39, extras)).toHaveLength(4)
    expect(unlockedAvatars(40, extras).map((a) => a.id)).toContain('moon')
    expect(unlockedAvatars(100, extras)).toHaveLength(6)
    expect(lockedAvatars(0, extras).map((a) => a.id)).toEqual(['moon', 'star']) // nearest first
    expect(nextUnlock(40, extras)).toMatchObject({ pointsRequired: 100, avatar: { id: 'star' } })
    expect(isAvatarUnlocked('star', 99, extras)).toBe(false)
    expect(isAvatarUnlocked('star', 100, extras)).toBe(true)
    expect(getPickableAvatar('star', extras)?.id).toBe('star')
  })
})

describe('points come from the progress the app already records', () => {
  it('counts letters, words, lesson cards and learned daily words, and caps repeats', async () => {
    expect((await getPoints('kid')).total).toBe(0)
    expect((await getPoints(null)).total).toBe(0)
    await recordTracing('kid', 'letter', 'a')
    await recordTracing('kid', 'letter', 'B')
    await recordTracing('kid', 'word', 'apple')
    await recordTracing('other', 'word', 'apple') // another child: not counted
    await markCardDone('kid', 1, 'c1'); await markCardDone('kid', 1, 'c2')
    await getStore().set(learnedKey('kid', 'words'), ['cat', 'dog'])
    await getStore().set(learnedKey('kid', 'numbers'), ['1'])
    const p = await getPoints('kid')
    expect(p).toMatchObject({ letters: 2 * POINTS.letter, words: POINTS.word, lessonCards: 2 * POINTS.lessonCard, learnedWords: 3 * POINTS.learnedWord })
    expect(p.total).toBe(2 * POINTS.letter + POINTS.word + 2 * POINTS.lessonCard + 3 * POINTS.learnedWord)
  })
  it('the same word only earns points a few times', async () => {
    for (let i = 0; i < 10; i++) await recordTracing('kid', 'word', 'apple')
    expect((await getPoints('kid')).words).toBe(POINTS.repeatCap * POINTS.word)
  })
})

describe('the chosen avatar is saved per student', () => {
  it('a student with no saved choice gets the cartoon boy', async () => {
    expect(DEFAULT_AVATAR_ID).toBe('bloom-boy-cartoon')
    expect(await getSavedAvatarId('son')).toBeNull()
    expect(await effectiveAvatarId('son')).toBe('bloom-boy-cartoon')
    expect(await effectiveAvatarId(null)).toBe('bloom-boy-cartoon')
  })
  it('saves each student separately and can switch at any time', async () => {
    await setAvatarChoice('eva', 'bloom-girl-real')
    expect(await effectiveAvatarId('eva')).toBe('bloom-girl-real')
    expect(await effectiveAvatarId('son')).toBe('bloom-boy-cartoon') // untouched
    await setAvatarChoice('eva', 'bloom-boy-real')
    expect(await effectiveAvatarId('eva')).toBe('bloom-boy-real')
    expect(await getStore().get(avatarChoiceKey('eva'))).toMatchObject({ avatarId: 'bloom-boy-real' })
  })
  it('refuses an avatar that does not exist or is not unlocked', async () => {
    await expect(setAvatarChoice('eva', 'ghost')).rejects.toBeInstanceOf(AvatarLockedError)
    expect(await getSavedAvatarId('eva')).toBeNull()
  })
  it('a saved choice that is no longer valid falls back to the cartoon boy', async () => {
    await getStore().set(avatarChoiceKey('eva'), { avatarId: 'removed-avatar', chosenAt: 1 })
    expect(await effectiveAvatarId('eva')).toBe('bloom-boy-cartoon')
  })
  it('syncs with the family rows (existing family_kv scope, no schema change)', () => {
    expect(scopeOf(avatarChoiceKey('c1'))).toBe('family')
  })
})

const avatarClip = (gloss: string, avatarId: string, over: Partial<SignClip> = {}): SignClip => ({
  gloss, videoUrl: `/avatar-clips/${gloss}-${avatarId}.mp4`, signer: avatarId, license: "Performed from Ricardo Robles's own recording", source: 'avatar', verified: true, synthetic: true, kind: 'word',
  avatar: { avatarId, sourceClip: `ricardo-hand-clips/${gloss}.mp4` }, ...over,
})
const realClip = (gloss: string): SignClip => ({ gloss, videoUrl: `https://cdn.example/${gloss}.mp4`, signer: 'Maria', license: 'Bloom talent release v1', source: 'real', verified: true, kind: 'word' })
const manifest = (clips: SignClip[]): SignManifest => ({ version: 1, clips, wanted: [] })

describe('playback order with a chosen avatar', () => {
  it("prefers the chosen avatar's clip, and falls back to another avatar's clip when the chosen one has none", () => {
    const clips = [avatarClip('APPLE', 'bloom-girl-cartoon'), avatarClip('APPLE', 'bloom-boy-real')]
    expect(pickBestClip(clips, 'bloom-boy-real')?.avatar?.avatarId).toBe('bloom-boy-real')
    expect(pickBestClip(clips, 'bloom-girl-cartoon')?.avatar?.avatarId).toBe('bloom-girl-cartoon')
    expect(pickBestClip(clips, 'bloom-boy-cartoon')?.avatar?.avatarId).toBe('bloom-girl-cartoon') // chosen one has no clip: another avatar still signs
    expect(pickBestClip(clips)?.avatar?.avatarId).toBe('bloom-girl-cartoon') // no preference: unchanged order
  })
  it('a real verified clip always plays first, even when the chosen avatar has a clip', async () => {
    const source = new CompositeSignSource([new ManifestSignSource(manifest([realClip('APPLE')]), 'real'), new ManifestSignSource(manifest([avatarClip('APPLE', 'bloom-boy-cartoon')]), 'avatar')])
    const plan = await planSigns('apple', source, 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(plan.items[0]).toMatchObject({ type: 'clip', clip: { signer: 'Maria' } })
  })
  it("the avatar clip plays when there is no real clip, using the chosen avatar's version", async () => {
    const avatars = new ManifestSignSource(manifest([avatarClip('APPLE', 'bloom-girl-cartoon'), avatarClip('APPLE', 'bloom-boy-cartoon')]), 'avatar')
    const source = new CompositeSignSource([new ManifestSignSource(manifest([]), 'real'), avatars])
    const boy = await planSigns('apple', source, 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(boy.items[0]).toMatchObject({ type: 'clip', clip: { avatar: { avatarId: 'bloom-boy-cartoon' } } })
    const girl = await planSigns('apple', source, 'ASL', { avatarId: 'bloom-girl-cartoon' })
    expect(girl.items[0]).toMatchObject({ type: 'clip', clip: { avatar: { avatarId: 'bloom-girl-cartoon' } } })
  })
  it('no clip at all still fingerspells with "clip needed"; an avatar clip without Ricardo\'s source clip never plays', async () => {
    const bad = avatarClip('APPLE', 'bloom-boy-cartoon', { avatar: { avatarId: 'bloom-boy-cartoon', sourceClip: '' } })
    const source = new CompositeSignSource([new ManifestSignSource(manifest([bad]), 'avatar')])
    const plan = await planSigns('apple', source, 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(plan.items[0]).toMatchObject({ type: 'fingerspell', clipNeeded: true })
    expect(plan.refused[0].reason).toBe('no-source')
    const fs = await planFingerspell('hi', source, 'ASL', { avatarId: 'bloom-boy-cartoon' })
    expect(fs.items[0]).toMatchObject({ type: 'fingerspell', clipNeeded: true })
  })
})
