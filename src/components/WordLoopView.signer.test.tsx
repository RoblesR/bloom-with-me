import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { SessionContext, type SessionValue } from '../lib/auth/Session'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setClipBackend, type ClipAccess, type ClipFlush } from '../lib/sign/clipAccess'
import { getLocalClip, saveLocalClip, type SignSource } from '../lib/sign/signSource'
import { traceLetter } from '../test/traceLetter'

// Tracing is covered by the tracer tests. This stub records the retry signal and lets a button stand in for "letter traced".
const traced = vi.fn()
const resets: number[] = []
vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete, resetSignal }: { letters: string[]; index: number; onComplete: () => void; resetSignal?: number }) => {
    resets.push(resetSignal ?? 0)
    return <div data-testid="trace-stub" data-index={index} data-letters={letters.join('')} data-reset={resetSignal ?? 0}>
      {index < letters.length && <button type="button" onClick={() => { traced(letters[index]); onComplete() }}>trace {letters[index]}</button>}
    </div>
  },
}))

const source: SignSource = { id: 't', resolve: async () => null, list: async () => [] }
const parent = { id: 'u1', email: 'signer@example.com', createdAt: 0, displayName: 'Maria' }
const session = (extra: Partial<SessionValue>): SessionValue => ({ parent, setParent: () => {}, isAdmin: false, isSigner: false, signOut: async () => {}, ...extra })

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
function mount(value: SessionValue, word = 'APPLE') {
  return render(
    <SessionContext.Provider value={value}>
      <MemoryRouter initialEntries={['/trace?word=APPLE']}>
        <Where />
        <Routes>
          <Route path="/trace" element={<Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={() => {}} speed={1} languages={() => ['en']} announceLetters={false} /></Layout>} />
          <Route path="*" element={<p>other page</p>} />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  )
}

const video = (name: string) => new File([`video-${name}`], name, { type: 'video/mp4' })
const pick = (label: RegExp, file: File) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } })

let access: ClipAccess
let flush: ClipFlush
const discarded: string[][] = []
beforeEach(() => {
  localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false }))
  setStore(new MemoryStore()); traced.mockClear(); resets.length = 0; discarded.length = 0
  access = { status: 'ok', role: 'signer', canUnlock: false }
  flush = { ok: true }
  setClipBackend({ verifyAccess: async () => access, flush: async () => flush, discard: async (k) => { discarded.push(k) } })
})
afterEach(() => { cleanup(); setClipBackend(null) })

const fillAndSave = async () => {
  fireEvent.change(screen.getByLabelText(/signer name/i), { target: { value: 'Maria' } })
  fireEvent.click(screen.getByLabelText(/agreed to be recorded/i))
  fireEvent.click(screen.getByRole('button', { name: /save and lock/i }))
}
const openDialog = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Add or replace the sign clip for apple' }))
  await screen.findByRole('dialog')
  await screen.findByLabelText(/record or choose a video for the sign/i)
}

describe('signer gate on the signer square', () => {
  it('kids, signed-out visitors and ordinary parents get no button and no visual change', async () => {
    for (const v of [session({ parent: null }), session({ isSigner: false, isAdmin: false })]) {
      const { unmount } = mount(v)
      await screen.findByTestId('sign-stage')
      expect(screen.queryByTestId('sign-edit')).toBeNull()
      expect(screen.queryByRole('button', { name: /add or replace the sign clip/i })).toBeNull()
      expect(document.querySelector('.sign-stage-wrap')?.classList.contains('is-editable')).toBe(false)
      unmount()
    }
  })

  it('signers and admins get a real, labeled button that sits outside the tracing area', async () => {
    for (const v of [session({ isSigner: true }), session({ isAdmin: true })]) {
      const { unmount } = mount(v)
      const btn = await screen.findByRole('button', { name: 'Add or replace the sign clip for apple' })
      expect(btn.tagName).toBe('BUTTON')
      expect(btn.closest('.ink-region')).toBeNull()
      expect(btn.closest('.trace-section')).toBeNull()
      unmount()
    }
  })

  it('tracing is unaffected: tapping the square never traces, and tracing never opens the dialog', async () => {
    mount(session({ isSigner: true }))
    await screen.findByTestId('sign-edit')
    fireEvent.click(await screen.findByRole('button', { name: 'trace A' }))
    expect(traced).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByTestId('sign-edit'))
    await screen.findByRole('dialog')
    expect(traced).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('trace-stub').closest('[role="dialog"]')).toBeNull()
  })

  it('opens the clip flow for the exact word and sign language', async () => {
    mount(session({ isAdmin: true }))
    await openDialog()
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByRole('heading')).toHaveTextContent('Sign clips for Apple · ASL')
    // the word's sign plus each distinct letter (P once)
    expect([...dlg.querySelectorAll('.clip-slot')].map((s) => s.getAttribute('data-gloss'))).toEqual(['APPLE', 'FS-A', 'FS-P', 'FS-L', 'FS-E'])
  })
})

