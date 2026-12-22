import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { wordAnimationKeys } from './CelebrationAnimation'
import { MemoryStore, setStore } from '../lib/storage/store'
import { saveCardAnimation } from '../lib/board/cardMedia'
import { LETTER_CARD_MS } from '../lib/sign/steps'
import { finishLetterSign, finishWordFingerspelling } from '../test/traceLetter'
import { WORD_MISSING_HOLD_MS } from '../lib/wordloop/useWordLoop'
import { resetLanguageStore, setLanguages } from '../lib/i18n/langPrefs'
import type { SignSource } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))

const clip = (id: string, extra: Partial<SignClip> = {}): SignClip => ({ gloss: id.split(':').pop()!, videoUrl: `https://cdn.example/${id.replace(':', '-')}.mp4`, signer: 'Signer', license: 'Bloom talent release v1', source: 'test', verified: true, kind: 'fingerspell', ...extra })
/**
 * ASL: FS-A clip and the CAT word sign. LSM clips stay in the library but are not requested
 * while SIGN_LANGUAGE_FOLLOWS_SPOKEN is false, so no LSM "not yet recorded" placeholders appear.
 */
const LIB: Record<string, SignClip> = {
  'ASL:FS-A': clip('ASL:FS-A'),
  'ASL:CAT': clip('ASL:CAT', { kind: 'word' }),
  'LSM:FS-A': clip('LSM:FS-A', { signLanguage: 'LSM' }),
}
const source: SignSource = { id: 'test', resolve: async (g, sl = 'ASL') => LIB[`${sl}:${g}`] ?? null, list: async () => [] }

let spoken: string[] = []
let pending: (() => void) | null = null
const speak = (text: string, _r: number, onEnd: () => void, lang: string) => { spoken.push(`${lang}:${text}`); pending = onEnd }
const finishSpeech = async () => { await act(async () => { const f = pending; pending = null; f?.(); await vi.advanceTimersByTimeAsync(0) }) }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const badge = () => screen.getByTestId('sign-language').textContent

beforeEach(() => { vi.useFakeTimers(); spoken = []; pending = null; localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false })); sessionStorage.clear(); resetLanguageStore(); setStore(new MemoryStore()); URL.createObjectURL = vi.fn(() => 'blob:anim'); URL.revokeObjectURL = vi.fn() })
afterEach(() => { cleanup(); vi.useRealTimers() })

async function mount(word: string) {
  render(<MemoryRouter><Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={speak} speed={1} announceLetters /></Layout></MemoryRouter>)
  await tick(0)
}

