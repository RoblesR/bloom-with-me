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

vi.mock('../lib/i18n/say', () => ({ sayPhrase: () => {}, sayLine: () => {} }))
vi.mock('../components/SignPanel', () => ({ SignPanel: () => null }))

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
  const sign = async () => {
    tap(await screen.findByTestId('i-want-go'))
    const btn = (await screen.findAllByRole('button', { name: /restroom/i })).find((b) => b.classList.contains('phrase-btn'))!
    const svg = btn.querySelector('svg')!
    return [svg.getAttribute('data-pictogram'), svg.getAttribute('aria-label')] // phrase buttons pass label="" so read the id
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
    expect(subs.length).toBe(2) // the two grown-up custom phrases in More cards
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
