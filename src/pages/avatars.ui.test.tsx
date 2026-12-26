import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Signers } from './Signers'
import { SignersAdmin } from './SignersAdmin'
import { AvatarSignChip, AvatarSoon, avatarClipForWord } from '../components/AvatarSoon'
import { BUILT_IN_AVATARS, avatarForWord } from '../lib/sign/avatars'
import { listPublicSigners, listSigners, newSigner, upsertSigner } from '../lib/signers/store'
import { MemoryStore, setStore } from '../lib/storage/store'
import { SessionContext } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'

beforeEach(() => { setStore(new MemoryStore()) })
afterEach(cleanup)

const session = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {} }
const mountSigners = () => render(
  <MemoryRouter>
    <SessionContext.Provider value={session}>
      <CurrentChildContext.Provider value={{ child: null, setChild: () => {} }}>
        <Signers />
      </CurrentChildContext.Provider>
    </SessionContext.Provider>
  </MemoryRouter>,
)

describe('unified Signers hub', () => {
  it('lets the child pick among the four signers and does not show locked duplicate Meet cards', async () => {
    mountSigners()
    expect(await screen.findByTestId('signers-hub')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Meet our signers' })).toBeNull()
    expect(screen.queryByTestId('avatar-signer')).toBeNull()
    const opts = await screen.findAllByTestId('avatar-option')
    expect(opts).toHaveLength(4)
    expect(opts.map((o) => o.getAttribute('data-avatar'))).toEqual(['bloom-girl-cartoon', 'bloom-boy-cartoon', 'bloom-girl-real', 'bloom-boy-real'])
    expect(screen.getByTestId('volunteer-signers')).toHaveTextContent(/volunteers who donate their time/)
    expect(screen.getByText(/first featured volunteer signers are coming soon/i)).toBeInTheDocument()
  })
  it('a signer profile that uses an avatar shows that picture', async () => {
    await upsertSigner({ ...newSigner('Maria'), published: true, release: { status: 'signed', version: 'v1' }, avatarId: 'bloom-boy-real' })
    expect((await listPublicSigners())[0].avatarId).toBe('bloom-boy-real')
    mountSigners()
    expect(await screen.findByText('Avatar picture')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Maria' })).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: BUILT_IN_AVATARS[3].alt }).length).toBeGreaterThan(0)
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
