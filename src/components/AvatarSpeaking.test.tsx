import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MemoryStore, setStore } from '../lib/storage/store'
import { setAvatarChoice } from '../lib/sign/avatarChoice'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { CurrentChildContext } from '../lib/profile/CurrentChild'
import type { ChildProfile } from '../lib/profile/types'
import type { SignSource } from '../lib/sign/signSource'
import { kidPitchFor, KID_PITCH_BOY, KID_PITCH_GIRL, pickVoiceFor, speakOne } from '../lib/i18n/voice'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length ? <button type="button" onClick={onComplete}>trace {letters[index]}</button> : <div>word complete</div>,
}))

const child = (id: string): ChildProfile => ({ id, parentId: 'p', name: 'Kid', sex: 'boy', createdAt: 1 })
const none: SignSource = { id: 'none', resolve: async () => null, list: async () => [] }
const spoken: string[] = []
let pendingSpeech: (() => void) | null = null
const speak = (t: string, _r: number, onEnd: () => void) => { spoken.push(t); pendingSpeech = onEnd }
const tick = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

beforeEach(() => { spoken.length = 0; pendingSpeech = null; setStore(new MemoryStore()); localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false })); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

async function traceFirstAndGetStage(word: string, c: ChildProfile | null) {
  render(
    <MemoryRouter><CurrentChildContext.Provider value={{ child: c, setChild: () => {} }}>
      <Layout nav={[]}><WordLoopView word={word} source={none} pauseMs={0} speak={speak} speed={1} languages={() => ['en']} announceLetters /></Layout>
    </CurrentChildContext.Provider></MemoryRouter>)
  await tick()
  const stage = screen.getByTestId('sign-stage')
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp('trace ' + word[0]) })); await vi.advanceTimersByTimeAsync(0) })
  await tick()
  return stage
}

describe('the avatar speaks the letter (instead of a black screen with a speaker icon)', () => {
  it('K: the cartoon boy fills the sign square with a bubble saying K, in the same spot', async () => {
    const stage = await traceFirstAndGetStage('KITE', null)
    expect(spoken[0]).toBe('K')
    const a = within(stage).getByTestId('avatar-speaking')
    expect(a.getAttribute('data-avatar')).toBe('bloom-boy-cartoon')
    expect(a.getAttribute('data-said')).toBe('K')
    expect(a).toHaveClass('is-letter')
    expect(within(stage).getByTestId('avatar-speaking-text')).toHaveTextContent('K')
    expect(stage.textContent).not.toContain('🔊')
    expect(stage.querySelector('video')).toBeNull()
  })

  it('works for every letter, not only K', async () => {
    const stage = await traceFirstAndGetStage('MOON', null)
    expect(within(stage).getByTestId('avatar-speaking').getAttribute('data-said')).toBe('M')
  })

  it("it is whichever avatar the child picked", async () => {
    await setAvatarChoice('eva', 'bloom-girl-real')
    const stage = await traceFirstAndGetStage('KITE', child('eva'))
    expect(within(stage).getByTestId('avatar-speaking').getAttribute('data-avatar')).toBe('bloom-girl-real')
  })

  it('when the speech ends the sign for that letter / the avatar stand-in comes back', async () => {
    const stage = await traceFirstAndGetStage('KITE', null)
    await act(async () => { pendingSpeech?.(); await vi.advanceTimersByTimeAsync(10000) })
    expect(within(stage).queryByTestId('avatar-speaking')).toBeNull()
  })
})

describe('child-style voice', () => {
  it('speaks at a raised pitch for the avatar (girls a bit higher than boys)', () => {
    expect(kidPitchFor('bloom-boy-cartoon')).toBe(KID_PITCH_BOY)
    expect(kidPitchFor('bloom-girl-real')).toBe(KID_PITCH_GIRL)
    expect(KID_PITCH_GIRL).toBeLessThanOrEqual(2)
    expect(KID_PITCH_BOY).toBeGreaterThan(1.3)
  })
  it('speakOne uses the pitch it is given', async () => {
    const made: { pitch: number }[] = []
    class U { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t; made.push(this) } }
    vi.stubGlobal('SpeechSynthesisUtterance', U)
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }], speak: (u: U) => { u.onend?.() }, cancel: () => {} } })
    await speakOne({ text: 'K', lang: 'en' }, { pitch: KID_PITCH_BOY })
    expect(made[0].pitch).toBe(KID_PITCH_BOY)
  })
  it('prefers a child-style English voice when the device has one', () => {
    const v = (name: string) => ({ name, lang: 'en-US', localService: true } as SpeechSynthesisVoice)
    expect(pickVoiceFor('en', [v('Samantha'), v('Young Kid Voice')])?.name).toBe('Young Kid Voice')
    expect(pickVoiceFor('en', [v('Samantha'), v('Fred')])?.name).toBe('Samantha')
  })
})

describe('the sign square is a card like the word card (no dashed frame)', () => {
  const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
  it('uses the word card gold border and radius', () => {
    expect(css).toMatch(/\.word-card \{[^}]*border: 6px solid var\(--gold\); border-radius: 22px/)
    expect(css).toMatch(/\.wordloop \.sign-stage \{[^}]*border: 6px solid var\(--gold\); border-radius: 22px/)
  })
  it('the signer edit overlay no longer draws a dashed border', () => {
    const rule = css.match(/\.sign-stage-edit \{[^}]*\}/)?.[0] ?? ''
    expect(rule).not.toMatch(/dashed/)
  })
})
