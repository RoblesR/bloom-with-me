import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setClipBackend, type ClipBackend, type RedeemResult, type SubmitInput, type SubmitResult } from '../lib/sign/clipAccess'
import { getLocalClip, saveLocalClip, type SignSource } from '../lib/sign/signSource'

vi.mock('./WordTraceLine', () => ({ WordTraceLine: () => <div data-testid="trace-stub" /> }))

const source: SignSource = { id: 't', resolve: async () => null, list: async () => [] }
const parent = { id: 'u1', email: 'signer@example.com', createdAt: 0, displayName: 'Maria' }
const session = (extra: Partial<SessionValue>): SessionValue => ({ parent: null, setParent: () => {}, isAdmin: false, isSigner: false, signOut: async () => {}, ...extra })
const kid = { id: 'k1', name: 'Kai', parentId: 'p', createdAt: 0 } as never

function mount(value: SessionValue, child: unknown = null) {
  return render(
    <SessionContext.Provider value={value}>
      <CurrentChildContext.Provider value={{ child: child as never, setChild: () => {} }}>
        <MemoryRouter initialEntries={['/trace?word=APPLE']}>
          <Layout nav={[]}><WordLoopView word="APPLE" source={source} pauseMs={0} speak={() => {}} speed={1} languages={() => ['en']} announceLetters={false} /></Layout>
        </MemoryRouter>
      </CurrentChildContext.Provider>
    </SessionContext.Provider>,
  )
}
const video = (name: string) => new File([`video-${name}`], name, { type: 'video/mp4' })
const pick = (label: RegExp, file: File) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } })

/** A fake server: submit() stores the clip like the Edge Function would (locked, unverified), and remembers what it was sent. */
const sent: SubmitInput[] = []
let submitResult: SubmitResult | null
let redeemResult: RedeemResult
const redeemed: { gloss: string; email: string; code: string }[] = []
const issued: { gloss: string; email?: string }[] = []
function backend(over: Partial<ClipBackend> = {}): ClipBackend {
  return {
    verifyAccess: async () => ({ status: 'ok', role: 'admin', canUnlock: true }),
    flush: async () => ({ ok: true }), discard: async () => {},
    refresh: async () => {},
    submit: async (i) => {
      sent.push(i)
      if (submitResult) return submitResult
      await saveLocalClip({ gloss: i.gloss, signLanguage: i.signLanguage, blob: i.file, signer: i.name, license: 'c', source: 'Anonymous contribution', verified: false, kind: i.kind }, { unlocker: true })
      return { ok: true }
    },
    redeem: async (i) => { redeemed.push({ gloss: i.gloss, email: i.email, code: i.code }); return redeemResult },
    issue: async (i) => { issued.push({ gloss: i.gloss, email: i.email }); return { ok: true, code: 'K7PQ4XM2', email: i.email ?? '', expiresAt: '2026-12-04T03:00:00Z' } },
    ownerEmail: async () => 'maria@example.com',
    ...over,
  }
}

beforeEach(() => {
  localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false }))
  setStore(new MemoryStore()); sent.length = 0; redeemed.length = 0; issued.length = 0; submitResult = null
  redeemResult = { ok: true, grant: 'GRANT-1', email: 'maria@example.com' }
  setClipBackend(backend())
})
afterEach(() => { cleanup(); setClipBackend(null) })

