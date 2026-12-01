/**
 * Lay a whole word out along one continuous handwriting line.
 *
 * On a narrow phone a long word stays on that single line and the paper scrolls
 * sideways, rather than wrapping to a second ruled line (which would break the
 * cap / mid / baseline). Letter size never goes below MIN_LETTER_PX so it stays
 * kid-friendly to trace.
 */
export const MIN_LETTER_PX = 72
export const MAX_LETTER_PX = 200
export const LETTER_GAP_RATIO = 0.08
export const PAPER_PAD = 16

export function letterLayout(count: number, availWidth: number, min = MIN_LETTER_PX, max = MAX_LETTER_PX) {
  const n = Math.max(0, count)
  const gapFor = (s: number) => s * LETTER_GAP_RATIO
  const needed = (s: number) => (n === 0 ? PAPER_PAD * 2 : n * s + (n - 1) * gapFor(s) + PAPER_PAD * 2)
  let size = max
  if (n > 0 && needed(size) > availWidth) {
    size = (availWidth - PAPER_PAD * 2) / (n + (n - 1) * LETTER_GAP_RATIO)
    size = Math.max(min, Math.min(max, size))
  }
  const width = needed(size)
  return { size, gap: gapFor(size), width, pad: PAPER_PAD, scroll: width > availWidth + 0.5 }
}

/** Bounding box of letter i on the paper, in canvas pixels. */
export function letterSlot(i: number, layout: ReturnType<typeof letterLayout>) {
  const x = layout.pad + i * (layout.size + layout.gap)
  return { x, y: 0, size: layout.size }
}
