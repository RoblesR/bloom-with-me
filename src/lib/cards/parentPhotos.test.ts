import { beforeEach, describe, expect, it } from 'vitest'
import { builtinPhotoUrl } from './builtinPhotos'
import { builtInDefinition } from './definitions'
import { getParentPhoto, parentPictureFor, parentRoleForWord, parentRoleInText, removeParentPhotos, resetParentPhoto, saveParentPhoto } from './parentPhotos'
import { MemoryStore, setStore } from '../storage/store'
import { scopeOf } from '../cloud/syncedStore'

const pic = (name: string) => new Blob([name], { type: 'image/webp' })

beforeEach(() => {
  setStore(new MemoryStore())
  globalThis.fetch = (async (url: string) => ({ ok: true, blob: async () => pic('default:' + url) })) as unknown as typeof fetch
})

describe('default MOM and DAD cartoon cards', () => {
  it('MOM and DAD (and mommy / daddy / mama / papa) use the built-in 3D cartoon cards', () => {
    expect(builtinPhotoUrl('MOM')).toBe('/cards/mom-card.webp')
    expect(builtinPhotoUrl('mom')).toBe('/cards/mom-card.webp')
    expect(builtinPhotoUrl('Mommy')).toBe('/cards/mom-card.webp')
    expect(builtinPhotoUrl('mama')).toBe('/cards/mom-card.webp')
    expect(builtinPhotoUrl('DAD')).toBe('/cards/dad-card.webp')
    expect(builtinPhotoUrl('daddy')).toBe('/cards/dad-card.webp')
    expect(builtinPhotoUrl('Papa')).toBe('/cards/dad-card.webp')
  })
  it('the flip-back definition is the kid-friendly MOM / DAD line, also for mommy and daddy', () => {
    expect(builtInDefinition('MOM')).toBe('Mom is your mother, a grown-up who loves you and takes care of you.')
    expect(builtInDefinition('DAD')).toBe('Dad is your father, a grown-up who loves you and takes care of you.')
    expect(builtInDefinition('mommy')).toBe(builtInDefinition('MOM'))
    expect(builtInDefinition('daddy')).toBe(builtInDefinition('DAD'))
  })
  it('recognizes mom and dad words, and short Talk board phrases about them', () => {
    expect(parentRoleForWord('MOM')).toBe('mom')
    expect(parentRoleForWord('mamá')).toBe('mom')
    expect(parentRoleForWord('Dad')).toBe('dad')
    expect(parentRoleForWord('papá')).toBe('dad')
    expect(parentRoleForWord('DOG')).toBeNull()
    expect(parentRoleInText('my mom')).toBe('mom')
    expect(parentRoleInText('I love dad')).toBe('dad')
    expect(parentRoleInText('mom and dad')).toBeNull()
  })
})

describe('per-student Mom and Dad photos', () => {
  it('a student with no photo sees the default cartoon cards', async () => {
    expect(await parentPictureFor('MOM', 'child_a')).toMatchObject({ source: 'default', role: 'mom' })
    expect(await (await parentPictureFor('DAD', 'child_a'))!.blob.text()).toBe('default:/cards/dad-card.webp?v=sq3')
    expect(await (await parentPictureFor('MOM', null))!.blob.text()).toBe('default:/cards/mom-card.webp?v=sq3')
  })

  it("student A sees their own Mom and Dad; student B sees the default cartoon or B's own photos", async () => {
    await saveParentPhoto('child_a', 'mom', pic('A-mom'))
    await saveParentPhoto('child_a', 'dad', pic('A-dad'))
    expect(await (await parentPictureFor('MOM', 'child_a'))!.blob.text()).toBe('A-mom')
    expect(await (await parentPictureFor('daddy', 'child_a'))!.blob.text()).toBe('A-dad')
    // Student B never gets A's parents.
    expect((await parentPictureFor('MOM', 'child_b'))!.source).toBe('default')
    expect((await parentPictureFor('DAD', 'child_b'))!.source).toBe('default')
    // No student picked: default cartoon, never a child's parents.
    expect((await parentPictureFor('MOM', null))!.source).toBe('default')

    await saveParentPhoto('child_b', 'mom', pic('B-mom'))
    expect(await (await parentPictureFor('mommy', 'child_b'))!.blob.text()).toBe('B-mom')
    expect((await parentPictureFor('DAD', 'child_b'))!.source).toBe('default')
    expect(await (await parentPictureFor('MOM', 'child_a'))!.blob.text()).toBe('A-mom')
  })

  it('resetting goes back to the default cartoon, only for that student', async () => {
    await saveParentPhoto('child_a', 'mom', pic('A-mom'))
    await saveParentPhoto('child_b', 'mom', pic('B-mom'))
    await resetParentPhoto('child_a', 'mom')
    expect((await parentPictureFor('MOM', 'child_a'))!.source).toBe('default')
    expect(await (await parentPictureFor('MOM', 'child_b'))!.blob.text()).toBe('B-mom')
    await removeParentPhotos('child_b')
    expect(await getParentPhoto('child_b', 'mom')).toBeUndefined()
  })

  it('saving needs a student, and parent photos sync privately within the family account (keyed per student)', async () => {
    await expect(saveParentPhoto('', 'mom', pic('x'))).rejects.toThrow()
    expect(scopeOf('parentphoto:child_a:mom')).toBe('family')
  })

  it('other words are not parent cards', async () => {
    expect(await parentPictureFor('DOG', 'child_a')).toBeNull()
  })
})
