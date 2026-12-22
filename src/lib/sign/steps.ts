import type { PlaybackItem } from './signSource'
import type { SignClip } from './types'
import type { SignLanguageCode } from '../i18n/languages'

export type PlaybackStep =
  | { kind: 'video'; clip: SignClip; label: string }
  /** An original, verified static handshape diagram for a letter (still image, clearly labeled). */
  | { kind: 'diagram'; clip: SignClip; letter: string; label: string }
  /** A fingerspelled letter with no recorded clip: shown as a big letter card, clearly labeled. */
  | { kind: 'letter'; letter: string; label: string }
  /** No clip yet for this concept in a non-ASL sign language: an honest placeholder card. */
  | { kind: 'missing'; signLanguage: SignLanguageCode; label: string }

export const SPEEDS = [1, 0.75, 0.5] as const
export type SignSpeed = (typeof SPEEDS)[number]
export const LETTER_CARD_MS = 900

/** Flattens a sign plan into back-to-back playback steps. */
export function toSteps(items: PlaybackItem[]): PlaybackStep[] {
  return items.flatMap<PlaybackStep>((it) =>
    it.type === 'clip'
      ? [{ kind: 'video', clip: it.clip, label: it.token.gloss }]
      : it.type === 'missing'
      ? [{ kind: 'missing', signLanguage: it.signLanguage, label: it.token.gloss }]
      : it.letters.map<PlaybackStep>((l) => {
          const label = `${it.token.gloss}: ${l.letter}`
          if (!l.clip) return { kind: 'letter', letter: l.letter, label }
          return l.clip.kind === 'diagram' ? { kind: 'diagram', clip: l.clip, letter: l.letter, label } : { kind: 'video', clip: l.clip, label }
        }),
  )
}

const SPEED_KEY = 'bloom:signSpeed'
export function loadSpeed(): SignSpeed {
  const v = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(SPEED_KEY) : NaN)
  return (SPEEDS as readonly number[]).includes(v) ? (v as SignSpeed) : 0.75
}
export function saveSpeed(s: SignSpeed) { localStorage.setItem(SPEED_KEY, String(s)) }

/**
 * Medium-pace fingerspelling of the whole word after the child finishes spelling it (Ricardo, Dec 21: "not super fast, but medium").
 * The avatar letter clips are 3.0-6.0 s long (ffprobe), mostly a long hold on the finished handshape, so at the default 0.75x each
 * letter took about 4-8 s. In the end-of-word pass each letter clip is played so it lasts about FINGERSPELL_LETTER_MS (at normal
 * speed), then the finished handshape is held FINGERSPELL_GAP_MS before the next letter: about 1.3 s per letter end to end.
 */
export const FINGERSPELL_LETTER_MS = 1000
export const FINGERSPELL_GAP_MS = 300
/** Never faster than this, so a long clip (M, T, P) still shows its whole movement clearly. */
export const FINGERSPELL_MAX_RATE = 4

/** Playback rate for one letter clip of `durationSec` in the end-of-word fingerspelling pass, scaled by the chosen slow-mode speed. */
export function fingerspellLetterRate(durationSec: number, speed = 1): number {
  const slow = speed <= 0.5 ? 0.5 / 0.75 : 1 // only the parent's "slower" (0.5x) setting slows the medium pace
  if (!Number.isFinite(durationSec) || durationSec <= 0) return slow
  const natural = durationSec / (FINGERSPELL_LETTER_MS / 1000)
  // Short clips are never slowed below normal speed; long clips are capped.
  const rate = Math.min(FINGERSPELL_MAX_RATE, Math.max(1, natural))
  return rate * slow
}

/** How long one letter takes end to end in the medium-pace pass (clip + hold), for a clip of `durationSec`. */
export function fingerspellLetterSeconds(durationSec: number, speed = 1): number {
  const play = (durationSec / fingerspellLetterRate(durationSec, speed))
  const slow = speed <= 0.5 ? 0.5 / 0.75 : 1
  return play + FINGERSPELL_GAP_MS / 1000 / slow
}
