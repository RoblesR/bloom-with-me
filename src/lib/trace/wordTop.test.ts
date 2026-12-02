import { describe, expect, it } from 'vitest'
import { initialState, makeLetter, step, TOLERANCE, type TraceState } from './tracer'
import { LETTER_LINES } from './letters'
import { capSlackUnits, effectiveTolerance, letterLayout, letterSlot, pointerToLetter } from './wordLayout'

/**
 * Trace a whole letter with a finger that rides `liftPx` ABOVE the red cap line wherever the stroke touches it,
 * going through the same mapping the component uses (paper pixels -> letter space -> step()).
 */
function traceWithLift(ch: string, size: number, liftPx: number) {
  const letter = makeLetter(ch)!
  const layout = letterLayout(1, 2000, undefined, { fit: true, max: size, min: size })
  const scale = layout.size / 100
  const tol = effectiveTolerance(TOLERANCE.normal, layout.size)
  const slack = capSlackUnits(layout.size)
  const slot = letterSlot(0, layout)
  let state: TraceState = initialState()
  let topPoints = 0
  for (const path of letter.paths) {
    const n = Math.round(path.length / 1.5)
    for (let i = 0; i <= n; i++) {
      const at = path.pts.length > 1 ? sample(path.pts, i / n) : path.pts[0]
      const onTop = Math.abs(at.y - LETTER_LINES.cap) < 0.5
      if (onTop) topPoints++
      const px = slot.x + at.x * scale
      const py = slot.y + at.y * scale - (onTop ? liftPx : 0)
      const p = pointerToLetter(px, py, layout, 0, slack)
      expect(p, 'a touch on the paper above the cap must map, not be dropped').not.toBeNull()
      state = step(letter, state, p!, { tolerance: tol, snap: 0.6 }).state
    }
  }
  return { done: state.done, topPoints }
}
function sample(pts: { x: number; y: number }[], t: number) {
  let total = 0; const seg: number[] = []
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); total += d }
  let at = t * total
  for (let i = 0; i < seg.length; i++) {
    if (at <= seg[i] || i === seg.length - 1) { const f = seg[i] ? Math.min(1, at / seg[i]) : 0; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f } }
    at -= seg[i]
  }
  return pts[0]
}

describe('the top of letters like E is reachable', () => {
  for (const size of [60, 86, 140, 220]) {
    for (const ch of ['E', 'T', 'F', 'Z']) {
      it(`${ch} at ${size}px completes with the finger 9px above the cap line`, () => {
        const r = traceWithLift(ch, size, 9)
        expect(r.topPoints).toBeGreaterThan(0)
        expect(r.done).toBe(true)
      })
    }
  }
  it('a touch far above the paper headroom is still ignored', () => {
    const layout = letterLayout(1, 2000, undefined, { fit: true, max: 100, min: 100 })
    expect(pointerToLetter(50, -50, layout, 0)).toBeNull()
    expect(pointerToLetter(50, layout.padY * 0.5, layout, 0)).not.toBeNull() // inside the headroom band
  })
})
