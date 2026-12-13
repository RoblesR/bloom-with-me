import type { GuideArrow, Guide } from './tracer'

/** Colors used by the guide (the same palette as the tracing canvases). */
export const GUIDE_COLORS = { forest: '#1E4A32', gold: '#C8922A', white: '#FFFDF8' }

/**
 * Arrow size, in canvas pixels. The start arrows used to have a 12-14 px shaft and a 9-10 px head, which was hard to see on a phone;
 * these are about twice as long with a larger head. (Still short enough not to cover the letter.)
 */
export const ARROW = {
  /** shaft length of a start arrow (after the gap past the dot) */
  shaft: 26,
  /** arrow head length and half-width */
  head: 13, headHalf: 8.5,
  lineWidth: 5,
  /** longest arrow drawn between two numbered points of W / M */
  segmentMax: 44,
} as const

export interface GuideStyle {
  /** radius of the current dot and of the other dots */
  dot: number; small: number
  /** font px for the number on the current / other dots */
  font: number; smallFont: number
}

function head(ctx: CanvasRenderingContext2D, tx: number, ty: number, dx: number, dy: number) {
  const nx = -dy, ny = dx
  ctx.beginPath(); ctx.moveTo(tx, ty)
  ctx.lineTo(tx - dx * ARROW.head + nx * ARROW.headHalf, ty - dy * ARROW.head + ny * ARROW.headHalf)
  ctx.lineTo(tx - dx * ARROW.head - nx * ARROW.headHalf, ty - dy * ARROW.head - ny * ARROW.headHalf)
  ctx.closePath(); ctx.fillStyle = GUIDE_COLORS.forest; ctx.fill()
}

function arrow(ctx: CanvasRenderingContext2D, a: GuideArrow, sc: number, dotR: number) {
  const x = a.at.x * sc, y = a.at.y * sc
  ctx.strokeStyle = GUIDE_COLORS.forest; ctx.lineWidth = ARROW.lineWidth; ctx.lineCap = 'round'
  if (a.kind === 'start') {
    const gap = dotR + 6
    const sx = x + a.dir.x * gap, sy = y + a.dir.y * gap
    const tx = x + a.dir.x * (gap + ARROW.shaft), ty = y + a.dir.y * (gap + ARROW.shaft)
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke()
    head(ctx, tx, ty, a.dir.x, a.dir.y)
    return
  }
  // between two numbered points: centered on the part of the line still ahead, never longer than half of it
  const len = Math.max(ARROW.head * 1.6, Math.min(ARROW.segmentMax, a.span * sc * 0.5))
  const sx = x - a.dir.x * len / 2, sy = y - a.dir.y * len / 2
  const tx = x + a.dir.x * len / 2, ty = y + a.dir.y * len / 2
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx - a.dir.x * ARROW.head * 0.6, ty - a.dir.y * ARROW.head * 0.6); ctx.stroke()
  head(ctx, tx, ty, a.dir.x, a.dir.y)
}

/** Draws the numbered dots (current one yellow and on top) and the direction arrows. `sc` = canvas px per letter unit. */
export function drawGuide(ctx: CanvasRenderingContext2D, g: Guide, sc: number, st: GuideStyle) {
  ;[...g.dots].reverse().forEach((d) => {
    const x = d.pt.x * sc, y = d.pt.y * sc
    ctx.fillStyle = d.current ? GUIDE_COLORS.gold : GUIDE_COLORS.white
    ctx.strokeStyle = GUIDE_COLORS.forest; ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(x, y, d.current ? st.dot : st.small, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.fillStyle = GUIDE_COLORS.forest; ctx.font = `800 ${d.current ? st.font : st.smallFont}px Nunito, system-ui, sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(d.n), x, y + 1)
  })
  g.arrows.forEach((a) => arrow(ctx, a, sc, st.dot))
}
