import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Board } from './Board'
import { TopBarSlot } from '../components/TopBar'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { canManageBoard } from '../lib/board/boardAccess'
import { MemoryStore, setStore, getStore } from '../lib/storage/store'
import { listPhrases } from '../lib/phrases/phrases'
import type { ChildProfile } from '../lib/profile/types'
import fs from 'node:fs'
import { TripleOutput } from '../components/TripleOutput'
import { Pictogram } from '../components/Pictogram'
import { builtInDefinition } from '../lib/cards/definitions'
import { setGrownUpMode } from '../lib/board/boardAccess'

const restroomBlobs = new Map<string, Blob>()
let restroomBlobCount = 0

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))
vi.mock('../lib/shared/cardPhoto', () => ({ frontPhotoInfo: async (blob: Blob) => ({ blob, printed: true }) }))

const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 0 })
const account = { id: 'u1', email: 'a@b.c' } as SessionValue['parent']
const kid = { id: 'k1', name: 'Lia', sex: 'girl' } as unknown as ChildProfile

function mount(session: Partial<SessionValue>, child: ChildProfile | null = null) {
  const slot = document.createElement('div'); document.body.appendChild(slot)
  const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
  render(
    <MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child, setChild: () => {} }}>
      <TopBarSlot.Provider value={slot}><Board /></TopBarSlot.Provider>
    </CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
  return slot
}
const toggle = () => screen.queryByRole('button', { name: /edit cards, pictures and signs/i })
const doneEditing = () => screen.getByRole('button', { name: /done editing/i })
const editOn = () => screen.queryByText(/edit mode is on/i)
const editBtns = () => screen.queryAllByRole('button', { name: /^edit /i })
const removeBtns = () => screen.queryAllByRole('button', { name: /^remove/i })
async function unlock() {
  tap(toggle()!)
  const dlg = screen.getByRole('dialog')
  const m = /what is (\d+) × (\d+)/.exec(dlg.textContent ?? '')!
  fireEvent.change(within(dlg).getByLabelText('Answer'), { target: { value: String(Number(m[1]) * Number(m[2])) } })
  fireEvent.submit(dlg)
  await waitFor(() => expect(editOn()).toBeTruthy())
}

// A new board has no saved starter sentences any more; grown-up custom phrases live in 'More cards'.
beforeEach(async () => { localStorage.clear(); (await import('../lib/i18n/langPrefs')).resetLanguageStore(); setStore(new MemoryStore()); await getStore().set('phrases', [{ id: 'x1', text: 'Hello there friend', uses: 0, lastUsed: null, createdAt: 1 }, { id: 'x2', text: 'Good morning sunshine', uses: 0, lastUsed: null, createdAt: 2 }]) })
afterEach(() => { cleanup(); document.body.innerHTML = '' })

describe('canManageBoard', () => {
  it('allows parents, teachers, staff and admins; not signed-out visitors or signer-only accounts', () => {
    expect(canManageBoard({ signedIn: true })).toBe(true)
    expect(canManageBoard({ signedIn: true, isTeacher: true })).toBe(true)
    expect(canManageBoard({ signedIn: true, isStaff: true })).toBe(true)
    expect(canManageBoard({ signedIn: true, isAdmin: true, isSigner: true })).toBe(true)
    expect(canManageBoard({ signedIn: true, isSigner: true })).toBe(false)
    expect(canManageBoard({ signedIn: false, isAdmin: true })).toBe(false)
  })
})

