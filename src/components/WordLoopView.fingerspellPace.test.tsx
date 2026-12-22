import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { WordLoopView } from './WordLoopView'
import { Layout } from './Layout'
import { FINGERSPELL_GAP_MS, FINGERSPELL_LETTER_MS, fingerspellLetterRate, fingerspellLetterSeconds } from '../lib/sign/steps'
import type { SignSource } from '../lib/sign/signSource'
import type { SignClip } from '../lib/sign/types'
import { traceLetter, finishLetterSign } from '../test/traceLetter'

vi.mock('./WordTraceLine', () => ({
  WordTraceLine: ({ letters, index, onComplete }: { letters: string[]; index: number; onComplete: () => void }) =>
    index < letters.length
      ? <button type="button" onClick={onComplete}>trace {letters[index]}</button>
      : <div data-testid="word-trace-done">word complete</div>,
}))

const clip = (gloss: string, extra: Partial<SignClip> = {}): SignClip => ({ gloss, videoUrl: `https://cdn.example/${gloss}.mp4`, signer: 'Bloom Boy', license: 'Bloom', source: 'test', verified: true, kind: 'fingerspell', ...extra })
const source: SignSource = {
  id: 'test',
  resolve: async (g) => (['FS-Y', 'FS-E', 'FS-S'].includes(g) ? clip(g) : null),
  list: async () => [],
}
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const phase = () => document.querySelector('.wordloop')?.getAttribute('data-phase')
const current = () => document.querySelector('.word-progress [aria-current="true"]')?.textContent ?? null
const letterVideo = () => screen.queryByTestId('letter-clip') as HTMLVideoElement | null

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); localStorage.setItem('bloom:settings', JSON.stringify({ celebrateAnimations: false })) })
afterEach(() => { cleanup(); vi.useRealTimers() })

async function mount(word: string, speed?: number) {
  render(<MemoryRouter><Layout nav={[]}><WordLoopView word={word} source={source} pauseMs={600} speak={() => {}} speed={speed ?? 1} languages={() => ['en']} announceLetters={false} /></Layout></MemoryRouter>)
  await tick(0)
}

/** Real avatar letter clip lengths (ffprobe), seconds. */
const CLIP_SEC: Record<string, number> = { Y: 3.625, E: 3.041667, S: 3.041667, M: 6.041667, P: 5.041667 }

async function playLetterClip(letter: string) {
  const v = letterVideo()!
  expect(v.getAttribute('src')).toContain(`FS-${letter}`)
  Object.defineProperty(v, 'duration', { value: CLIP_SEC[letter], configurable: true })
  await act(async () => { fireEvent.loadedMetadata(v); await vi.advanceTimersByTimeAsync(0) })
  return v
}

describe('medium-pace avatar fingerspelling after the word is spelled', () => {
  it('the pace maths: avatar clips of 3.0-3.6 s play in about 1 s, plus a 300 ms hold, about 1.3 s per letter', () => {
    expect(FINGERSPELL_LETTER_MS).toBe(1000)
    expect(FINGERSPELL_GAP_MS).toBe(300)
    for (const d of [3.041667, 3.625]) {
      const per = fingerspellLetterSeconds(d, 0.75) // default sign speed
      expect(per).toBeGreaterThanOrEqual(1.0)
      expect(per).toBeLessThanOrEqual(1.4)
      expect(fingerspellLetterSeconds(d, 1)).toBeCloseTo(per, 5)
    }
    // long clips (M, T, P) are capped at 4x so their movement stays readable
    expect(fingerspellLetterRate(6.041667, 1)).toBe(4)
    // the parent's "slower" setting still slows the medium pace
    expect(fingerspellLetterRate(3.041667, 0.5)).toBeLessThan(fingerspellLetterRate(3.041667, 0.75))
    // short clips are never slowed below normal
    expect(fingerspellLetterRate(0.8, 1)).toBe(1)
  })

  it('YES: once the child finishes spelling, the avatar fingerspells Y, E, S in order at the medium pace, then praise', async () => {
    await mount('YES')
    for (const l of ['Y', 'E', 'S']) {
      await traceLetter(l, { finishSign: false }) // that letter's own sign plays right after its trace, at the chosen speed
      const v = letterVideo()!
      expect(v.getAttribute('src')).toContain(`FS-${l}`)
      Object.defineProperty(v, 'duration', { value: CLIP_SEC[l], configurable: true })
      await act(async () => { fireEvent.loadedMetadata(v) })
      expect(v.playbackRate).toBe(1) // per-letter signs while tracing are unchanged (speed 1 here)
      await finishLetterSign()
    }
    // the whole word is fingerspelled again, first letter to last
    const seen: string[] = []
    for (const l of ['Y', 'E', 'S']) {
      expect(phase()).toBe('fingerspell')
      expect(current()).toBe(l) // active letter highlighted
      const v = await playLetterClip(l)
      const rate = v.playbackRate
      expect(rate).toBeCloseTo(CLIP_SEC[l] / 1.0, 2) // the clip itself lasts about 1 s
      expect(CLIP_SEC[l] / rate + FINGERSPELL_GAP_MS / 1000).toBeLessThanOrEqual(1.4)
      seen.push(l)
      await act(async () => { fireEvent.ended(v); await vi.advanceTimersByTimeAsync(0) })
      if (l !== 'S') {
        await tick(FINGERSPELL_GAP_MS - 50)
        expect(current()).toBe(l) // the finished handshape is held briefly before the next letter
        await tick(100)
      }
    }
    expect(seen).toEqual(['Y', 'E', 'S'])
    await tick(700)
    expect(phase()).toBe('praise')
  })

  it('default sign speed (0.75x) still gets the medium pace, and "Watch the sign again" replays it the same way', async () => {
    localStorage.setItem('bloom:signSpeed', '0.75'); await mount('YES', 0.75)
    for (const l of ['Y', 'E', 'S']) await traceLetter(l)
    expect(phase()).toBe('fingerspell')
    const v = await playLetterClip('Y')
    expect(CLIP_SEC.Y / v.playbackRate).toBeCloseTo(1.0, 2)
    for (const l of ['Y', 'E', 'S']) {
      expect(current()).toBe(l)
      const lv = await playLetterClip(l)
      await act(async () => { fireEvent.ended(lv); await vi.advanceTimersByTimeAsync(0) })
      await tick(FINGERSPELL_GAP_MS + 20)
    }
    await tick(1500)
    // finish praise and the rest, then replay: the whole word is fingerspelled again at the same medium pace
    for (let i = 0; i < 60 && phase() !== 'done'; i++) await tick(250)
    expect(phase()).toBe('done')
    fireEvent.click(screen.getByRole('button', { name: /watch the sign again/i }), { detail: 0 })
    await tick(0)
    expect(phase()).toBe('fingerspell')
    for (const l of ['Y', 'E', 'S']) {
      expect(current()).toBe(l)
      const lv = await playLetterClip(l)
      expect(CLIP_SEC[l] / lv.playbackRate).toBeCloseTo(1.0, 2)
      await act(async () => { fireEvent.ended(lv); await vi.advanceTimersByTimeAsync(0) })
      await tick(FINGERSPELL_GAP_MS + 20)
    }
  })
})
