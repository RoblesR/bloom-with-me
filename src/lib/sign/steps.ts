import type { PlaybackItem } from './signSource'
import type { SignClip } from './types'

export type PlaybackStep =
  | { kind: 'video'; clip: SignClip; label: string }
  /** A fingerspelled letter with no recorded clip: shown as a big letter card, clearly labeled. */
  | { kind: 'letter'; letter: string; label: string }

export const SPEEDS = [1, 0.75, 0.5] as const
export type SignSpeed = (typeof SPEEDS)[number]
export const LETTER_CARD_MS = 900

/** Flattens a sign plan into back-to-back playback steps. */
export function toSteps(items: PlaybackItem[]): PlaybackStep[] {
  return items.flatMap<PlaybackStep>((it) =>
    it.type === 'clip'
      ? [{ kind: 'video', clip: it.clip, label: it.token.gloss }]
      : it.letters.map((l) => (l.clip ? { kind: 'video', clip: l.clip, label: `${it.token.gloss}: ${l.letter}` } : { kind: 'letter', letter: l.letter, label: `${it.token.gloss}: ${l.letter}` })),
  )
}

const SPEED_KEY = 'bloom:signSpeed'
export function loadSpeed(): SignSpeed {
  const v = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(SPEED_KEY) : NaN)
  return (SPEEDS as readonly number[]).includes(v) ? (v as SignSpeed) : 0.75
}
export function saveSpeed(s: SignSpeed) { localStorage.setItem(SPEED_KEY, String(s)) }