describe('talk board edit and remove', () => {
  it('a signed-out visitor / kid can tap phrases but sees no Grown-up mode, Edit, Remove or Reset', async () => {
    mount({})
    await screen.findAllByRole('listitem')
    expect(toggle()).toBeNull()
    expect(editBtns()).toHaveLength(0)
    expect(removeBtns()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /reset starter/i })).toBeNull()
    // phrase buttons are still there to tap and speak
    expect(screen.getAllByRole('button', { name: /hello there friend/i }).length).toBeGreaterThan(0)
    tap(screen.getAllByRole('button', { name: /hello there friend/i })[0])
    expect(removeBtns()).toHaveLength(0)
  })

  it('a signer-only account gets no edit rights on the board', async () => {
    mount({ parent: account, isSigner: true })
    await screen.findAllByRole('listitem')
    expect(toggle()).toBeNull(); expect(removeBtns()).toHaveLength(0)
  })

  it('a parent sees Edit/Remove, but they only open the grown-up question until it is passed; a wrong answer changes nothing', async () => {
    mount({ parent: account }, kid) // kid mode on a parent's device
    await screen.findAllByRole('listitem')
    expect(editBtns().length).toBeGreaterThan(0) // visible, so a parent finds them in one step
    const before = (await listPhrases()).length
    tap(editBtns()[0])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    tap(screen.getByRole('button', { name: 'Cancel' }))
    expect((await listPhrases()).length).toBe(before)
    expect(screen.queryByTestId('card-edit-controls')).toBeNull()
    tap(toggle()!)
    const dlg = screen.getByRole('dialog')
    fireEvent.change(within(dlg).getByLabelText('Answer'), { target: { value: '1' } })
    fireEvent.submit(dlg)
    expect(screen.getByRole('alert')).toHaveTextContent(/not quite/i)
    expect(editOn()).toBeNull()
  })

  it('after the gate, a parent can edit and remove; Done editing locks it again', async () => {
    mount({ parent: account }, kid)
    await screen.findAllByRole('listitem')
    await unlock()
    const before = (await listPhrases()).length
    expect(editBtns().length).toBeGreaterThan(0)
    tap(editBtns()[0])
    tap(within(screen.getByTestId('card-edit-controls')).getByRole('button', { name: /^remove/i }))
    await waitFor(async () => expect((await listPhrases()).length).toBe(before - 1))
    tap(editBtns()[0])
    fireEvent.change(screen.getByLabelText('Edited phrase'), { target: { value: 'Hello there' } })
    fireEvent.submit(screen.getByLabelText('Edited phrase').closest('form')!)
    await waitFor(async () => expect((await listPhrases()).some((p) => p.text === 'Hello there')).toBe(true))
    tap(doneEditing())
    const count = (await listPhrases()).length
    tap(editBtns()[0])
    expect(screen.getByRole('dialog')).toBeInTheDocument() // asks again
    tap(screen.getByRole('button', { name: 'Cancel' }))
    expect((await listPhrases()).length).toBe(count)
  })

  it.each([['teacher', { isTeacher: true }], ['staff', { isStaff: true }], ['admin', { isAdmin: true }]])('%s accounts can unlock editing', async (_n, extra) => {
    mount({ parent: account, ...extra })
    await screen.findAllByRole('listitem')
    await unlock()
    expect(editBtns().length).toBeGreaterThan(0)
  })

  it('switching the child locks editing again', async () => {
    const slot = document.createElement('div'); document.body.appendChild(slot)
    const value: SessionValue = { parent: account, setParent: () => {}, isAdmin: false, signOut: async () => {} }
    const tree = (c: ChildProfile | null) => (
      <MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: c, setChild: () => {} }}>
        <TopBarSlot.Provider value={slot}><Board /></TopBarSlot.Provider>
      </CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
    const { rerender } = render(tree(null))
    await screen.findAllByRole('listitem')
    await unlock()
    expect(editBtns().length).toBeGreaterThan(0)
    rerender(tree(kid))
    await waitFor(() => expect(editOn()).toBeNull())
    const count = (await listPhrases()).length
    tap(editBtns()[0])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    tap(screen.getByRole('button', { name: 'Cancel' }))
    expect((await listPhrases()).length).toBe(count)
  })
})

