import type { Pt } from './geometry'

/**
 * Letter shapes as ordered strokes in a 100x100 box (y grows downward), drawn in school
 * stroke order and direction. Uppercase: cap height 15 to 85. Lowercase: x-height 45 to 85,
 * ascenders to 15, descenders to about 98. Edit here to match your school's handwriting program.
 *
 * Ruled handwriting lines are drawn at these y values. Letters are not moved to fit the lines.
 */
export const LETTER_LINES = { cap: 15, xHeight: 45, baseline: 85, descender: 98 } as const

type Seg = Pt[]

/** Straight line from (x1,y1) to (x2,y2). */
export function L(x1: number, y1: number, x2: number, y2: number): Seg {
  return [{ x: x1, y: y1 }, { x: x2, y: y2 }]
}

/**
 * Elliptical arc. Angles in degrees, 0 = 3 o'clock, 90 = 6 o'clock (screen coords).
 * Increasing angle = clockwise on screen; pass a1 < a0 for counter-clockwise.
 */
export function A(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): Seg {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 6))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }
  })
}

/** Joins segments into one continuous stroke. */
export function S(...segs: Seg[]): Pt[] {
  const out: Pt[] = []
  for (const s of segs) for (const p of s) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.01) out.push(p)
  }
  return out
}

const O_UP = () => S(A(50, 50, 30, 35, -90, -450))
const P_BOWL = () => S(L(28, 15, 52, 15), A(52, 33, 20, 18, -90, 90), L(52, 51, 28, 51))

export const UPPER: Record<string, Pt[][]> = {
  A: [S(L(50, 15, 22, 85)), S(L(50, 15, 78, 85)), S(L(33, 58, 67, 58))],
  B: [S(L(28, 15, 28, 85)), S(L(28, 15, 52, 15), A(52, 32.5, 17, 17.5, -90, 90), L(52, 50, 28, 50)), S(L(28, 50, 56, 50), A(56, 67.5, 18, 17.5, -90, 90), L(56, 85, 28, 85))],
  C: [S(A(52, 50, 30, 35, -40, -320))],
  D: [S(L(28, 15, 28, 85)), S(L(28, 15, 45, 15), A(45, 50, 27, 35, -90, 90), L(45, 85, 28, 85))],
  E: [S(L(30, 15, 30, 85)), S(L(30, 15, 72, 15)), S(L(30, 50, 65, 50)), S(L(30, 85, 72, 85))],
  F: [S(L(30, 15, 30, 85)), S(L(30, 15, 72, 15)), S(L(30, 50, 65, 50))],
  G: [S(A(52, 50, 30, 35, -40, -360)), S(L(62, 50, 82, 50))],
  H: [S(L(25, 15, 25, 85)), S(L(75, 15, 75, 85)), S(L(25, 50, 75, 50))],
  I: [S(L(50, 15, 50, 85)), S(L(32, 15, 68, 15)), S(L(32, 85, 68, 85))],
  J: [S(L(65, 15, 65, 65), A(45, 65, 20, 20, 0, 180))],
  K: [S(L(28, 15, 28, 85)), S(L(72, 15, 28, 55)), S(L(42, 45, 74, 85))],
  L: [S(L(30, 15, 30, 85)), S(L(30, 85, 72, 85))],
  // M: ONE continuous stroke through five corners; the first four are numbered (see POINT_LETTERS), the arrow from 4 points down to the end.
  M: [S(L(20, 85, 20, 15), L(20, 15, 50, 60), L(50, 60, 80, 15), L(80, 15, 80, 85))],
  N: [S(L(25, 15, 25, 85)), S(L(25, 15, 75, 85)), S(L(75, 85, 75, 15))],
  O: [O_UP()],
  P: [S(L(28, 15, 28, 85)), P_BOWL()],
  Q: [O_UP(), S(L(58, 65, 80, 88))],
  R: [S(L(28, 15, 28, 85)), P_BOWL(), S(L(45, 51, 74, 85))],
  S: [S(A(50, 32.5, 24, 17.5, -20, -270), A(50, 67.5, 24, 17.5, -90, 160))],
  T: [S(L(22, 15, 78, 15)), S(L(50, 15, 50, 85))],
  U: [S(L(25, 15, 25, 62), A(50, 62, 25, 23, 180, 0), L(75, 62, 75, 15))],
  V: [S(L(22, 15, 50, 85)), S(L(50, 85, 78, 15))],
  // W: ONE continuous stroke; its five corners are numbered 1-5 in drawing order (see POINT_LETTERS).
  W: [S(L(15, 15, 32, 85), L(32, 85, 50, 35), L(50, 35, 68, 85), L(68, 85, 85, 15))],
  X: [S(L(25, 15, 75, 85)), S(L(75, 15, 25, 85))],
  Y: [S(L(25, 15, 50, 50)), S(L(75, 15, 50, 50)), S(L(50, 50, 50, 85))],
  Z: [S(L(25, 15, 75, 15)), S(L(75, 15, 25, 85)), S(L(25, 85, 75, 85))],
}

