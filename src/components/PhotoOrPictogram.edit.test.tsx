import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PhotoOrPictogram } from './PhotoOrPictogram'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { setGrownUpMode } from '../lib/board/boardAccess'
import { getPhoto } from '../lib/board/photos'
import { MemoryStore, setStore } from '../lib/storage/store'
import { MAX_BYTES } from '../lib/board/compressImage'
import { planOutput } from '../lib/board/plan'

const phrase = "Do you want to go to McDonald's?"
const card = { label: phrase, pictogram: 'restaurant' as const, photoKey: 'phrase-test' }
const adult = { id: 'p1', email: 'a@b.c', createdAt: 1 } as SessionValue['parent']
function mount(session: Partial<SessionValue>, unlocked: boolean) {
  setGrownUpMode(unlocked)
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(<SessionContext.Provider value={value}><PhotoOrPictogram card={card} editable /></SessionContext.Provider>)
}
const file = (n: number, type = 'image/jpeg') => new File([new Uint8Array(n)], 'p.jpg', { type })
const hasControls = () => screen.queryAllByRole('button', { name: /take a photo|choose a picture|choose a different/i }).length > 0

beforeEach(() => { setStore(new MemoryStore()); URL.createObjectURL = vi.fn(() => 'blob:pic'); URL.revokeObjectURL = vi.fn() })
afterEach(() => { cleanup(); setGrownUpMode(false) })

describe('phrase picture upload', () => {
  it.each([
    ['signed-out visitor / kid', {}, true],
    ['signer-only account', { parent: adult, isSigner: true }, true],
    ['parent who has not passed the grown-up gate', { parent: adult }, false],
  ])('%s gets no upload, change or remove controls', (_n, session, unlocked) => {
    mount(session as Partial<SessionValue>, unlocked)
    expect(hasControls()).toBe(false)
    expect(document.querySelector('input[type=file]')).toBeNull()
  })

  it.each([['parent', {}], ['teacher', { isTeacher: true }], ['staff', { isStaff: true }], ['admin', { isAdmin: true }]])('%s in grown-up mode can take or choose a picture, and replace or remove it', async (_n, extra) => {
    mount({ parent: adult, ...extra }, true)
    const cam = screen.getByLabelText(`Camera for ${phrase}`) as HTMLInputElement
    expect(cam.accept).toBe('image/*'); expect(cam.getAttribute('capture')).toBe('environment')
    const pick = screen.getByLabelText(`Picture file for ${phrase}`) as HTMLInputElement
    expect(pick.accept).toBe('image/*'); expect(pick.hasAttribute('capture')).toBe(false)
    fireEvent.change(cam, { target: { files: [file(50_000)] } })
    await waitFor(async () => expect(await getPhoto('phrase-test')).toBeDefined())
    await waitFor(() => expect(screen.getByRole('img', { name: phrase })).toHaveAttribute('src', 'blob:pic')) // alt text is the phrase
    fireEvent.change(pick, { target: { files: [file(60_000)] } }) // replace
    await waitFor(async () => expect((await getPhoto('phrase-test'))?.size).toBe(60_000))
    fireEvent.click(screen.getByRole('button', { name: /remove picture/i }), { detail: 0 })
    await waitFor(async () => expect(await getPhoto('phrase-test')).toBeUndefined())
    // back to the default pictogram (an svg with the phrase as its name)
    await waitFor(() => expect(screen.getByRole('img', { name: phrase }).tagName.toLowerCase()).toBe('svg'))
  })

  it('a non-picture or an oversized picture is refused with a message and nothing is saved', async () => {
    mount({ parent: adult }, true)
    const pick = screen.getByLabelText(`Picture file for ${phrase}`)
    fireEvent.change(pick, { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/picture/i)
    fireEvent.change(pick, { target: { files: [file(MAX_BYTES + 10)] } })
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/too big/i))
    expect(await getPhoto('phrase-test')).toBeUndefined()
  })

  it('locking grown-up mode again removes the controls', () => {
    mount({ parent: adult }, true)
    expect(hasControls()).toBe(true)
    setGrownUpMode(false)
    return waitFor(() => expect(hasControls()).toBe(false))
  })
})

describe('what gets the picture', () => {
  it('a place phrase shares one picture per place; other phrases get their own per-phrase key (old per-concept photo still works as a fallback)', () => {
    const mc = planOutput(phrase); const water = planOutput('Do you want water?')
    if (mc.picture.kind !== 'single' || water.picture.kind !== 'single') throw new Error('expected single cards')
    expect(mc.picture.card.photoKey).toBe('mcdonald-s')
    expect(water.picture.card.photoKey).toBe('phrase-do-you-want-water')
    expect(water.picture.card.legacyPhotoKey).toBe('drink')
  })
})
