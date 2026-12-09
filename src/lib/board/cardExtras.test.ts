import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '../storage/store'
import { ANIM_MAX_BYTES, getCardAnimation, isCardLocked, removeCardAnimation, saveCardAnimation, setCardLocked } from './cardMedia'
import { scopeOf } from '../cloud/syncedStore'
import { FAMILY_CLIP_MAX_BYTES, getFamilyClip, hideFamilyClip, restoreFamilyClip, saveFamilyClip } from '../sign/familyClips'
import { defaultSignSource } from '../sign/signSource'

beforeEach(() => setStore(new MemoryStore()))
const file = (n: number, type: string) => new Blob([new Uint8Array(n)], { type })

describe('picture lock and animation storage (family scope, so it syncs)', () => {
  it('lock state is saved and cleared per card', async () => {
    expect(await isCardLocked('mcdonald-s')).toBe(false)
    await setCardLocked('mcdonald-s', true)
    expect(await isCardLocked('mcdonald-s')).toBe(true)
    expect(await isCardLocked('burger-king')).toBe(false)
    await setCardLocked('mcdonald-s', false)
    expect(await isCardLocked('mcdonald-s')).toBe(false)
  })
  it('animation accepts GIF/WebP/MP4/WebM under 3 MB and refuses others', async () => {
    await saveCardAnimation('k', file(1000, 'image/gif'))
    expect((await getCardAnimation('k'))?.type).toBe('image/gif')
    await expect(saveCardAnimation('k', file(10, 'image/png'))).rejects.toThrow(/GIF/)
    await expect(saveCardAnimation('k', file(ANIM_MAX_BYTES + 1, 'video/mp4'))).rejects.toThrow(/3 MB/)
    await removeCardAnimation('k')
    expect(await getCardAnimation('k')).toBeUndefined()
  })
  it('the new keys sync with the family, not the shared org library', () => {
    for (const k of ['cardlock:x', 'cardanim:x', 'familyclip:APPLE']) expect(scopeOf(k)).toBe('family')
    expect(scopeOf('clip:APPLE')).toBe('org')
  })
})

describe('family sign-clip overrides', () => {
  it('a family recording is played instead of the library clip; hiding removes it for this family; restore brings the library back', async () => {
    const src = defaultSignSource()
    const lib = await src.resolve('APPLE')
    await saveFamilyClip('APPLE', file(1000, 'video/mp4'))
    const own = await src.resolve('APPLE')
    expect(own?.source).toBe('Family recording')
    await hideFamilyClip('APPLE')
    expect(await src.resolve('APPLE')).toBeNull()
    await restoreFamilyClip('APPLE')
    expect((await src.resolve('APPLE'))?.videoUrl).toBe(lib?.videoUrl)
    expect(await getFamilyClip('APPLE')).toBeUndefined()
  })
  it('refuses non-video and oversized files', async () => {
    await expect(saveFamilyClip('APPLE', file(10, 'image/png'))).rejects.toThrow(/video/)
    await expect(saveFamilyClip('APPLE', file(FAMILY_CLIP_MAX_BYTES + 1, 'video/mp4'))).rejects.toThrow(/25 MB/)
  })
})