const GATE = 'Grown-ups: contribute a sign clip for apple'
async function openAnonymous() {
  fireEvent.click(await screen.findByRole('button', { name: GATE }))
  const q = screen.getByText(/what is \d × \d\?/).textContent!.match(/(\d) × (\d)/)!
  fireEvent.change(screen.getByLabelText('Answer'), { target: { value: String(Number(q[1]) * Number(q[2])) } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByLabelText(/record or choose a video for the sign/i)
}
const fillContributor = (email = 'maria@example.com') => {
  fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Maria' } })
  fireEvent.change(screen.getByLabelText(/your email/i), { target: { value: email } })
  fireEvent.click(screen.getByLabelText(/agreed to be recorded/i))
}

describe('who can reach the no-login contribution', () => {
  it('children never see it: a picked child, or a signed-in parent, gets no contribute button', async () => {
    const a = mount(session({}), kid)
    await screen.findByTestId('sign-stage')
    expect(screen.queryByTestId('sign-contribute')).toBeNull(); a.unmount()
    mount(session({ parent }))
    await screen.findByTestId('sign-stage')
    expect(screen.queryByTestId('sign-contribute')).toBeNull()
    expect(screen.queryByTestId('sign-edit')).toBeNull()
  })
  it('with nobody signed in it sits behind a grown-up question, and a wrong answer does not open it', async () => {
    mount(session({}))
    fireEvent.click(await screen.findByRole('button', { name: GATE }))
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await screen.findByText('Not quite. Try again.')
    expect(screen.queryByLabelText(/record or choose/i)).toBeNull()
    expect(screen.queryByTestId('sign-edit')).toBeNull()
  })
})

describe('anonymous contribution', () => {
  it('needs name, email and the agreement; saves via the server, locked and unverified, with the contact message', async () => {
    mount(session({}))
    await openAnonymous()
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    const save = screen.getByRole('button', { name: /save and lock/i })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Maria' } })
    fireEvent.click(screen.getByLabelText(/agreed to be recorded/i))
    expect(save).toBeDisabled() // email is required too
    fireEvent.change(screen.getByLabelText(/your email/i), { target: { value: 'not-an-email' } })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/your email/i), { target: { value: 'Maria@Example.com' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await screen.findByText('Saved and locked. To change it, contact Ricardo at sr.rich52@gmail.com, or enter an unlock code if he sends you one.')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ gloss: 'FS-A', signLanguage: 'ASL', name: 'Maria', email: 'Maria@Example.com', grant: undefined })
    expect(sent[0]).not.toHaveProperty('verified') // the server decides: always unverified
    const stored = await getLocalClip('FS-A')
    expect(stored?.locked).toBe(true); expect(stored?.verified).toBe(false)
    // no draft re-record after saving: the row is locked, the picker is gone
    const row = document.querySelector('[data-gloss="FS-A"]') as HTMLElement
    await waitFor(() => expect(row.textContent).toMatch(/Locked/))
    expect(within(row).queryByLabelText(/record or choose|re-record/i)).toBeNull()
  })

  it('cannot replace a locked clip: no picker, and the server refusing shows the locked message', async () => {
    await saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['x']), signer: 'Someone', license: 'v1', source: 's', verified: false, kind: 'word' })
    submitResult = { ok: false, reason: 'locked', message: 'This clip is locked. To change it, contact Ricardo…' }
    mount(session({}))
    await openAnonymous().catch(() => {})
    const wordRow = await waitFor(() => { const r = document.querySelector('[data-gloss="APPLE"]') as HTMLElement; expect(r.textContent).toMatch(/Locked/); return r })
    expect(within(wordRow).queryByLabelText(/record or choose/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /^unlock /i })).toBeNull()
    expect(screen.queryByRole('button', { name: /send an unlock code/i })).toBeNull()
    // a letter is still free; if the server says someone beat us to it, the friendly message shows
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    fillContributor()
    fireEvent.click(screen.getByRole('button', { name: /save and lock/i }))
    await screen.findByText(/This clip is locked\. Only the Bloom admin can unlock or replace it\./)
    expect(await getLocalClip('FS-A')).toBeUndefined() // nothing was written locally by an anonymous visitor
  })
})