describe('WordLoopView, English + Spanish', () => {
  it('CAT: letters said EN then ES while tracing; ASL fingerspell once; praise EN, ES; ASL sign once; "Cat", "Gato"', async () => {
    setLanguages(['en', 'es'])
    await mount('CAT')
    // 1. trace: each finished letter is said in English, then Spanish, before the next letter appears
    for (const [l, es] of [['C', 'ce'], ['A', 'a'], ['T', 'te']]) {
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: `trace ${l}` })); await vi.advanceTimersByTimeAsync(0) })
      expect(spoken.slice(-1)).toEqual([`en:${l}`])
      expect(screen.getByRole('button', { name: `trace ${l}` })).toBeInTheDocument() // the next letter waits for the announcement
      await finishSpeech()
      expect(spoken.slice(-1)).toEqual([`es:${es}`])
      await finishSpeech()
      await tick(0)
      // 2. that letter's ASL sign plays right after its trace (and its names) are done: C (card), A (ASL clip), T (card). No LSM.
      expect(badge()).toBe('ASL')
      if (l === 'A') {
        expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain('ASL-FS-A')
        await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
      } else expect(screen.getByRole('img', { name: `Fingerspell letter ${l}. Letter clip needed.` })).toBeInTheDocument()
      await finishLetterSign()
    }
    // Ricardo (Dec 21): once the word is spelled, the avatar fingerspells the whole word again, C-A-T, before praise
    expect(document.querySelector('.wordloop')).toHaveAttribute('data-phase', 'fingerspell')
    await finishWordFingerspelling('CAT')
    expect(spoken.slice(0, 7)).toEqual(['en:C', 'es:ce', 'en:A', 'es:a', 'en:T', 'es:te', 'en:You just spelled cat, great job!'])
    spoken = ['en:You just spelled cat, great job!']
    expect(screen.queryByText(/LSM/)).toBeNull()
    expect(spoken).toEqual(['en:You just spelled cat, great job!'])

    // 3. praise in both languages, BEFORE any word sign
    expect(screen.queryByTestId('word-clip')).toBeNull()
    await finishSpeech()
    expect(spoken).toEqual(['en:You just spelled cat, great job!', 'es:¡Acabas de deletrear gato, buen trabajo!'])
    expect(screen.queryByTestId('word-clip')).toBeNull()
    await finishSpeech()

    // 4. ASL word sign once — no LSM "not yet recorded" placeholder
    expect(badge()).toBe('ASL'); expect(screen.getByTestId('word-clip').getAttribute('src')).toContain('ASL-CAT')
    await act(async () => { fireEvent.ended(screen.getByTestId('word-clip')); await vi.advanceTimersByTimeAsync(2300) })
    expect(screen.queryByTestId('word-missing')).toBeNull()
    expect(screen.queryByText(/LSM clip not yet recorded/)).toBeNull()

    // 5. the word, English then Spanish (translated)
    expect(spoken.slice(-1)).toEqual(['en:Cat']); await finishSpeech()
    expect(spoken.slice(-1)).toEqual(['es:Gato']); await finishSpeech()
    expect(document.querySelector('.wordloop')).toHaveAttribute('data-phase', 'done')

    // then the child taps "again in Español": Spanish speech only, still ASL signs
    spoken = []
    fireEvent.click(screen.getByRole('button', { name: '↻ Español' }), { detail: 0 })
    await tick(0)
    expect(badge()).toBe('ASL')
    await tick(LETTER_CARD_MS + 300)
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
    await tick(LETTER_CARD_MS + 300)
    await finishSpeech()
    expect(screen.queryByTestId('word-missing')).toBeNull()
    await act(async () => { fireEvent.ended(screen.getByTestId('word-clip')); await vi.advanceTimersByTimeAsync(2200) })
    await finishSpeech()
    expect(spoken).toEqual(['es:¡Acabas de deletrear gato, buen trabajo!', 'es:Gato'])
    expect(screen.queryByText(/LSM/)).toBeNull()
    // the top-bar Replay says every language that's on (English, then Spanish)
    expect(screen.getByRole('button', { name: 'Replay in every language' })).toBeInTheDocument()
  })

  it('one language: letters, praise and word in that language only; signs are ASL, with no LSM placeholder', async () => {
    setLanguages(['es'])
    await mount('AT')
    for (const l of ['A', 'T']) {
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: `trace ${l}` })); await vi.advanceTimersByTimeAsync(0) }); await finishSpeech(); await tick(0)
      expect(badge()).toBe('ASL') // that letter's ASL sign right after its trace
      if (l === 'A') expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain('ASL-FS-A')
      await finishLetterSign()
    }
    await finishWordFingerspelling('AT') // the whole word is fingerspelled first
    expect(spoken).toEqual(['es:a', 'es:te', 'es:¡Muy bien, lo deletreaste, buen trabajo!'])
    await finishSpeech()
    // AT has no ASL word clip: the usual ASL "sign clip needed" state, not an LSM placeholder
    expect(screen.getByTestId('word-missing')).toHaveTextContent(/sign clip needed/i)
    expect(screen.queryByText(/LSM clip not yet recorded/)).toBeNull()
    await tick(WORD_MISSING_HOLD_MS)
    await finishSpeech()
    expect(spoken).toEqual(['es:a', 'es:te', 'es:¡Muy bien, lo deletreaste, buen trabajo!'])
    expect(screen.queryByRole('group', { name: 'Again in one language' })).toBeNull()
  })

  it('tapping the word card (celebration) says the word in English, then Spanish, the Spanish only after the English ended', async () => {
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: true }))
    setLanguages(['en', 'es'])
    await saveCardAnimation(wordAnimationKeys('CAT')[0], new Blob([new Uint8Array(50)], { type: 'image/gif' }))
    await mount('CAT')
    await act(async () => { fireEvent.click(screen.getByTestId('word-card-art')); await vi.advanceTimersByTimeAsync(0) })
    expect(spoken).toEqual(['en:CAT'])
    await finishSpeech()
    expect(spoken).toEqual(['en:CAT', 'es:Gato'])
  })

  it('one language on: tapping the word card says only that language', async () => {
    localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: true }))
    setLanguages(['es'])
    await saveCardAnimation(wordAnimationKeys('CAT')[0], new Blob([new Uint8Array(50)], { type: 'image/gif' }))
    await mount('CAT')
    await act(async () => { fireEvent.click(screen.getByTestId('word-card-art')); await vi.advanceTimersByTimeAsync(0) })
    await finishSpeech()
    expect(spoken).toEqual(['es:Gato'])
  })
})
