import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FlipCard } from './FlipCard'
import { MemoryStore, setStore } from '../lib/storage/store'
import { tokenizeDefinition, wordIndexAtChar } from '../lib/cards/definitionSpeech'

type U = { text: string; rate: number; lang: string; onstart?: () => void; onboundary?: (e: { name?: string; charIndex: number }) => void; onend?: () => void; onerror?: (e?: unknown) => void }
let spoken: U[] = []
let cancels = 0
function installSpeech() {
  spoken = []; cancels = 0
  class SU { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; constructor(t: string) { this.text = t } }
  vi.stubGlobal('SpeechSynthesisUtterance', SU)
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }],
    speak: (u: U) => { spoken.push(u) }, cancel: () => { cancels++ }, addEventListener() {}, removeEventListener() {},
  } })
}
const APPLE_DEF = 'A round fruit that is red or green and grows on trees. You can eat it raw or cooked.'
const flipBtn = () => screen.getByRole('button', { name: 'Flip the apple card' })
const settle = () => act(() => { vi.advanceTimersByTime(200) })

beforeEach(() => { setStore(new MemoryStore()); vi.useFakeTimers(); installSpeech() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); delete (window as unknown as Record<string, unknown>).speechSynthesis })

describe('flip back reads the definition aloud', () => {
  it('flipping to the back speaks the definition in English at the kid rate', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    expect(spoken.length).toBe(0)
    fireEvent.click(flipBtn())
    settle()
    expect(spoken.map((u) => u.text)).toEqual([APPLE_DEF])
    expect(spoken[0].rate).toBe(0.62)
    expect(spoken[0].lang).toMatch(/^en/)
  })
  it('tapping "🔊 Hear it" speaks the definition again without unflipping the card', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(flipBtn())
    settle()
    const hear = screen.getByTestId('flip-hear')
    expect(hear).toHaveTextContent('🔊 Hear it')
    fireEvent.click(hear)
    expect(spoken.length).toBe(2)
    expect(spoken[1].text).toBe(APPLE_DEF)
    expect(screen.getByTestId('flip-card')).toHaveAttribute('data-flipped', 'true')
  })
  it('flipping back to the front does not speak the definition again, and stops the reading', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(flipBtn())
    settle()
    const before = cancels
    fireEvent.click(flipBtn())
    settle()
    expect(spoken.length).toBe(1)
    expect(cancels).toBeGreaterThan(before)
    expect(screen.getByTestId('flip-card')).toHaveAttribute('data-flipped', 'false')
  })
  it('works without speech support (jsdom): flipping never throws', () => {
    vi.unstubAllGlobals(); delete (window as unknown as Record<string, unknown>).speechSynthesis
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(flipBtn())
    settle()
    fireEvent.click(screen.getByTestId('flip-hear'))
    expect(screen.getByTestId('flip-card')).toHaveAttribute('data-flipped', 'true')
  })
})

describe('word-by-word highlight while the definition is read', () => {
  const lit = () => screen.getAllByTestId('flip-word').filter((e) => e.classList.contains('is-spoken')).map((e) => e.textContent)
  it('renders each word as its own span and keeps the definition text exactly', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    const words = screen.getAllByTestId('flip-word').map((e) => e.textContent)
    expect(words.slice(0, 5)).toEqual(['A', 'round', 'fruit', 'that', 'is'])
    expect(document.querySelector('.flip-definition')?.textContent).toBe(APPLE_DEF)
  })
  it('lights up the word named by each boundary event, and clears when speech ends', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(flipBtn())
    settle()
    const u = spoken[0]
    act(() => { u.onboundary?.({ name: 'word', charIndex: 0 }) })
    expect(lit()).toEqual(['A'])
    act(() => { u.onboundary?.({ name: 'word', charIndex: APPLE_DEF.indexOf('fruit') }) })
    expect(lit()).toEqual(['fruit'])
    act(() => { u.onend?.() })
    expect(lit()).toEqual([])
  })
  it('phones with no boundary events: a fallback timer steps through the words, and clears on flip back', () => {
    render(<FlipCard text="APPLE"><p>front</p></FlipCard>)
    fireEvent.click(flipBtn())
    settle()
    act(() => { spoken[0].onstart?.() })
    act(() => { vi.advanceTimersByTime(400) })
    expect(lit()).toEqual(['A'])
    act(() => { vi.advanceTimersByTime(400) })
    expect(lit()).toEqual(['round'])
    fireEvent.click(flipBtn())
    expect(lit()).toEqual([])
  })
  it('tokenizer and char mapping', () => {
    const toks = tokenizeDefinition('“Hi,” said Jo.')
    expect(toks.map((t) => t.text).join('')).toBe('“Hi,” said Jo.')
    expect(wordIndexAtChar(toks, '“Hi,” said Jo.'.indexOf('said'))).toBe(1)
  })
})

describe('ELEPHANT card back reads its definition aloud', () => {
  const ELEPHANT_DEF = 'A big gray animal with huge ears and a long trunk.'
  const litE = () => screen.getAllByTestId('flip-word').filter((e) => e.classList.contains('is-spoken')).map((e) => e.textContent)
  it('flipping ELEPHANT speaks its kid-friendly definition and highlights each word in turn', () => {
    render(<FlipCard text="ELEPHANT"><p>front</p></FlipCard>)
    expect(spoken.length).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Flip the elephant card' }))
    settle()
    expect(spoken.map((u) => u.text)).toEqual([ELEPHANT_DEF])
    expect(spoken[0].lang).toMatch(/^en/)
    expect(screen.getAllByTestId('flip-word').map((e) => e.textContent)).toEqual(['A', 'big', 'gray', 'animal', 'with', 'huge', 'ears', 'and', 'a', 'long', 'trunk.'])
    const u = spoken[0]
    for (const w of ['A', 'big', 'gray', 'animal', 'trunk.']) {
      act(() => { u.onboundary?.({ name: 'word', charIndex: ELEPHANT_DEF.indexOf(w === 'A' ? 'A ' : ' ' + w) + (w === 'A' ? 0 : 1) }) })
      expect(litE()).toEqual([w])
    }
    act(() => { u.onend?.() })
    expect(litE()).toEqual([])
  })
})

describe('CAT card back reads its definition aloud', () => {
  const CAT_DEF = 'A furry pet that purrs and says meow.'
  it('flipping CAT speaks its kid-friendly definition and highlights each word in turn', () => {
    render(<FlipCard text="CAT"><p>front</p></FlipCard>)
    fireEvent.click(screen.getByRole('button', { name: 'Flip the cat card' }))
    settle()
    expect(spoken.map((u) => u.text)).toEqual([CAT_DEF])
    expect(screen.getAllByTestId('flip-word').map((e) => e.textContent)).toEqual(['A', 'furry', 'pet', 'that', 'purrs', 'and', 'says', 'meow.'])
    const u = spoken[0]
    act(() => { u.onboundary?.({ name: 'word', charIndex: CAT_DEF.indexOf(' purrs') + 1 }) })
    expect(screen.getAllByTestId('flip-word').filter((e) => e.classList.contains('is-spoken')).map((e) => e.textContent)).toEqual(['purrs'])
    act(() => { u.onend?.() })
  })
})