describe('one-time unlock codes: contributor side', () => {
  const lockAndOpen = async (value = session({})) => {
    await saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['old']), signer: 'Maria', license: 'v1', source: 's', verified: false, kind: 'word' })
    if (value.parent) setClipBackend(backend({ verifyAccess: async () => ({ status: 'ok', role: 'signer', canUnlock: false }) }))
    mount(value)
    if (value.parent) fireEvent.click(await screen.findByTestId('sign-edit')); else await openAnonymous().catch(() => {})
    await waitFor(() => expect((document.querySelector('[data-gloss="APPLE"]') as HTMLElement).textContent).toMatch(/Locked/))
  }
  const enterCode = (email: string, code: string) => {
    fireEvent.click(screen.getByRole('button', { name: /i have an unlock code for the sign for “Apple”/i }))
    fireEvent.change(screen.getByLabelText('Your email'), { target: { value: email } })
    fireEvent.change(screen.getByLabelText('Unlock code'), { target: { value: code } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock this clip' }))
  }

  it('redeems a code, unlocks that one clip, replaces it, and it locks again on save', async () => {
    await lockAndOpen()
    enterCode('maria@example.com', 'K7PQ4XM2')
    await screen.findByText(/Unlocked\. Record or choose a new video/)
    expect(redeemed).toEqual([{ gloss: 'APPLE', email: 'maria@example.com', code: 'K7PQ4XM2' }])
    // only that clip is open: other rows were never locked, the word row now has a picker
    const row = document.querySelector('[data-gloss="APPLE"]') as HTMLElement
    pick(/record or choose a video for the sign for “Apple”/i, video('new.mp4'))
    expect(row.textContent).toMatch(/Draft ready: new\.mp4/)
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Maria' } })
    fireEvent.click(screen.getByLabelText(/agreed to be recorded/i))
    fireEvent.click(screen.getByRole('button', { name: /save and lock/i }))
    await screen.findByText(/^Saved and locked\. To change it, contact Ricardo/)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ gloss: 'APPLE', email: 'maria@example.com', grant: 'GRANT-1' })
    await waitFor(() => expect(row.textContent).toMatch(/Locked/)) // locked again
    expect(within(row).queryByLabelText(/record or choose|re-record/i)).toBeNull()
    expect(screen.getByRole('button', { name: /i have an unlock code/i })).toBeInTheDocument() // grant is spent
  })

  it('a signed-in signer can also unlock their own clip with a code', async () => {
    await lockAndOpen(session({ parent, isSigner: true }))
    enterCode('signer@example.com', 'K7PQ4XM2')
    await screen.findByText(/Unlocked\. Record or choose a new video/)
    pick(/record or choose a video for the sign for “Apple”/i, video('own.mp4'))
    fireEvent.change(screen.getByLabelText(/signer name/i), { target: { value: 'Maria' } })
    fireEvent.click(screen.getByLabelText(/agreed to be recorded/i))
    fireEvent.click(screen.getByRole('button', { name: /save and lock/i }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ gloss: 'APPLE', grant: 'GRANT-1' })
  })

  it.each([
    ['wrong', 'That code did not match. Check it and try again.'],
    ['expired', 'That code has expired. Ask Ricardo for a new one.'],
    ['used', 'That code was already used. Ask Ricardo for a new one.'],
    ['too_many', 'Too many tries. Ask Ricardo for a new code.'],
  ] as const)('shows a friendly message for a %s code and keeps the clip locked', async (reason, message) => {
    redeemResult = { ok: false, reason, message }
    await lockAndOpen()
    enterCode('maria@example.com', 'BADCODE1')
    await screen.findByText(message)
    const row = document.querySelector('[data-gloss="APPLE"]') as HTMLElement
    expect(row.textContent).toMatch(/Locked/)
    expect(within(row).queryByLabelText(/record or choose/i)).toBeNull()
  })
})

describe('one-time unlock codes: admin side', () => {
  it('Ricardo makes a code, sees it once, and gets a mailto: link (nothing is sent by the server)', async () => {
    await saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['old']), signer: 'Maria', license: 'v1', source: 's', verified: false, kind: 'word' })
    mount(session({ parent, isAdmin: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    fireEvent.click(await screen.findByRole('button', { name: /send an unlock code for the sign for “Apple”/i }))
    await waitFor(() => expect((screen.getByLabelText("Contributor's email") as HTMLInputElement).value).toBe('maria@example.com'))
    fireEvent.click(screen.getByRole('button', { name: 'Make a one-time code' }))
    expect(await screen.findByTestId('issued-code')).toHaveTextContent('K7PQ4XM2')
    expect(issued).toEqual([{ gloss: 'APPLE', email: 'maria@example.com' }])
    const link = screen.getByRole('link', { name: /open email to maria@example\.com/i })
    const href = link.getAttribute('href')!
    expect(href.startsWith('mailto:maria@example.com?')).toBe(true)
    const params = new URLSearchParams(href.slice(href.indexOf('?') + 1))
    expect(params.get('subject')).toMatch(/unlock code/i)
    expect(params.get('body')).toContain('K7PQ4XM2')
    expect(params.get('body')).toContain('/trace?word=APPLE')
    expect(params.get('body')).toMatch(/expires in 24 hours/)
  })

  it('only the admin sees Send unlock code', async () => {
    await saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['old']), signer: 'Maria', license: 'v1', source: 's', verified: false, kind: 'word' })
    setClipBackend(backend({ verifyAccess: async () => ({ status: 'ok', role: 'signer', canUnlock: false }) }))
    mount(session({ parent, isSigner: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    await screen.findByTestId('locked-note')
    expect(screen.queryByRole('button', { name: /send an unlock code/i })).toBeNull()
  })
})
