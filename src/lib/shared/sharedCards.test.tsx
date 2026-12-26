import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LocalSharedCards, refreshSharedCards, setSharedCardsBackend, clearSharedCards, sharedSignSource, sharedCardFor } from './sharedCards'
import { SupabaseSharedCards, SHARED_BUCKET, type SharedClient } from './supabaseSharedCards'
import { MemoryStore, setStore, getStore } from '../storage/store'
import { loadPool } from '../lessons/daily'
import { translate } from '../i18n/translations'
import { setCustomDefinition } from '../cards/definitions'
import { FlipCard } from '../../components/FlipCard'
import { PublishToSharedButton, SharedLibraryPage } from '../../components/SharedCards'
import { SessionContext, type SessionValue } from '../auth/Session'
import { Board } from '../../pages/Board'
import { readFileSync } from 'node:fs'

vi.mock('../i18n/say', () => ({ sayPhrase: vi.fn(), sayLine: () => {} }))
vi.mock('../../components/SignPanel', () => ({ SignPanel: ({ text }: { text: string }) => <div data-testid="sign-slot">{text}</div> }))

const ricardo = { id: 'r1', email: 'SR.Rich52@gmail.com', createdAt: 1 } as SessionValue['parent']
const otherParent = { id: 'p2', email: 'mom@example.com', createdAt: 1 } as SessionValue['parent']
const session = (parent: SessionValue['parent']): SessionValue => ({ parent, setParent: () => {}, isAdmin: false, signOut: async () => {} } as SessionValue)
let creatorNow = true
let lib: LocalSharedCards
const peaDef = 'Peas are tiny, round, green vegetables that grow in a pod.'
beforeEach(() => {
  localStorage.clear(); setStore(new MemoryStore()); creatorNow = true
  lib = new LocalSharedCards(() => creatorNow); setSharedCardsBackend(lib)
})
afterEach(() => { cleanup(); clearSharedCards(); setSharedCardsBackend(null) })

describe('shared cards: only the creator writes', () => {
  it('a non-creator cannot create, edit, publish or delete; the creator can', async () => {
    creatorNow = false
    await expect(lib.save({ word: 'kale', definition: 'A leafy green.', category: 'vegetables', published: true })).rejects.toThrow(/Only the Bloom creator/)
    creatorNow = true
    const c = await lib.save({ word: 'kale', es: 'col rizada', definition: 'Kale is a dark, leafy green vegetable.', category: 'vegetables', published: true })
    creatorNow = false
    await expect(lib.setPublished(c.id, false)).rejects.toThrow()
    await expect(lib.remove(c.id)).rejects.toThrow()
    await expect(lib.save({ id: c.id, word: 'kale', definition: 'hacked', category: 'vegetables', published: true })).rejects.toThrow()
    expect((await lib.list())[0].definition).toBe('Kale is a dark, leafy green vegetable.')
  })
  it('a definition is required to publish (a draft may wait for one); a sign clip needs the signer and a release', async () => {
    await expect(lib.save({ word: 'kale', definition: ' ', category: 'vegetables', published: true })).rejects.toThrow(/definition before publishing/)
    const draft = await lib.save({ word: 'kale', definition: '', category: 'vegetables', published: false })
    await expect(lib.setPublished(draft.id, true)).rejects.toThrow(/definition/)
    await expect(lib.save({ word: 'kale', definition: 'Kale is green.', category: 'vegetables', published: true }, { signClip: new Blob(['v'], { type: 'video/mp4' }) })).rejects.toThrow(/real signer/)
  })
  it('families see published cards only; drafts stay with the creator', async () => {
    await lib.save({ word: 'kale', definition: 'Kale is green.', category: 'vegetables', published: false })
    await lib.save({ word: 'peas', definition: peaDef, category: 'vegetables', published: true })
    expect((await lib.list()).map((c) => c.word).sort()).toEqual(['KALE', 'PEAS'])
    creatorNow = false
    expect((await lib.list()).map((c) => c.word)).toEqual(['PEAS'])
  })
})

