import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setAvatarChoice } from '../lib/sign/avatarChoice'
import { WordLoopView } from './WordLoopView'
import { SignPlayer } from './SignPlayer'
import { Layout } from './Layout'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import type { SignSource } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { LETTER_CARD_MS } from '../lib/sign/steps'
import { traceLetter, finishLetterSign, finishWordFingerspelling } from '../test/traceLetter'

// Tracing itself is covered by the tracer tests; here a button stands in for "letter traced".
vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length ? <button type="button" onClick={onComplete}>trace {letters[index]}</button> : <div>word complete</div>,
}))

const child = (id: string, name: string): ChildProfile => ({ id, parentId: 'p', name, sex: 'boy', createdAt: 1 })
const clip = (gloss: string, extra: Partial<SignClip> = {}): SignClip => ({ gloss, videoUrl: `https://cdn.example/${gloss}.mp4`, signer: 'Maria', license: 'Bloom talent release v1', source: 'test', verified: true, kind: 'word', ...extra })
const none: SignSource = { id: 'none', resolve: async () => null, list: async () => [] }
let pendingSpeech: (() => void) | null = null
const speak = (_t: string, _r: number, onEnd: () => void) => { pendingSpeech = onEnd }
const tick = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

beforeEach(() => { pendingSpeech = null; setStore(new MemoryStore()); localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false })); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('the sign square beside the word card (WordLoopView: Trace & sign, Homework, flashcards)', () => {
  async function mount(word: string, c: ChildProfile | null, source: SignSource = none) {
    render(
      <MemoryRouter><CurrentChildContext.Provider value={{ child: c, setChild: () => {} }}>
        <Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={speak} speed={1} languages={() => ['en']} announceLetters={false} /></Layout>
      </CurrentChildContext.Provider></MemoryRouter>)
    await tick()
    return screen.getByTestId('sign-stage')
  }

  it('APPLE before tracing: the cartoon boy stands in the sign square next to the card, as a still picture labeled "Sign coming soon"', async () => {
    const stage = await mount('APPLE', null)
    const soon = within(stage).getByTestId('avatar-soon')
    expect(soon.getAttribute('data-avatar')).toBe('bloom-boy-cartoon')
    expect(soon).toHaveClass('avatar-soon-fill')
    expect(within(stage).getByTestId('avatar-soon-label')).toHaveTextContent('Sign coming soon')
    expect(stage.querySelector('video')).toBeNull()
    expect(stage).not.toHaveTextContent('The sign panel plays after tracing')
    // The apple card itself is unchanged: no avatar inside it.
    const card = screen.getByRole('article', { name: 'Word APPLE' })
    expect(card.querySelector('[data-testid="avatar-soon"]')).toBeNull()
  })

  it('shows the avatar the kid picked on My signer', async () => {
    await setAvatarChoice('eva', 'bloom-girl-real')
    const stage = await mount('APPLE', child('eva', 'Eva'))
    await tick()
    expect(within(stage).getByTestId('avatar-soon').getAttribute('data-avatar')).toBe('bloom-girl-real')
  })

  it('a student with no saved choice gets the cartoon boy', async () => {
    const stage = await mount('APPLE', child('son', 'Leo'))
    await tick()
    expect(within(stage).getByTestId('avatar-soon').getAttribute('data-avatar')).toBe('bloom-boy-cartoon')
  })

  it('after tracing, the fingerspelled letter clips still play in that square, then a verified word clip plays', async () => {
    const dog: SignSource = { id: 'dog', resolve: async (g) => (g === 'DOG' ? clip('DOG') : ['FS-D', 'FS-O', 'FS-G'].includes(g) ? clip(g, { kind: 'fingerspell' }) : null), list: async () => [] }
    const stage = await mount('DOG', null, dog)
    // Before any trace: the avatar stands in, no clip.
    expect(within(stage).getByTestId('avatar-soon')).toBeInTheDocument()
    for (const l of 'DOG') {
      await traceLetter(l, { finishSign: false })
      // right after this letter is traced, its sign clip plays in the square
      expect(stage.querySelector('video[data-testid="letter-clip"]')?.getAttribute('src')).toBe(`https://cdn.example/FS-${l}.mp4`)
      expect(within(stage).queryByTestId('avatar-soon')).toBeNull()
      await finishLetterSign()
    }
    // then the avatar fingerspells the whole word D-O-G in the same square
    for (const l of 'DOG') {
      expect(stage.querySelector('video[data-testid="letter-clip"]')?.getAttribute('src')).toBe(`https://cdn.example/FS-${l}.mp4`)
      await finishLetterSign()
    }
    await tick(3 * (LETTER_CARD_MS + 300))
    await act(async () => { const f = pendingSpeech; pendingSpeech = null; f?.(); await vi.advanceTimersByTimeAsync(0) })
    await tick()
    expect(stage.querySelector('video[data-testid="word-clip"]')?.getAttribute('src')).toBe('https://cdn.example/DOG.mp4')
    expect(within(stage).queryByTestId('avatar-soon')).toBeNull()
  })
})

describe('the sign square beside the picture on the Talk board (SignPlayer)', () => {
  async function play(text: string) {
    render(<MemoryRouter><SignPlayer text={text} /></MemoryRouter>)
    await tick(); await tick()
    return document.querySelector('.sign-stage') as HTMLElement
  }

  it('APPLE has no word sign clip: the avatar still picture stands in, labeled "Sign coming soon", with no video', async () => {
    const stage = await play('apple')
    const soon = within(stage).getByTestId('avatar-soon')
    expect(soon.getAttribute('data-avatar')).toBe('bloom-boy-cartoon')
    expect(within(stage).getByTestId('avatar-soon-label')).toHaveTextContent('Sign coming soon')
    expect(stage.querySelector('video')).toBeNull()
    expect(screen.queryByText(/showing fingerspelling instead/i)).toBeNull()
  })

  it('a single typed letter still plays its fingerspelled letter clip', async () => {
    const stage = await play('A')
    expect(stage.querySelector('video')?.getAttribute('src')).toMatch(/A-bloom-boy-cartoon\.mp4/)
    expect(within(stage).queryByTestId('avatar-soon')).toBeNull()
  })

  it('a verified word clip still plays first', async () => {
    const real: SignSource = { id: 'real', resolve: async (g) => (g === 'DOG' ? clip('DOG') : null), list: async () => [] }
    const src = await import('../lib/sign/signSource')
    vi.spyOn(src, 'defaultSignSource').mockReturnValue(real)
    const stage = await play('dog')
    expect(stage.querySelector('video')?.getAttribute('src')).toBe('https://cdn.example/DOG.mp4')
    expect(within(stage).queryByTestId('avatar-soon')).toBeNull()
  })
})
