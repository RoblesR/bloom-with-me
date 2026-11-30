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
