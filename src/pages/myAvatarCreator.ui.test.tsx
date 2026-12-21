import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { MyAvatar } from './MyAvatar'
import { SessionContext } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import { effectiveAvatarId } from '../lib/sign/avatarChoice'
import { DEVICE_AVATAR_KEY } from '../lib/sign/avatarChoice'
import { playablePreviewClips } from '../components/CreatorAvatarPreview'

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => cleanup())

const child = (id: string, name: string): ChildProfile => ({ id, parentId: 'p', name, sex: 'boy', createdAt: 1 })
const session = (isAdmin: boolean) => ({ parent: null, setParent: () => {}, isAdmin, signOut: async () => {} })
const show = (isAdmin: boolean, kid: ChildProfile | null) => render(
  <MemoryRouter>
    <SessionContext.Provider value={session(isAdmin)}>
      <CurrentChildContext.Provider value={{ child: kid, setChild: () => {} }}><MyAvatar /></CurrentChildContext.Provider>
    </SessionContext.Provider>
  </MemoryRouter>,
)

describe('My signer: admin creator preview', () => {
  it('a non-admin with no kid selected can still pick a starter signer (saved on this device) and sees no creator preview', async () => {
    show(false, null)
    expect(screen.getByTestId('my-avatar-nobody')).toHaveTextContent("pick who's here")
    expect(await screen.findAllByTestId('avatar-option')).toHaveLength(4)
    expect(screen.queryByTestId('creator-preview')).toBeNull()
  })

  it('a non-admin with a kid selected sees only the kid picker', async () => {
    show(false, child('c1', 'Leo'))
    expect(await screen.findByTestId('avatar-picker')).toBeInTheDocument()
    expect(screen.queryByTestId('creator-preview')).toBeNull()
  })

  it('an admin with no kid selected sees the Creator preview right away, can pick an avatar and play its clips', async () => {
    show(true, null)
    expect(screen.queryByTestId('my-avatar-nobody')).toBeNull()
    expect(screen.getByTestId('creator-preview-badge')).toHaveTextContent('Creator preview')
    expect(screen.getByRole('link', { name: "Who's here?" })).toHaveAttribute('href', '/profiles')
    const avatars = screen.getAllByTestId('creator-avatar')
    expect(avatars.map((a) => a.getAttribute('data-avatar'))).toEqual(['bloom-girl-cartoon', 'bloom-boy-cartoon', 'bloom-girl-real', 'bloom-boy-real'])

    const boy = avatars.find((a) => a.getAttribute('data-avatar') === 'bloom-boy-cartoon')!
    const boyClips = playablePreviewClips('bloom-boy-cartoon')
    expect(boyClips.length).toBeGreaterThan(0)
    expect(boy).toHaveTextContent(`${boyClips.length} clips live`)
    fireEvent.click(boy)
    const buttons = within(screen.getByTestId('creator-clip-grid')).getAllByTestId('creator-clip')
    expect(buttons.map((b) => b.getAttribute('data-clip'))).toEqual(boyClips.map((c) => c.label))
    expect(screen.queryByTestId('creator-video')).toBeNull()

    const a = buttons.find((b) => b.getAttribute('data-clip') === 'A')!
    fireEvent.click(a)
    const video = screen.getByTestId('creator-video') as HTMLVideoElement
    expect(video.getAttribute('src')).toBe(boyClips.find((c) => c.label === 'A')!.videoUrl)
    expect(video.muted).toBe(true)
    expect(video).toHaveAttribute('playsinline')
    expect(video).toHaveAttribute('controls')
    expect(screen.getByTestId('creator-replay')).toBeInTheDocument()

    // With no kid picked, tapping an avatar in the preview makes it the signer for this device.
    const girl = avatars.find((a) => a.getAttribute('data-avatar') === 'bloom-girl-cartoon')!
    fireEvent.click(girl)
    expect(await effectiveAvatarId(null)).toBe('bloom-girl-cartoon')
    expect(girl).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByTestId('creator-video')).toBeNull()
    const girlClips = playablePreviewClips('bloom-girl-cartoon')
    if (girlClips.length === 0) expect(screen.getByTestId('creator-no-clips')).toHaveTextContent('No live clips')
    else expect(screen.getAllByTestId('creator-clip')).toHaveLength(girlClips.length)
  })

  it('an admin with a kid selected gets the normal picker plus the creator preview below it', async () => {
    show(true, child('c1', 'Leo'))
    const picker = await screen.findByTestId('avatar-picker')
    const preview = screen.getByTestId('creator-preview')
    expect(picker.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByTestId('my-avatar-nobody')).toBeNull()
  })
})