describe('restroom sign depends on who is viewing', () => {
  const boy = { id: 'k2', name: 'Sam', sex: 'boy' } as unknown as ChildProfile
  const unset = { id: 'k3', name: 'Pat', sex: 'unspecified' } as unknown as ChildProfile
  const restroomBlobsOriginal = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }
  beforeEach(() => {
    setGrownUpMode(false)
    restroomBlobs.clear()
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      const key = `blob:restroom-${++restroomBlobCount}`
      restroomBlobs.set(key, blob as Blob)
      return key
    })
    URL.revokeObjectURL = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input).split('?')[0]
      if (url.startsWith('/cards/')) {
        return { ok: true, blob: async () => new Blob([fs.readFileSync('public' + url)], { type: 'image/webp' }) }
      }
      return { ok: false }
    }))
  })
  afterEach(() => {
    cleanup()
    setGrownUpMode(false)
    vi.unstubAllGlobals()
    URL.createObjectURL = restroomBlobsOriginal.create
    URL.revokeObjectURL = restroomBlobsOriginal.revoke
  })

  const sign = async () => {
    tap(await screen.findByTestId('i-want-go'))
    const btn = (await screen.findAllByRole('button', { name: /restroom/i })).find((b) => b.classList.contains('phrase-btn'))!
    let img: Element | null = null
    await waitFor(() => {
      img = btn.querySelector('img.card-photo-fg')
      expect(img).not.toBeNull()
    })
    const el = img! as unknown as Element
    const art = el.getAttribute('data-card-art')!
    // The displayed blob must be the actual card file named by the attribute.
    const blob = restroomBlobs.get(el.getAttribute('src')!)!
    expect(blob).toBeDefined()
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.onerror = () => reject(reader.error)
      reader.readAsArrayBuffer(blob)
    })
    expect(Buffer.from(bytes).equals(fs.readFileSync('public' + art))).toBe(true)
    return [el.getAttribute('data-pictogram'), art]
  }
  const id = async () => (await sign())[0]

  it('viewerSex: kids get their own sign, grown-ups and unset kids get the combined one', async () => {
    const { viewerSex } = await import('../lib/board/boardAccess')
    expect(viewerSex(boy, false)).toBe('boy')
    expect(viewerSex(kid, false)).toBe('girl')
    expect(viewerSex(unset, false)).toBeNull()
    expect(viewerSex(null, false)).toBeNull()
    expect(viewerSex(boy, true)).toBeNull()
  })
  it('boy profile in kid mode → boys sign; girl → girls sign; unset → both', async () => {
    mount({}, boy); expect(await id()).toBe('restroom-boy'); cleanup()
    mount({}, kid); expect(await id()).toBe('restroom-girl'); cleanup()
    mount({}, unset); expect(await id()).toBe('restroom-any')
  })
  it('a parent on the kid\'s profile sees the kid sign until grown-up mode is unlocked, then the combined sign', async () => {
    mount({ parent: account }, boy)
    expect(await id()).toBe('restroom-boy')
    await unlock()
    await waitFor(async () => expect(await id()).toBe('restroom-any'))
    tap(doneEditing())
    await waitFor(async () => expect(await id()).toBe('restroom-boy'))
  })
  it.each([['teacher', { isTeacher: true }], ['staff', { isStaff: true }], ['admin', { isAdmin: true }]])('%s sees the combined sign even with a boy profile selected', async (_n, extra) => {
    mount({ parent: account, ...extra }, boy)
    expect(await id()).toBe('restroom-any')
  })
  it.each([
    ['boy', {}, 'boy', 'boy'],
    ['girl', {}, 'girl', 'girl'],
    ['unset child', {}, 'unspecified', 'any'],
    ['no profile', {}, null, 'any'],
    ['teacher', { parent: account, isTeacher: true }, 'boy', 'any'],
    ['staff', { parent: account, isStaff: true }, 'girl', 'any'],
    ['admin', { parent: account, isAdmin: true }, 'boy', 'any'],
  ] as [string, Partial<SessionValue>, string | null, string][])('%s sees the matching restroom card on the board and when speaking', async (_name, session, sex, expected) => {
    const child = sex ? { id: 'restroom-child', name: 'Kid', sex } as unknown as ChildProfile : null
    const art = `/cards/restroom-${expected}-card.webp`
    mount(session, child)
    expect((await sign())[1]).toBe(art)
    const btn = screen.getAllByRole('button', { name: /restroom/i }).find((b) => b.classList.contains('phrase-btn'))!
    const flip = btn.closest('[data-testid="flip-card"]')!
    const definition = 'The bathroom where you use the toilet and wash your hands. A sign with both a boy and a girl means anyone can use it when it is free.'
    expect(flip.querySelector('.flip-front')!.textContent).not.toContain(definition)
    expect(flip.querySelector('.flip-back')!.textContent).toContain(definition)
    tap(btn)
    await waitFor(() => expect(document.querySelector('.triple-picture img.card-photo-fg')).toHaveAttribute('data-card-art', art))
    expect(document.querySelector('.triple')).toHaveAttribute('aria-label', 'Saying: I want to go to the restroom')
    cleanup()

    const value: SessionValue = { parent: null, setParent: () => {}, isAdmin: false, signOut: async () => {}, ...session }
    for (const phrase of ['I want to go to the restroom', 'I need to go to the restroom']) {
      render(<MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child, setChild: () => {} }}>
        <TripleOutput phrase={phrase} nonce={1} />
      </CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
      await waitFor(() => expect(document.querySelector('.triple-picture img.card-photo-fg')).toHaveAttribute('data-card-art', art))
      cleanup()
    }
  })

  it('unlocked grown-up sees the combined restroom card in the spoken view', async () => {
    mount({ parent: account }, boy)
    await sign()
    await unlock()
    expect((await sign())[1]).toBe('/cards/restroom-any-card.webp')
    cleanup()
    setGrownUpMode(true)
    const value: SessionValue = { parent: account, setParent: () => {}, isAdmin: false, signOut: async () => {} }
    render(<MemoryRouter><SessionContext.Provider value={value}><CurrentChildContext.Provider value={{ child: boy, setChild: () => {} }}>
      <TripleOutput phrase="I need to go to the restroom" nonce={1} />
    </CurrentChildContext.Provider></SessionContext.Provider></MemoryRouter>)
    await waitFor(() => expect(document.querySelector('.triple-picture img.card-photo-fg')).toHaveAttribute('data-card-art', '/cards/restroom-any-card.webp'))
  })

  it('restroom definitions are on the back for every spelling, and fallback pictograms are blue signs', () => {
    const definition = builtInDefinition('Restroom')!
    expect(definition).toContain('A sign with both a boy and a girl means anyone can use it when it is free.')
    for (const word of ['restroom', 'RESTROOM', 'I want to go to the restroom', 'I need to go to the restroom']) expect(builtInDefinition(word)).toBe(definition)
    for (const kind of ['restroom-boy', 'restroom-girl', 'restroom-any'] as const) {
      const { container } = render(<Pictogram id={kind} />)
      const svg = container.querySelector('svg')!
      expect(svg).toHaveAttribute('data-pictogram', kind)
      const sign = svg.querySelector('rect')!
      expect(sign).toHaveAttribute('fill', '#0066CC')
      expect(sign).toHaveAttribute('width', '114')
      expect(sign).toHaveAttribute('height', '114')
      expect(sign).toHaveAttribute('rx', '16')
      cleanup()
    }
  })

  it('alt text names the sign', async () => {
    const { PICTOGRAM_LABELS } = await import('../components/Pictogram')
    expect(PICTOGRAM_LABELS['restroom-boy']).toBe('Boys restroom')
    expect(PICTOGRAM_LABELS['restroom-girl']).toBe('Girls restroom')
    expect(PICTOGRAM_LABELS['restroom-any']).toBe('Restroom (boys and girls)')
  })
})

