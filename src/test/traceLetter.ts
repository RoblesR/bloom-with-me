import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { LETTER_CARD_MS } from '../lib/sign/steps'

/**
 * Test helper: the child finishes tracing letter `l`, then that letter's sign plays as the response (a clip until it ends,
 * or a letter card for LETTER_CARD_MS). Waits for the sign to finish so the next letter can be traced.
 */
export async function traceLetter(l: string, opts: { finishSign?: boolean } = {}) {
  const btn = screen.queryByRole('button', { name: `trace ${l}` })
  if (!btn) return false
  await act(async () => { fireEvent.click(btn); await vi.advanceTimersByTimeAsync(0) })
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  if (opts.finishSign === false) return true
  await finishLetterSign()
  return true
}

/** Let the letter sign now in the sign panel finish (end its clip, or wait out a letter card), plus the short beats after it. */
export async function finishLetterSign(holdToo = false) {
  const v = document.querySelector('[data-testid="sign-stage"] video[data-testid="letter-clip"]')
  if (v) await act(async () => { fireEvent.ended(v); await vi.advanceTimersByTimeAsync(0) })
  // a letter card lasts LETTER_CARD_MS (twice as long at 0.5x); then the short beat before the next letter
  await act(async () => { await vi.advanceTimersByTimeAsync(2 * LETTER_CARD_MS + 800) })
  if (holdToo) await act(async () => { await vi.advanceTimersByTimeAsync(4000) }) // the 3 s hold before the next letter (when on)
}

/** Trace every letter of `word`, letting each letter's sign finish before the next. */
export async function traceWordLetters(word: string) {
  for (const l of word.replace(/[^A-Za-z]/g, '').toUpperCase()) await traceLetter(l)
}

/**
 * After the whole word is traced (and the last letter's own sign finished), the avatar fingerspells the whole word again,
 * first letter to last, at the medium pace. Let that pass finish, so praise follows. Stops as soon as fingerspelling is over,
 * so the praise that follows is not run past.
 */
export async function finishWordFingerspelling(word: string) {
  const phase = () => document.querySelector('.wordloop')?.getAttribute('data-phase')
  for (let n = 0; n < word.replace(/[^A-Za-z]/g, '').length + 2 && phase() === 'fingerspell'; n++) {
    const v = document.querySelector('[data-testid="sign-stage"] video[data-testid="letter-clip"]')
    if (v) await act(async () => { fireEvent.ended(v); await vi.advanceTimersByTimeAsync(0) })
    for (let t = 0; t < 40 && phase() === 'fingerspell' && document.querySelector('[data-testid="sign-stage"] video[data-testid="letter-clip"]') === v; t++) {
      if (v && document.querySelector('[data-testid="sign-stage"] video[data-testid="letter-clip"]')) break
      await act(async () => { await vi.advanceTimersByTimeAsync(100) })
      if (v) break
    }
    if (v) await act(async () => { await vi.advanceTimersByTimeAsync(450) }) // the medium-pace hold before the next letter
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
}