describe('draft before lock', () => {
  it('re-recording one letter replaces its draft, and nothing is saved or locked before Save', async () => {
    mount(session({ isSigner: true }))
    await openDialog()
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    await screen.findByText(/Draft ready: a1\.mp4/)
    pick(/re-record fingerspelling the letter A/i, video('a2.mp4'))
    await screen.findByText(/Draft ready: a2\.mp4/)
    pick(/record or choose a video for fingerspelling the letter P/i, video('p1.mp4'))
    expect(await getLocalClip('FS-A')).toBeUndefined() // still a draft
    expect(await getLocalClip('FS-P')).toBeUndefined()
    expect(screen.queryByText(/🔒 Locked/)).toBeNull()
    expect(screen.getByRole('button', { name: /save and lock \(2\)/i })).toBeDisabled() // needs the name + consent first
  })

  it('Save locks every drafted clip on this device and tells the signer', async () => {
    mount(session({ isSigner: true }))
    await openDialog()
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    pick(/re-record fingerspelling the letter A/i, video('a2.mp4'))
    pick(/record or choose a video for fingerspelling the letter P/i, video('p1.mp4'))
    await fillAndSave()
    await screen.findByText(/Saved and locked 2 clips/)
    const a = await getLocalClip('FS-A'); const p = await getLocalClip('FS-P')
    expect(a?.locked).toBe(true); expect(p?.locked).toBe(true)
    expect(a?.verified).toBe(false) // a signer never self-verifies
    expect(await (a!.blob as Blob).text()).toBe('video-a2.mp4') // the re-recorded take, not the first
    expect(await getLocalClip('FS-L')).toBeUndefined() // untouched letters stay empty
    expect(screen.getAllByText(/🔒 Locked/).length).toBe(2)
  })
})

