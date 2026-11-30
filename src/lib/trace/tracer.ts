import { pointAt, project, toPath, type Path, type Pt } from './geometry'
import { letterStrokes } from './letters'

/** Corridor half-widths in letter units (box is 100x100). Parents pick one in Settings. */
export const TOLERANCE = { tight: 7, normal: 11, gentle: 16 } as const
export type ToleranceLevel = keyof typeof TOLERANCE

export interface TraceOptions {
  /** Corridor half-width: how far from the stroke centerline a finger may be. */
  tolerance: number
  /** 0 = ink exactly where the finger is, 1 = ink snapped onto the stroke centerline. */
  snap: number
}

export interface TraceState {
  /** Index of the stroke being traced now. */
  stroke: number
  /** Arc length covered along the current stroke. */
  progress: number
  done: boolean
}

export interface Letter { char: string; paths: Path[] }

export function makeLetter(ch: string): Letter | null {
  const strokes = letterStrokes(ch)
  return strokes ? { char: ch, paths: strokes.map((s) => toPath(s)) } : null
}

export const initialState = (): TraceState => ({ stroke: 0, progress: 0, done: false })

/** Is p inside the letter's tolerance corridor (any stroke)? Ink is drawn only here. */
export function inCorridor(letter: Letter, p: Pt, tolerance: number): boolean {
  return letter.paths.some((path) => (project(p, path)?.dist ?? Infinity) <= tolerance)
}

/** Nearest centerline point across all strokes (for snapping ink). */
export function nearestOnLetter(letter: Letter, p: Pt): Pt {
  let best: { dist: number; point: Pt } | null = null
  for (const path of letter.paths) {
    const pr = project(p, path)
    if (pr && (!best || pr.dist < best.dist)) best = pr
  }
  return best?.point ?? p
}

export interface StepResult {
  state: TraceState
  /** Where to draw ink, or null if the point is off the letter and must be ignored. */
  ink: Pt | null
  /** True if this point moved progress forward. */
  advanced: boolean
  /** True if this point finished a stroke. */
  strokeCompleted: boolean
}

/**
 * Feeds one pointer point. Progress only moves forward along the CURRENT stroke, from its
 * start dot, in its direction, and can't jump more than about one corridor-width ahead.
 * Off-letter points draw nothing and change nothing.
 */
export function step(letter: Letter, state: TraceState, p: Pt, opts: TraceOptions): StepResult {
  const inside = inCorridor(letter, p, opts.tolerance)
  const ink = inside ? lerp(p, nearestOnLetter(letter, p), opts.snap) : null
  if (state.done || !inside) return { state, ink, advanced: false, strokeCompleted: false }

  const path = letter.paths[state.stroke]
  // A stroke must begin at its start dot; after that the finger may lead by about one corridor width.
  const maxJump = state.progress === 0 ? opts.tolerance : opts.tolerance * 1.6
  const pr = project(p, path, Math.max(0, state.progress - opts.tolerance), state.progress + maxJump)
  if (!pr || pr.dist > opts.tolerance || pr.s <= state.progress) return { state, ink, advanced: false, strokeCompleted: false }

  let next: TraceState = { ...state, progress: pr.s }
  let strokeCompleted = false
  const endSlack = Math.min(opts.tolerance * 0.6, path.length * 0.15)
  if (next.progress >= path.length - endSlack) {
    strokeCompleted = true
    next = state.stroke + 1 >= letter.paths.length ? { stroke: state.stroke, progress: path.length, done: true } : { stroke: state.stroke + 1, progress: 0, done: false }
  }
  return { state: next, ink, advanced: true, strokeCompleted }
}

/** Fraction of the whole letter covered, 0 to 1. */
export function letterProgress(letter: Letter, state: TraceState): number {
  const total = letter.paths.reduce((a, p) => a + p.length, 0)
  if (state.done) return 1
  const before = letter.paths.slice(0, state.stroke).reduce((a, p) => a + p.length, 0)
  return (before + state.progress) / total
}

/** Start dot and initial direction (unit vector) for a stroke, used for the start dot + arrow guide. */
export function strokeGuide(path: Path): { start: Pt; dir: Pt } {
  const a = path.pts[0]
  const b = pointAt(path, Math.min(path.length, 8))
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { start: a, dir: { x: (b.x - a.x) / d, y: (b.y - a.y) / d } }
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  const k = Math.max(0, Math.min(1, t))
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}