describe('published cards merge with the built-ins for every family', () => {
  beforeEach(async () => {
    await lib.save({ word: 'kale', es: 'col rizada', definition: 'Kale is a dark, leafy green vegetable we eat in salads.', category: 'vegetables', published: true }, { photo: new Blob(['jpg'], { type: 'image/jpeg' }), animation: new Blob(['mp4'], { type: 'video/mp4' }) })
    await lib.save({ word: 'banana', es: 'plátano', definition: 'A banana is a yellow fruit we peel and eat as a sweet snack.', category: 'fruits', published: true })
    await lib.save({ word: 'secret', definition: 'Not yet.', category: 'other', published: false })
    creatorNow = false
    await refreshSharedCards()
  })
  it('daily words pool, Spanish name and definition (shared beats built-in; a family’s own definition beats shared)', async () => {
    const pool = await loadPool()
    expect(pool).toContain('KALE')
    expect(pool).not.toContain('SECRET')
    expect(translate('kale', 'es')).toBe('col rizada')
    expect(translate('banana', 'es')).toBe('plátano')
    render(<FlipCard text="Banana"><p>front</p></FlipCard>)
    expect(screen.getByTestId('flip-back')).toHaveTextContent('sweet snack')
    cleanup()
    await setCustomDefinition('Banana', 'Our family calls it a nana.')
    render(<FlipCard text="Banana"><p>front</p></FlipCard>)
    await waitFor(() => expect(screen.getByTestId('flip-back')).toHaveTextContent('nana'))
  })
  it('Talk board: a shared card sits in its Food subgroup (Vegetables), once, with no edit controls for other families', async () => {
    await getStore().set('phrases', [{ id: 'a', text: 'Do you want to play?', uses: 0, lastUsed: null, createdAt: 1 }])
    render(<MemoryRouter><SessionContext.Provider value={session(otherParent)}><Board /></SessionContext.Provider></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('i-want-eat')); const veg = await screen.findByTestId('food-group-vegetables')
    await waitFor(() => expect(within(veg).getByRole('button', { name: /^kale/i })).toBeInTheDocument())
    expect(within(veg).queryByRole('button', { name: /edit kale/i })).toBeNull()
    const fruits = screen.getByTestId('food-group-fruits')
    expect(within(fruits).getAllByRole('button', { name: /^banana/i })).toHaveLength(1) // the shared card replaces the starter one
    expect(screen.queryByText(/publish to shared library/i)).toBeNull()
  })
  it('only real, verified sign clips play from the library', async () => {
    creatorNow = true
    await lib.save({ word: 'kale', definition: 'Kale is green.', category: 'vegetables', published: true, signSigner: 'Ana', signLicense: 'Bloom talent release v1', signVerified: true }, { signClip: new Blob(['v'], { type: 'video/mp4' }) })
    await refreshSharedCards()
    const clip = await sharedSignSource.resolve('KALE', 'ASL')
    expect(clip).toMatchObject({ signer: 'Ana', license: 'Bloom talent release v1', verified: true })
    expect(clip?.synthetic).toBeFalsy()
    expect(await sharedSignSource.resolve('KALE', 'LSM')).toBeNull()
    expect(await sharedSignSource.resolve('BANANA', 'ASL')).toBeNull()
  })
})