describe('locked clips', () => {
  const lockedApple = () => saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['old']), signer: 'Maria', license: 'v1', source: 's', verified: false, kind: 'word' })

  it('a signer who taps a locked clip sees the friendly message and cannot replace it', async () => {
    await lockedApple()
    mount(session({ isSigner: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    expect(await screen.findByTestId('locked-note')).toHaveTextContent('This clip is locked. Only the Bloom admin can unlock or replace it.')
    const row = document.querySelector('[data-gloss="APPLE"]')!
    expect(within(row as HTMLElement).queryByLabelText(/record or choose/i)).toBeNull()
    expect(within(row as HTMLElement).getByText(/only the admin can unlock/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^unlock /i })).toBeNull() // only the admin gets Unlock
    expect(screen.queryByRole('button', { name: /send an unlock code/i })).toBeNull()
  })

  it('the server refusing a save (non-admin) shows the locked message and rolls the local copy back', async () => {
    flush = { ok: false, reason: 'denied', message: 'kv_put clip:FS-A: clip_locked: only the Bloom admin can change a locked sign clip' }
    mount(session({ isSigner: true }))
    await openDialog()
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    await fillAndSave()
    await screen.findByText(/This clip is locked\. Only the Bloom admin can unlock or replace it\./)
    expect(discarded).toEqual([['clip:FS-A']])
  })

  it('the admin can unlock, replace, and the replacement locks again', async () => {
    access = { status: 'ok', role: 'admin', canUnlock: true }
    await lockedApple()
    mount(session({ isAdmin: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    const row = (await waitFor(() => { const r = document.querySelector('[data-gloss="APPLE"]'); expect(r?.textContent).toMatch(/Locked/); return r })) as HTMLElement
    expect(within(row).queryByLabelText(/record or choose/i)).toBeNull()
    fireEvent.click(within(row).getByRole('button', { name: /unlock the sign for “Apple” to replace it/i }))
    await screen.findByText(/Unlocked\./)
    pick(/record or choose a video for the sign for “Apple”/i, video('new-apple.mp4'))
    await fillAndSave()
    await screen.findByText(/Saved and locked 1 clip/)
    const c = await getLocalClip('APPLE')
    expect(await (c!.blob as Blob).text()).toBe('video-new-apple.mp4')
    expect(c?.locked).toBe(true)
  })

  it('a non-admin signer can never unlock, even if the server says canUnlock is false', async () => {
    await lockedApple()
    mount(session({ isSigner: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    await screen.findByTestId('locked-note')
    await expect(saveLocalClip({ gloss: 'APPLE', signLanguage: 'ASL', blob: new Blob(['x']), signer: 'x', license: 'v1', source: 's', verified: false, kind: 'word' })).rejects.toThrow(/locked/)
  })
})

describe('expired sign-in', () => {
  it('opening the dialog with an expired session routes to the right login and remembers the word', async () => {
    access = { status: 'expired' }
    mount(session({ isSigner: true }))
    fireEvent.click(await screen.findByTestId('sign-edit'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/signer/login?reason=expired&next=%2Ftrace%3Fword%3DAPPLE'))
    expect(JSON.parse(localStorage.getItem('bloom:clip-resume')!)).toMatchObject({ word: 'APPLE', signLanguage: 'ASL', path: '/trace?word=APPLE' })
  })

  it('an expired session at Save time routes to login too (admins to the grown-up login)', async () => {
    mount(session({ isAdmin: true }))
    await openDialog()
    pick(/record or choose a video for fingerspelling the letter A/i, video('a1.mp4'))
    access = { status: 'expired' }
    await fillAndSave()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/login?reason=expired&next=%2Ftrace%3Fword%3DAPPLE'))
    expect(await getLocalClip('FS-A')).toBeUndefined() // nothing was saved with a dead session
  })

  it('after signing back in, the same word reopens its clip dialog', async () => {
    localStorage.setItem('bloom:clip-resume', JSON.stringify({ word: 'APPLE', signLanguage: 'ASL', path: '/trace?word=APPLE' }))
    mount(session({ isSigner: true }))
    await screen.findByRole('dialog')
    expect(localStorage.getItem('bloom:clip-resume')).toBeNull()
  })
})

describe('Try this letter again', () => {
  it('is a big button outside the tracing area that resets only the current letter', async () => {
    mount(session({ parent: null }))
    fireEvent.click(await screen.findByRole('button', { name: 'trace A' }))
    await waitFor(() => expect(screen.getByTestId('trace-stub').dataset.index).toBe('1'), { timeout: 4000 }) // after A's sign
    fireEvent.click(await screen.findByRole('button', { name: 'trace P' }))
    await waitFor(() => expect(screen.getByTestId('trace-stub').dataset.index).toBe('2'), { timeout: 4000 }) // after P's sign
    const stub = await screen.findByTestId('trace-stub')
    expect(stub.dataset.index).toBe('2')
    const retry = screen.getByRole('button', { name: 'Try the letter P again' })
    expect(retry).toHaveTextContent('Try this letter again')
    expect(retry.closest('.ink-region')).toBeNull()
    fireEvent.click(retry)
    await waitFor(() => expect(screen.getByTestId('trace-stub').dataset.reset).toBe('1'))
    // the earlier letters keep their progress: the loop is still on the same letter, not back at the start
    expect(screen.getByTestId('trace-stub').dataset.index).toBe('2')
    expect(screen.getByTestId('trace-stub').dataset.letters).toBe('APPLE')
    expect(traced).toHaveBeenCalledTimes(2)
  })
})
