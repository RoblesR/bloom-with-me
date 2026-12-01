import type { ToleranceLevel } from './trace/tracer'

/** Parent settings, stored on this device. */
export interface Settings {
  traceTolerance: ToleranceLevel
  /** 0 to 1: how strongly ink snaps onto the letter's path (helps kids with motor challenges). */
  traceSnap: number
  traceCase: 'upper' | 'lower'
  /** Pause between word steps (fingerspell, praise, sign, say), in ms at normal speed. */
  stepPauseMs: number
  /** Say each letter (in each spoken language that's on) as the child finishes tracing it. */
  announceLetters: boolean
  /** Short hop on the word-card picture at the praise step. Default on. */
  celebrateAnimations: boolean
}

export const DEFAULT_SETTINGS: Settings = { traceTolerance: 'normal', traceSnap: 0.6, traceCase: 'upper', stepPauseMs: 600, announceLetters: true, celebrateAnimations: true }
const KEY = 'bloom:settings'

export function loadSettings(): Settings {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_SETTINGS }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)) }
