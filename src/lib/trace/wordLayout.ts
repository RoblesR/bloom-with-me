import { LETTER_LINES } from './letters'

/**
 * Lay a whole word out along one continuous handwriting line.
 *
 * Landscape ("fit" mode): the whole word ALWAYS fits the visible width and
 * height. Letter size is min(width-fit, height-fit, MAX); there is no sideways
 * scroll and no 72px floor (only a tiny sanity floor for absurdly long words).
 * Touches inside the writing area cannot scroll it (see InkRegion), so any
 * letter that is off-screen would be unreachable.
 *
 * Other orientations (portrait phone): letter size never goes below
 * MIN_LETTER_PX so it stays kid-friendly; a very long word then scrolls
 * sideways, and the paper is scrolled programmatically to keep the current
 * letter in view (touch cannot scroll it).
 *
 * Letters are 100x100 boxes, but glyphs only use about x 15..85. Letters are
 * spaced by a pitch smaller than the box so a long word fits at a bigger size.
 * Only the current letter is hit-tested, so overlapping boxes are harmless.
 */
export const MIN_LETTER_PX = 72
/** Absolute floor in "fit" mode; never reached by real words. */
export const FIT_FLOOR_PX = 28
export const MAX_LETTER_PX = 280
export const PAPER_PAD = 16
/** Distance between letters, as a fraction of letter size: tight (long words) to loose (short words). */
export const PITCH_TIGHT = 0.74
export const PITCH_LOOSE = 1.08
/** Visible glyph extent inside the 100-unit box, as fractions. */
export const GLYPH_LEFT = 0.08
export const GLYPH_RIGHT = 0.92
/** Paper above the 100-unit box top (cap line is at 15 units, so headroom above cap is about this + 0.15). */
export const PAPER_TOP_RATIO = 0.14
export const PAPER_TOP_MIN_PX = 10
/** Box units shown below the box top (descender reaches 98). */
export const PAPER_BOTTOM_RATIO = 1.06
/**
 * Letter-box units of slack above the cap line (cap is at 15). A finger just
 * above the top red line still counts as on the letter; stroke order is unchanged.
 */
export const CAP_HIT_SLACK = 12
/** Corridor floors in screen pixels so small (long-word) letters stay reachable. */
export const MIN_CORRIDOR_PX = 13
export const MAX_CORRIDOR_UNITS = 20

export function paperPadY(size: number): number {
  return Math.max(PAPER_TOP_MIN_PX, Math.round(size * PAPER_TOP_RATIO))
}

export function paperHeight(size: number): number {
  return paperPadY(size) + size * PAPER_BOTTOM_RATIO
}

/** Largest letter size whose paper (top padding included) fits `availHeight`. */
export function sizeForHeight(availHeight: number): number {
  let s = availHeight / (PAPER_TOP_RATIO + PAPER_BOTTOM_RATIO)
  if (s * PAPER_TOP_RATIO < PAPER_TOP_MIN_PX) s = (availHeight - PAPER_TOP_MIN_PX) / PAPER_BOTTOM_RATIO
  return s
}

/** Corridor half-width in letter units: the chosen tolerance, but never narrower than MIN_CORRIDOR_PX on screen. */
export function effectiveTolerance(tol: number, size: number): number {
  const scale = Math.max(size, 1) / 100
  return Math.min(MAX_CORRIDOR_UNITS, Math.max(tol, MIN_CORRIDOR_PX / scale))
}

/** Cap-line hit slack in letter units, widened on small letters so it is never less than ~16px. */
export function capSlackUnits(size: number): number {
  return Math.min(30, Math.max(CAP_HIT_SLACK, 16 / (Math.max(size, 1) / 100)))
}

/** If the finger is a little above the cap line, treat it as at the cap for hit testing. */
export function applyCapHitSlack(p: { x: number; y: number }, cap: number, slack = CAP_HIT_SLACK): { x: number; y: number } {
  if (p.y < cap && p.y >= cap - slack) return { x: p.x, y: cap }
  return p
}

export interface LayoutOptions {
  /** Landscape: fit the whole word in the visible area, never scroll. */
  fit?: boolean
  min?: number
  max?: number
}

export function letterLayout(count: number, availWidth: number, availHeight?: number, opts: LayoutOptions = {}) {
  const n = Math.max(0, count)
  const max = opts.max ?? MAX_LETTER_PX
  const min = opts.fit ? FIT_FLOOR_PX : (opts.min ?? MIN_LETTER_PX)
  const span = GLYPH_RIGHT - GLYPH_LEFT
  const inner = availWidth - PAPER_PAD * 2
  const widthFit = n <= 0 ? max : inner / (span + (n - 1) * PITCH_TIGHT)
  const heightFit = availHeight != null && availHeight > 0 ? sizeForHeight(availHeight) : max
  const size = Math.max(min, Math.min(max, widthFit, heightFit))
  let pitch = size * PITCH_TIGHT
  if (n > 1) pitch = Math.min(size * PITCH_LOOSE, Math.max(size * PITCH_TIGHT, (inner - span * size) / (n - 1)))
  const width = n <= 0 ? PAPER_PAD * 2 : PAPER_PAD * 2 + span * size + (n - 1) * pitch
  const padY = paperPadY(size)
  return {
    size,
    pitch,
    width,
    pad: PAPER_PAD,
    padY,
    height: padY + size * PAPER_BOTTOM_RATIO,
    scroll: width > availWidth + 0.5,
  }
}

/** Top-left of letter i's 100x100 box on the paper, in canvas pixels. */
export function letterSlot(i: number, layout: ReturnType<typeof letterLayout>) {
  const x = layout.pad - GLYPH_LEFT * layout.size + i * layout.pitch
  return { x, y: layout.padY, size: layout.size }
}

/**
 * Map a point on the paper (canvas pixels) into letter i's 100x100 space, or null if it is off the paper.
 * Everything on the paper counts, including the headroom above the cap line; step() decides what is on the
 * letter, and the cap slack lets a touch just above the red top line reach the top of letters like E.
 */
export function pointerToLetter(x: number, y: number, layout: ReturnType<typeof letterLayout>, index: number, slack = CAP_HIT_SLACK) {
  const slot = letterSlot(index, layout)
  const lx = ((x - slot.x) / layout.size) * 100
  const ly = ((y - slot.y) / layout.size) * 100
  const topUnits = -(layout.padY / layout.size) * 100
  if (lx < -12 || lx > 112 || ly < topUnits - 4 || ly > 112) return null
  return applyCapHitSlack({ x: lx, y: ly }, LETTER_LINES.cap, slack)
}