describe('bilingual phrase labels follow the second-language setting', () => {
  it('English only: no Spanish line. With Español on: Spanish smaller under the English, for every starter phrase', async () => {
    const { LEGACY_SEED_PHRASES: SEED_PHRASES } = await import('../lib/phrases/phrases')
    const { translate } = await import('../lib/i18n/translations')
    const { setLanguages, resetLanguageStore } = await import('../lib/i18n/langPrefs')
    for (const p of SEED_PHRASES) expect(translate(p, 'es'), p).toBeTruthy()
    mount({})
    await screen.findAllByRole('listitem')
    expect(document.querySelectorAll('.phrase-sub')).toHaveLength(0)
    cleanup()
    setLanguages(['en', 'es'])
    mount({})
    await screen.findAllByRole('listitem')
    const subs = [...document.querySelectorAll('.phrase-sub')].filter((s) => !s.closest('[data-starter-food]')) // the built-in Food starter cards are extra
    expect(subs.length).toBe(1) // Help remains; Car is no longer a default card
    expect(subs.every((s) => s.getAttribute('lang') === 'es')).toBe(true)
    tap(screen.getByTestId('i-want-go'))
    const rs = screen.getAllByRole('button', { name: /restroom/i }).find((b) => b.classList.contains('phrase-btn'))!
    expect(rs.querySelector('.phrase-sub')).toHaveTextContent(/^baño$/i)
    resetLanguageStore()
  })
  it('keeps the place name and apostrophe, including a curly apostrophe', async () => {
    const { translate } = await import('../lib/i18n/translations')
    expect(translate("Do you want to go to McDonald's?", 'es')).toBe("¿Quieres ir a McDonald's?")
    expect(translate('Do you want to go to McDonald\u2019s?', 'es')).toBe("¿Quieres ir a McDonald's?")
    for (const [en, es] of [['Are you hungry?', '¿Tienes hambre?'], ['Do you want water?', '¿Quieres agua?'], ['Time for school?', 'Es hora de ir a la escuela.'], ['Do you need help?', '¿Necesitas ayuda?'], ['I need to go to the restroom.', 'Necesito ir al baño.']]) expect(translate(en, 'es')).toBe(es)
  })
})
