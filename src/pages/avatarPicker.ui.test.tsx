import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { recordTracing } from '../lib/progress/tracing'
import { effectiveAvatarId } from '../lib/sign/avatarChoice'
import { AvatarPicker } from '../components/AvatarPicker'
import { AvatarSoon } from '../components/AvatarSoon'
import { MyAvatar } from './MyAvatar'
import { WordLoopView } from '../components/WordLoopView'
import { Layout } from '../components/Layout'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import type { UnlockableAvatar } from '../lib/sign/avatarUnlocks'
import { LETTER_CARD_MS } from '../lib/sign/steps'
import type { SignSource } from '../lib/sign/signSource'

// Tracing itself is covered by the tracer tests; here a button stands in for "letter traced".
vi.mock('../components/WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length ? <button type="button" onClick={onComplete}>trace {letters[index]}</button> : <div>word complete</div>,
}))

beforeEach(() => { setStore(new MemoryStore()); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const child = (id: string, name: string): ChildProfile => ({ id, parentId: 'p', name, sex: 'boy', createdAt: 1 })
const star: UnlockableAvatar = { id: 'star', name: 'Star Kid', style: 'cartoon', isAvatar: true, image: '/avatars/star.webp', alt: 'Star Kid', pointsRequired: 10 }

describe('avatar switcher (kid-facing)', () => {
  it('shows the four starter avatars, the cartoon boy picked by default, and "coming soon" locked slots with no extra art', async () => {
    render(<AvatarPicker childId="son" childName="Leo" />)
    const opts = await screen.findAllByTestId('avatar-option')
    expect(opts).toHaveLength(4)
    expect(opts.map((o) => o.getAttribute('data-avatar'))).toEqual(['bloom-girl-cartoon', 'bloom-boy-cartoon', 'bloom-girl-real', 'bloom-boy-real'])
    expect(screen.getByRole('radio', { name: /Bloom Boy, a cartoon boy/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByTestId('avatar-soon-slot').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('avatar-soon-slot')[0]).toHaveTextContent('Coming soon')
    expect(screen.getByTestId('avatar-points')).toHaveTextContent('0 points')
  })
  it('switching saves the choice for that student only, and it is still there after re-opening', async () => {
    const { unmount } = render(<AvatarPicker childId="eva" childName="Eva" />)
    fireEvent.click(await screen.findByRole('radio', { name: /Bloom Girl, a realistic-style girl/ }))
    expect(await screen.findByTestId('avatar-saved')).toHaveTextContent('Bloom Girl (realistic) will sign for Eva.')
    expect(await effectiveAvatarId('eva')).toBe('bloom-girl-real')
    expect(await effectiveAvatarId('son')).toBe('bloom-boy-cartoon')
    unmount()
    render(<AvatarPicker childId="eva" childName="Eva" />)
    expect(await screen.findByRole('radio', { name: /Bloom Girl, a realistic-style girl/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: /Bloom Boy, a realistic-style boy/ })) // switch again, any time
    await screen.findByText(/Bloom Boy \(realistic\) will sign/)
    expect(await effectiveAvatarId('eva')).toBe('bloom-boy-real')
  })
  it('an extra avatar is locked until the kid has earned its points, then can be picked', async () => {
    const { unmount } = render(<AvatarPicker childId="kid" extras={[star]} />)
    expect(await screen.findByTestId('avatar-locked')).toHaveAttribute('aria-label', 'Star Kid: locked. Earn 10 points to unlock.')
    expect(screen.getAllByTestId('avatar-option')).toHaveLength(4)
    expect(screen.getByTestId('avatar-points')).toHaveTextContent('0 points · 10 more for Star Kid')
    unmount()
    await recordTracing('kid', 'word', 'cat') // 5
    await recordTracing('kid', 'word', 'dog') // 10
    render(<AvatarPicker childId="kid" extras={[star]} />)
    expect(await screen.findAllByTestId('avatar-option')).toHaveLength(5)
    expect(screen.queryByTestId('avatar-locked')).toBeNull()
    expect(screen.getByTestId('avatar-points')).toHaveTextContent('10 points')
    expect(within(screen.getAllByTestId('avatar-option')[4]).getByText('Star Kid')).toBeInTheDocument()
  })
  it('the My signer page needs a picked child; with one it shows their switcher', async () => {
    const { rerender } = render(<MemoryRouter><MyAvatar /></MemoryRouter>)
    expect(screen.getByTestId('my-avatar-nobody')).toBeInTheDocument()
    rerender(<MemoryRouter><CurrentChildContext.Provider value={{ child: child('c1', 'Leo'), setChild: () => {} }}><MyAvatar /></CurrentChildContext.Provider></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: "Leo's signer" })).toBeInTheDocument()
    expect(screen.getAllByTestId('avatar-option')).toHaveLength(4)
  })
})

describe('"Sign coming soon" shows the chosen avatar', () => {
  it('the still picture is the avatar it is given, never a video', () => {
    const { container } = render(<AvatarSoon word="apple" avatarId="bloom-girl-real" />)
    expect(screen.getByTestId('avatar-soon').getAttribute('data-avatar')).toBe('bloom-girl-real')
    expect(screen.getByTestId('avatar-soon-label')).toHaveTextContent('Sign coming soon')
    expect(container.querySelector('video')).toBeNull()
  })
})

describe('WordLoopView uses the student\'s avatar when the sign clip is missing', () => {
  const source: SignSource = { id: 'none', resolve: async () => null, list: async () => [] }

  async function run(opts: { childId?: string; child?: ChildProfile }) {
    vi.useFakeTimers()
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false }))
    let pending: (() => void) | null = null
    const speak = (_t: string, _r: number, onEnd: () => void) => { pending = onEnd }
    const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
    render(
      <MemoryRouter><CurrentChildContext.Provider value={{ child: opts.child ?? null, setChild: () => {} }}>
        <Layout nav={[]}><WordLoopView word="AB" source={source} childId={opts.childId} pauseMs={0} speak={speak} speed={1} languages={() => ['en']} announceLetters={false} /></Layout>
      </CurrentChildContext.Provider></MemoryRouter>)
    await tick(0)
    for (const l of 'AB') await act(async () => { fireEvent.click(screen.getByRole('button', { name: `trace ${l}` })); await vi.advanceTimersByTimeAsync(0) })
    for (let i = 0; i < 2; i++) await tick(LETTER_CARD_MS + 300) // the A and B letter cards (no clips)
    await act(async () => { const f = pending; pending = null; f?.(); await vi.advanceTimersByTimeAsync(0) })
    await tick(0)
    return screen.getByTestId('avatar-soon')
  }

  it('shows the cartoon boy for a student with no saved choice (the son\'s default)', async () => {
    expect((await run({ child: child('son', 'Leo') })).getAttribute('data-avatar')).toBe('bloom-boy-cartoon')
    expect(screen.getByTestId('change-avatar-link')).toHaveAttribute('href', '/my-avatar')
  })
  it('shows the avatar the student chose', async () => {
    const { setAvatarChoice } = await import('../lib/sign/avatarChoice')
    await setAvatarChoice('eva', 'bloom-girl-cartoon')
    expect((await run({ child: child('eva', 'Eva') })).getAttribute('data-avatar')).toBe('bloom-girl-cartoon')
  })
})