describe('creator-only UI', () => {
  it('"Publish to shared library" shows for Ricardo only (email matched case-insensitively)', () => {
    render(<SessionContext.Provider value={session(otherParent)}><PublishToSharedButton word="KALE" /></SessionContext.Provider>)
    expect(screen.queryByTestId('publish-shared')).toBeNull()
    cleanup()
    render(<SessionContext.Provider value={session(ricardo)}><PublishToSharedButton word="KALE" /></SessionContext.Provider>)
    expect(screen.getByTestId('publish-shared')).toHaveTextContent('Publish to shared library')
  })
  it('the library page lists drafts with Edit/Unpublish/Delete for the creator, and nothing for anyone else', async () => {
    await lib.save({ word: 'kale', definition: 'Kale is green.', category: 'vegetables', published: false })
    render(<MemoryRouter><SessionContext.Provider value={session(ricardo)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    const row = await screen.findByTestId('shared-row')
    expect(row).toHaveTextContent('Draft')
    expect(within(row).getByRole('button', { name: /^Publish/ })).toBeInTheDocument()
    cleanup()
    render(<MemoryRouter><SessionContext.Provider value={session(otherParent)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    // Anyone else can browse the read-only Flashcard Library, but sees no drafts and no manage controls.
    await screen.findByTestId('flashcard-library-browse')
    expect(screen.queryByTestId('shared-row')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open the kale card' })).toBeNull()
    for (const n of [/^Edit/, /^Delete/, /^Publish/, /^Unpublish/, /New shared card/]) expect(screen.queryByRole('button', { name: n })).toBeNull()
  })
})

describe('Edit dialog on the library page', () => {
  it('opens as a fixed overlay (classes the stylesheet defines) and lets the creator attach a clip to any card', async () => {
    for (const w of ['apple', 'banana', 'kale']) await lib.save({ word: w, definition: w + ' is food.', category: 'fruits', published: true })
    render(<MemoryRouter><SessionContext.Provider value={session(ricardo)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    const rows = await screen.findAllByTestId('shared-row')
    expect(rows).toHaveLength(3)
    fireEvent.click(within(rows[2]).getByRole('button', { name: /^Edit/ }))
    const dlg = await screen.findByTestId('shared-card-dialog')
    // The dialog must sit in a styled fixed overlay; unstyled classes put it below the list, out of sight (the live bug).
    const css = readFileSync('src/index.css', 'utf8')
    const classes = [...dlg.parentElement!.classList, ...dlg.classList].filter((c) => /backdrop|dialog|modal/.test(c))
    expect(classes.length).toBeGreaterThan(0)
    for (const cls of classes) expect(css, 'class .' + cls + ' needs CSS').toMatch(new RegExp('\\.' + cls + '\\s*\\{'))
    expect(css).toMatch(/\.clip-dialog-backdrop\s*\{[^}]*position:\s*fixed/)
    expect(css).toMatch(/\.clip-dialog\s*\{[^}]*overflow-y:\s*auto/)
    const clip = new File(['x'], 'kale-stage-word.mp4', { type: 'video/mp4' })
    fireEvent.change(within(dlg).getByLabelText('Shared animation'), { target: { files: [clip] } })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(screen.queryByTestId('shared-card-dialog')).toBeNull())
    expect(lib.rows.find((r) => r.word === 'KALE')!.animationPath).toBeTruthy()
    expect(lib.rows.find((r) => r.word === 'APPLE')!.animationPath).toBeUndefined()
  })
})

describe('Supabase backend', () => {
  it('uploads media to the bloom-shared bucket and upserts by word', async () => {
    const uploads: string[] = []
    let upserted: Record<string, unknown> = {}
    const row = { id: 'x', word: 'KALE', es: null, definition: 'Kale is green.', category: 'vegetables', photo_path: 'cards/kale/photo.jpg', animation_path: null, animation_type: null, sign_clip_path: null, sign_signer: null, sign_license: null, sign_verified: false, published: true, updated_at: 'now' }
    const client = {
      from: () => ({
        select: () => ({ order: async () => ({ data: [row], error: null }) }),
        upsert: (r: Record<string, unknown>) => { upserted = r; return { select: () => ({ single: async () => ({ data: row, error: null }) }) } },
        update: () => ({ eq: async () => ({ data: null, error: null }) }),
        delete: () => ({ eq: async () => ({ data: null, error: null }) }),
      }),
      storage: { from: (b: string) => ({ upload: async (p: string) => { uploads.push(`${b}/${p}`); return { data: {}, error: null } }, download: async () => ({ data: new Blob(['x']), error: null }) }) },
    } as unknown as SharedClient
    const be = new SupabaseSharedCards(client)
    await be.save({ word: 'kale', definition: 'Kale is green.', category: 'vegetables', published: true }, { photo: new Blob(['j'], { type: 'image/jpeg' }) })
    expect(uploads[0]).toMatch(new RegExp(`^${SHARED_BUCKET}/cards/kale/photo-\\d+\\.jpg$`))
    expect(upserted).toMatchObject({ word: 'KALE', published: true, definition: 'Kale is green.' })
    expect((await be.list())[0]).toMatchObject({ word: 'KALE', photoPath: 'cards/kale/photo.jpg' })
    expect(sharedCardFor('kale')).toBeUndefined() // registry only fills on refresh
  })
})

describe('Edit dialog shows which file is picked or saved', () => {
  it('shows the selected filename after choosing a clip, and "Clip saved" for a card that already has an animation', async () => {
    await lib.save({ word: 'tomatillo', definition: 'A small green fruit in a husk.', category: 'vegetables', published: true }, { animation: new Blob(['a'], { type: 'video/mp4' }) })
    await lib.save({ word: 'turnipgreens', definition: 'Leafy greens.', category: 'vegetables', published: true })
    render(<MemoryRouter><SessionContext.Provider value={session(ricardo)}><SharedLibraryPage /></SessionContext.Provider></MemoryRouter>)
    const rowFor = async (w: string) => (await screen.findAllByTestId('shared-row')).find((r) => r.textContent!.includes(w))!
    fireEvent.click(within(await rowFor('tomatillo')).getByRole('button', { name: /^Edit/ }))
    let dlg = await screen.findByTestId('shared-card-dialog')
    expect(within(dlg).getByTestId('file-status-clip').textContent).toBe('✓ Clip saved')
    expect(within(dlg).queryByTestId('file-status-photo')).toBeNull()
    fireEvent.change(within(dlg).getByLabelText('Shared animation'), { target: { files: [new File(['x'], 'tomatillo-stage-word.mp4', { type: 'video/mp4' })] } })
    expect(within(dlg).getByTestId('file-status-clip').textContent).toBe('✓ Selected: tomatillo-stage-word.mp4')
    fireEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(await rowFor('turnipgreens')).getByRole('button', { name: /^Edit/ }))
    dlg = await screen.findByTestId('shared-card-dialog')
    expect(within(dlg).queryByTestId('file-status-clip')).toBeNull()
    fireEvent.change(within(dlg).getByLabelText('Shared animation'), { target: { files: [new File(['x'], 'turnipgreens-stage-word.mp4', { type: 'video/mp4' })] } })
    expect(within(dlg).getByTestId('file-status-clip').textContent).toBe('✓ Selected: turnipgreens-stage-word.mp4')
  })
})