const STARTERS = ['bloom-girl-cartoon', 'bloom-boy-cartoon', 'bloom-girl-real', 'bloom-boy-real']
const tapPicker = async (id: string) => {
  const opts = await screen.findAllByTestId('avatar-option')
  fireEvent.click(opts.find((o) => o.getAttribute('data-avatar') === id)!)
  await screen.findByTestId('avatar-saved')
}
const checkedPicker = () => screen.getAllByTestId('avatar-option').filter((o) => o.getAttribute('aria-checked') === 'true').map((o) => o.getAttribute('data-avatar'))

describe('all four starter signers are selectable', () => {
  it('signed out with no kid picked: tapping each of the four selects it, shows the Selected badge, and it survives a reload', async () => {
    for (const id of STARTERS) {
      const { unmount } = show(false, null)
      await tapPicker(id)
      expect(checkedPicker()).toEqual([id])
      const chosen = screen.getAllByTestId('avatar-option').find((o) => o.getAttribute('data-avatar') === id)!
      expect(within(chosen).getByTestId('avatar-chosen-badge')).toHaveTextContent('Selected')
      expect(await effectiveAvatarId(null)).toBe(id)
      unmount()
      show(false, null) // reload
      await screen.findAllByTestId('avatar-option')
      await vi.waitFor(() => expect(checkedPicker()).toEqual([id]))
      cleanup()
    }
  })

  it('no starter signer is shown as "Coming soon" or locked in the picker, with or without a kid', async () => {
    show(false, null)
    for (const o of await screen.findAllByTestId('avatar-option')) {
      expect(o).not.toBeDisabled()
      expect(o).not.toHaveTextContent(/coming soon/i)
    }
    cleanup()
    show(false, child('c1', 'Leo'))
    for (const o of await screen.findAllByTestId('avatar-option')) expect(o).not.toHaveTextContent(/coming soon/i)
  })

  it('with a kid picked: tapping each of the four saves it for that kid and it survives a reload', async () => {
    for (const id of STARTERS) {
      const { unmount } = show(false, child('c1', 'Leo'))
      await tapPicker(id)
      expect(checkedPicker()).toEqual([id])
      expect(await effectiveAvatarId('c1')).toBe(id)
      unmount()
      show(false, child('c1', 'Leo'))
      await screen.findAllByTestId('avatar-option')
      await vi.waitFor(() => expect(checkedPicker()).toEqual([id]))
      cleanup()
    }
  })

  it('admin with no kid picked: tapping each of the four in the creator preview selects it as the signer', async () => {
    show(true, null)
    for (const id of STARTERS) {
      const cards = screen.getAllByTestId('creator-avatar')
      const card = cards.find((c) => c.getAttribute('data-avatar') === id)!
      expect(card).not.toHaveTextContent(/coming soon/i)
      fireEvent.click(card)
      await vi.waitFor(async () => expect(await effectiveAvatarId(null)).toBe(id))
      expect(card).toHaveAttribute('aria-checked', 'true')
      expect(within(card).getByTestId('creator-avatar-chosen')).toHaveTextContent('Selected')
    }
    expect(localStorage.getItem(DEVICE_AVATAR_KEY)).toContain('bloom-boy-real')
  })

  it('admin with a kid picked: tapping a creator preview avatar saves it for that kid', async () => {
    show(true, child('c1', 'Leo'))
    await screen.findByTestId('avatar-picker')
    const card = screen.getAllByTestId('creator-avatar').find((c) => c.getAttribute('data-avatar') === 'bloom-girl-real')!
    fireEvent.click(card)
    await vi.waitFor(async () => expect(await effectiveAvatarId('c1')).toBe('bloom-girl-real'))
    await vi.waitFor(() => expect(checkedPicker()).toEqual(['bloom-girl-real']))
  })
})
