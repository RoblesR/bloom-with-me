import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MeetSigners } from './MeetSigners'
import { SignersAdmin } from './SignersAdmin'
import { AvatarSignChip, AvatarSoon, avatarClipForWord } from '../components/AvatarSoon'
import { BUILT_IN_AVATARS, avatarClipsFor, avatarForWord } from '../lib/sign/avatars'
import { isPlayable } from '../lib/sign/signSource'
import { listPublicSigners, listSigners, newSigner, upsertSigner } from '../lib/signers/store'
import { MemoryStore, setStore } from '../lib/storage/store'

beforeEach(() => { setStore(new MemoryStore()) })
afterEach(cleanup)

describe('Meet our signers shows the four avatars', () => {
  it('lists all four with their picture, and "Sign coming soon" only for avatars with no clips yet', async () => {
    render(<MemoryRouter><MeetSigners /></MemoryRouter>)
    const cards = await screen.findAllByTestId('avatar-signer')
    expect(cards).toHaveLength(4)
    for (const [i, a] of BUILT_IN_AVATARS.entries()) {
      expect(within(cards[i]).getByRole('heading', { name: a.name })).toBeInTheDocument()
      expect(within(cards[i]).getByRole('img', { name: a.alt })).toHaveAttribute('src', a.image)
      const n = avatarClipsFor(a.id).filter(isPlayable).length
      if (n === 0) {
        expect(within(cards[i]).getByTestId('avatar-sign-soon')).toHaveTextContent('Sign coming soon')
        expect(within(cards[i]).queryByTestId('avatar-sign-count')).toBeNull()
      } else {
        expect(within(cards[i]).getByTestId('avatar-sign-count')).toHaveTextContent(n + ' sign')
      }
    }
    expect(screen.getByText(/first featured signers are coming soon/i)).toBeInTheDocument()
  })
  it('a signer profile that uses an avatar shows that picture', async () => {
    await upsertSigner({ ...newSigner('Maria'), published: true, release: { status: 'signed', version: 'v1' }, avatarId: 'bloom-boy-real' })
    expect((await listPublicSigners())[0].avatarId).toBe('bloom-boy-real')
    render(<MemoryRouter><MeetSigners /></MemoryRouter>)
    expect(await screen.findByText('Avatar picture')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: BUILT_IN_AVATARS[3].alt })).toHaveLength(2) // the avatar card + Maria's profile
  })
})

describe('avatar stand-in on cards', () => {
  it('shows a still picture and "Sign coming soon", never a video', () => {
    const { container } = render(<AvatarSoon word="apple" />)
    expect(screen.getByTestId('avatar-soon-label')).toHaveTextContent('Sign coming soon')
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getByTestId('avatar-soon').getAttribute('data-avatar')).toBe(avatarForWord('apple').id)
  })
  it('the same word always gets the same avatar, and more than one avatar is used across words', () => {
    expect(avatarForWord('pear').id).toBe(avatarForWord('PEAR').id)
    const used = new Set(['apple', 'pear', 'mango', 'kiwi', 'plum', 'lime', 'fig', 'grape', 'melon', 'peach', 'lemon', 'banana'].map((w) => avatarForWord(w).id))
    expect(used.size).toBeGreaterThan(1)
  })
  it('library chip says "Sign coming soon" while there is no avatar clip', () => {
    expect(avatarClipForWord('apple')).toBeNull()
    render(<AvatarSignChip word="apple" />)
    expect(screen.getByTestId('avatar-chip')).toHaveTextContent('Sign coming soon')
  })
})

describe('admin can use an avatar on a signer profile', () => {
  it('offers the four built-in avatars, and saving keeps the choice', async () => {
    await upsertSigner(newSigner('Maria'))
    render(<MemoryRouter><SignersAdmin /></MemoryRouter>)
    expect(await screen.findAllByTestId('builtin-avatar')).toHaveLength(4)
    fireEvent.click(await screen.findByRole('button', { name: /^Edit\s*Maria/ }))
    const sel = await screen.findByTestId('avatar-select')
    expect(within(sel).getAllByRole('option')).toHaveLength(5)
    fireEvent.change(sel, { target: { value: 'bloom-girl-cartoon' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save signer' }))
    await waitFor(async () => expect((await listSigners())[0].avatarId).toBe('bloom-girl-cartoon'))
  })
  it('"Add a profile" for a built-in avatar creates a profile that uses it', async () => {
    render(<MemoryRouter><SignersAdmin /></MemoryRouter>)
    fireEvent.click((await screen.findAllByRole('button', { name: /Add a profile/ }))[1])
    await screen.findByTestId('avatar-select')
    const list = await listSigners()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Bloom Boy', avatarId: 'bloom-boy-cartoon' })
  })
})
