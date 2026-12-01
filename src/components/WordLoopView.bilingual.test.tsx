import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { LETTER_CARD_MS } from '../lib/sign/steps'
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
 * ASL: FS-A clip and the CAT word sign. LSM: only FS-A. No LSM:CAT, so LSM must show its own
 * "not yet recorded" card: the ASL CAT clip may never stand in for it.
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

beforeEach(() => { vi.useFakeTimers(); spoken = []; pending = null; localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false })); sessionStorage.clear(); resetLanguageStore() })
afterEach(() => { cleanup(); vi.useRealTimers() })

async function mount(word: string) {
  render(<MemoryRouter><Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={0} speak={speak} speed={1} announceLetters /></Layout></MemoryRouter>)
  await tick(0)
}

describe('WordLoopView, English + Spanish', () => {
  it('CAT: letters said EN then ES while tracing; ASL then LSM fingerspelling; praise EN, ES; ASL sign then LSM; "Cat", "Gato"', async () => {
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
    }
    expect(spoken).toEqual(['en:C', 'es:ce', 'en:A', 'es:a', 'en:T', 'es:te'])
    expect(document.querySelector('video')).toBeNull() // nothing fingerspelled while tracing
    spoken = []

    // 2. fingerspell in ASL: C (card), A (ASL clip), T (card)
    expect(badge()).toBe('ASL'); expect(screen.getByRole('img', { name: 'Fingerspell letter C. Letter clip needed.' })).toBeInTheDocument()
    await tick(LETTER_CARD_MS + 300)
    expect(badge()).toBe('ASL'); expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain('ASL-FS-A')
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
    await tick(LETTER_CARD_MS + 300) // T card
    // ... then LSM: C (LSM card, not ASL), A (LSM clip), T (LSM card)
    expect(badge()).toBe('LSM')
    expect(screen.getByRole('img', { name: /Fingerspell letter C in LSM\. LSM letter clip not yet recorded/ })).toBeInTheDocument()
    await tick(LETTER_CARD_MS + 300)
    expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain('LSM-FS-A')
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
    await tick(LETTER_CARD_MS + 300)
    expect(spoken).toEqual(['en:You just spelled cat, great job!'])

    // 3. praise in both languages, BEFORE any word sign
    expect(screen.queryByTestId('word-clip')).toBeNull()
    await finishSpeech()
    expect(spoken).toEqual(['en:You just spelled cat, great job!', 'es:¡Acabas de deletrear cat, buen trabajo!'])
    expect(screen.queryByTestId('word-clip')).toBeNull()
    await finishSpeech()

    // 4. ASL word sign, then LSM (missing: its own placeholder, never the ASL clip)
    expect(badge()).toBe('ASL'); expect(screen.getByTestId('word-clip').getAttribute('src')).toContain('ASL-CAT')
    await act(async () => { fireEvent.ended(screen.getByTestId('word-clip')); await vi.advanceTimersByTimeAsync(300) })
    expect(badge()).toBe('LSM')
    expect(screen.getByTestId('word-missing')).toHaveTextContent('LSM clip not yet recorded')
    expect(screen.queryByTestId('word-clip')).toBeNull()
    await tick(WORD_MISSING_HOLD_MS)

    // 5. the word, English then Spanish (translated)
    expect(spoken.slice(-1)).toEqual(['en:Cat']); await finishSpeech()
    expect(spoken.slice(-1)).toEqual(['es:Gato']); await finishSpeech()
    expect(document.querySelector('.wordloop')).toHaveAttribute('data-phase', 'done')

    // then the child taps "again in Español": Spanish only, LSM only
    spoken = []
    fireEvent.click(screen.getByRole('button', { name: '↻ Español' }), { detail: 0 })
    await tick(0)
    expect(badge()).toBe('LSM')
    await tick(3 * (LETTER_CARD_MS + 300))
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
    await tick(2 * (LETTER_CARD_MS + 300))
    await finishSpeech(); await tick(WORD_MISSING_HOLD_MS); await finishSpeech()
    expect(spoken).toEqual(['es:¡Acabas de deletrear cat, buen trabajo!', 'es:Gato'])
    // the top-bar Replay now follows the active language
    expect(screen.getByRole('button', { name: 'Replay in Spanish' })).toBeInTheDocument()
  })

  it('one language: letters, praise and word in that language only, signs in its sign language only', async () => {
    setLanguages(['es'])
    await mount('AT')
    for (const l of ['A', 'T']) { await act(async () => { fireEvent.click(screen.getByRole('button', { name: `trace ${l}` })); await vi.advanceTimersByTimeAsync(0) }); await finishSpeech() }
    expect(spoken).toEqual(['es:a', 'es:te'])
    expect(badge()).toBe('LSM')
    expect(screen.getByTestId('letter-clip').getAttribute('src')).toContain('LSM-FS-A')
    await act(async () => { fireEvent.ended(screen.getByTestId('letter-clip')); await vi.advanceTimersByTimeAsync(300) })
    await tick(LETTER_CARD_MS + 300)
    await finishSpeech()
    expect(screen.getByTestId('word-missing')).toHaveTextContent('LSM clip not yet recorded')
    await tick(WORD_MISSING_HOLD_MS)
    await finishSpeech()
    expect(spoken).toEqual(['es:a', 'es:te', 'es:¡Acabas de deletrear at, buen trabajo!'])
    expect(screen.queryByRole('group', { name: 'Again in one language' })).toBeNull()
  })
})
