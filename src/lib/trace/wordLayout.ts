/**
 * Lay a whole word out along one continuous handwriting line.
 *
 * On a narrow phone a long word stays on that single line and the paper scrolls
 * sideways, rather than wrapping to a second ruled line (which would break the
 * cap / mid / baseline). Letter size never goes below MIN_LETTER_PX so it stays
 * kid-friendly to trace.
 *
 * Extra vertical padding above the cap line (and below the descender) gives
 * fingers room to land near the top of letters like E. Letter size also
 * respects available height so the paper can grow in a tall landscape area.
 */
export const MIN_LETTER_PX = 72
export const MAX_LETTER_PX = 280
export const LETTER_GAP_RATIO = 0.08
export const PAPER_PAD = 16
/** Extra paper above and below the 100-unit letter box, as a fraction of letter size. */
export const PAPER_Y_PAD_RATIO = 0.22
export const PAPER_Y_PAD_MIN = 20
/**
 * Letter-box units of slack above the cap line (cap is at 15). A finger just
 * above the top red line still counts as on the letter; stroke order is unchanged.
 */
export const CAP_HIT_SLACK = 12

export function paperPadY(size: number): number {
  return Math.max(PAPER_Y_PAD_MIN, Math.round(size * PAPER_Y_PAD_RATIO))
}

export function paperHeight(size: number): number {
  return size + 2 * paperPadY(size)
}

/** If the finger is a little above the cap line, treat it as at the cap for hit testing. */
export function applyCapHitSlack(p: { x: number; y: number }, cap: number, slack = CAP_HIT_SLACK): { x: number; y: number } {
  if (p.y < cap && p.y >= cap - slack) return { x: p.x, y: cap }
  return p
}

function maxSizeForHeight(availHeight: number, min: number, max: number): number {
  if (!(availHeight > 0)) return max
  // When pad is ratio-based: size * (1 + 2 * RATIO) <= H.
  let size = availHeight / (1 + 2 * PAPER_Y_PAD_RATIO)
  if (size * PAPER_Y_PAD_RATIO < PAPER_Y_PAD_MIN) size = availHeight - 2 * PAPER_Y_PAD_MIN
  return Math.max(min, Math.min(max, size))
}

export function letterLayout(count: number, availWidth: number, availHeight?: number, min = MIN_LETTER_PX, max = MAX_LETTER_PX) {
  const n = Math.max(0, count)
  const gapFor = (s: number) => s * LETTER_GAP_RATIO
  const needed = (s: number) => (n === 0 ? PAPER_PAD * 2 : n * s + (n - 1) * gapFor(s) + PAPER_PAD * 2)
  let size = max
  if (n > 0 && needed(size) > availWidth) {
    size = (availWidth - PAPER_PAD * 2) / (n + (n - 1) * LETTER_GAP_RATIO)
    size = Math.max(min, Math.min(max, size))
  }
  if (availHeight != null) size = Math.min(size, maxSizeForHeight(availHeight, min, max))
  const padY = paperPadY(size)
  const width = needed(size)
  return {
    size,
    gap: gapFor(size),
    width,
    pad: PAPER_PAD,
    padY,
    height: size + 2 * padY,
    scroll: width > availWidth + 0.5,
  }
}

/** Bounding box of letter i on the paper, in canvas pixels. */
export function letterSlot(i: number, layout: ReturnType<typeof letterLayout>) {
  const x = layout.pad + i * (layout.size + layout.gap)
  return { x, y: layout.padY, size: layout.size }
}