const o = () => S(A(50, 65, 20, 20, -90, -450))
const bowlRight = () => S(A(50, 65, 20, 20, 180, 540))
const bowlLeft = () => S(A(50, 65, 20, 20, -10, -370))
const hump = (x0: number, x1: number) => S(A((x0 + x1) / 2, 62, (x1 - x0) / 2, 17, 180, 360), L(x1, 62, x1, 85))

export const LOWER: Record<string, Pt[][]> = {
  a: [bowlLeft(), S(L(70, 45, 70, 85))],
  b: [S(L(30, 15, 30, 85)), bowlRight()],
  c: [S(A(50, 65, 20, 20, -40, -320))],
  d: [bowlLeft(), S(L(70, 15, 70, 85))],
  e: [S(L(30, 65, 70, 65), A(50, 65, 20, 20, 0, -320))],
  f: [S(A(60, 30, 12, 15, -40, -180), L(48, 30, 48, 85)), S(L(36, 48, 64, 48))],
  g: [S(A(50, 62, 20, 17, -10, -370)), S(L(70, 45, 70, 85), A(50, 85, 20, 13, 0, 160))],
  h: [S(L(30, 15, 30, 85)), hump(30, 70)],
  i: [S(L(50, 45, 50, 85)), S(L(50, 28, 50, 32))],
  j: [S(L(55, 45, 55, 88), A(42, 88, 13, 10, 0, 160)), S(L(55, 28, 55, 32))],
  k: [S(L(30, 15, 30, 85)), S(L(68, 45, 30, 68)), S(L(42, 62, 70, 85))],
  l: [S(L(50, 15, 50, 85))],
  m: [S(L(22, 45, 22, 85)), hump(22, 50), hump(50, 78)],
  n: [S(L(30, 45, 30, 85)), hump(30, 70)],
  o: [o()],
  p: [S(L(30, 45, 30, 98)), bowlRight()],
  q: [bowlLeft(), S(L(70, 45, 70, 98))],
  r: [S(L(35, 45, 35, 85)), S(A(52, 60, 17, 15, 180, 315))],
  s: [S(A(50, 55, 15, 10, -20, -270), A(50, 75, 15, 10, -90, 160))],
  t: [S(L(48, 25, 48, 85)), S(L(34, 48, 64, 48))],
  u: [S(L(30, 45, 30, 68), A(50, 68, 20, 17, 180, 0)), S(L(70, 45, 70, 85))],
  v: [S(L(30, 45, 50, 85)), S(L(50, 85, 70, 45))],
  w: [S(L(20, 45, 35, 85), L(35, 85, 50, 55), L(50, 55, 65, 85), L(65, 85, 80, 45))],
  x: [S(L(30, 45, 70, 85)), S(L(70, 45, 30, 85))],
  y: [S(L(30, 45, 50, 75)), S(L(70, 45, 38, 98))],
  z: [S(L(30, 45, 70, 45)), S(L(70, 45, 30, 85)), S(L(30, 85, 70, 85))],
}

export function letterStrokes(ch: string): Pt[][] | null {
  return UPPER[ch] ?? LOWER[ch] ?? null
}

/**
 * Letters drawn as ONE continuous zig-zag stroke whose corners are numbered points joined by arrows.
 * `numbered` = how many corners get a number (in drawing order). Any corner after the last numbered one is just the
 * end of the line, reached by the arrow from the last number (M: 1 bottom-left, 2 top-left, 3 middle dip, 4 top-right,
 * then the arrow from 4 points down to the unnumbered bottom-right end).
 */
export const POINT_LETTERS: Record<string, { numbered: number }> = {
  W: { numbered: 5 },
  w: { numbered: 5 },
  M: { numbered: 4 },
}

/** The corners of a point letter, in drawing order (all of them, numbered or not), or null for ordinary letters. */
export function letterCorners(ch: string): Pt[] | null {
  if (!POINT_LETTERS[ch]) return null
  return letterStrokes(ch)?.[0] ?? null
}

/** How many numbers a letter shows: one per stroke, or one per numbered corner for a point letter (W = 5, M = 4, L = 2). */
export function guideNumberCount(ch: string): number {
  return POINT_LETTERS[ch]?.numbered ?? letterStrokes(ch)?.length ?? 0
}
