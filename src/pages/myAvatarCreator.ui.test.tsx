import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { MyAvatar } from './MyAvatar'
import { SessionContext } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import { effectiveAvatarId } from '../lib/sign/avatarChoice'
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
  it('a non-admin with no kid selected still sees the "Pick who\'s here first" prompt and no creator preview', () => {
    show(false, null)
    expect(screen.getByTestId('my-avatar-nobody')).toHaveTextContent("Pick who's here first")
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

    // Previewing never changes a child's saved signer.
    const before = await effectiveAvatarId('c1')
    const girl = avatars.find((a) => a.getAttribute('data-avatar') === 'bloom-girl-cartoon')!
    fireEvent.click(girl)
    expect(await effectiveAvatarId('c1')).toBe(before)
    expect(screen.queryByTestId('creator-video')).toBeNull()
    const girlClips = playablePreviewClips('bloom-girl-cartoon')
    if (girlClips.length === 0) expect(screen.getByTestId('creator-no-clips')).toHaveTextContent('Coming soon')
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
