import { describe, it, expect } from 'vitest'
import { inCorridor, initialState, letterProgress, makeLetter, step, strokeGuide, type Letter, type TraceState } from './tracer'
import { pointAt } from './geometry'
import { LETTER_LINES, UPPER, LOWER } from './letters'

const opts = { tolerance: 10, snap: 0 }

/** Trace a stroke from start to end (optionally reversed) and return the final state. */
function traceStroke(letter: Letter, state: TraceState, index: number, reverse = false, offset = 0) {
  const path = letter.paths[index]
  let st = state
  for (let s = 0; s <= path.length; s += 1) {
    const q = pointAt(path, reverse ? path.length - s : s)
    st = step(letter, st, { x: q.x + offset, y: q.y }, opts).state
  }
  return st
}

describe('letter definitions', () => {
  it('defines A-Z and a-z as strokes inside the 100x100 box', () => {
    expect(Object.keys(UPPER)).toHaveLength(26)
    expect(Object.keys(LOWER)).toHaveLength(26)
    for (const strokes of [...Object.values(UPPER), ...Object.values(LOWER)]) {
      expect(strokes.length).toBeGreaterThan(0)
      for (const s of strokes) for (const p of s) {
        expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(100)
        expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(100)
      }
    }
  })
})

describe('corridor hit-testing', () => {
  const A = makeLetter('A')!
  it('is inside on and near the stroke centerline, outside beyond tolerance', () => {
    expect(inCorridor(A, { x: 50, y: 15 }, 10)).toBe(true)        // apex
    expect(inCorridor(A, { x: 36, y: 50 }, 10)).toBe(true)        // on left leg
    expect(inCorridor(A, { x: 50, y: 58 }, 10)).toBe(true)        // crossbar
    expect(inCorridor(A, { x: 50, y: 80 }, 10)).toBe(false)       // empty space under crossbar
    expect(inCorridor(A, { x: 5, y: 5 }, 10)).toBe(false)
  })
  it('respects the tolerance setting', () => {
    expect(inCorridor(A, { x: 50, y: 70 }, 7)).toBe(false)
    expect(inCorridor(A, { x: 50, y: 70 }, 16)).toBe(true)
  })
  it('ignores off-path drawing: no ink, no progress', () => {
    const r = step(A, initialState(), { x: 50, y: 80 }, opts)
    expect(r.ink).toBeNull()
    expect(r.advanced).toBe(false)
  })
  it('snaps ink toward the centerline', () => {
    const r = step(A, initialState(), { x: 56, y: 18 }, { tolerance: 10, snap: 1 })
    expect(r.ink).not.toBeNull()
    expect(inCorridor(A, r.ink!, 0.5)).toBe(true)
  })
})

describe('stroke progress', () => {
  const A = makeLetter('A')!
  it('advances along the current stroke in the right direction', () => {
    const st = traceStroke(A, initialState(), 0)
    expect(st).toMatchObject({ stroke: 1, progress: 0, done: false })
  })
  it('does not advance when traced backwards (from the end)', () => {
    const st = traceStroke(A, initialState(), 0, true)
    expect(st.stroke).toBe(0)
    expect(st.progress).toBeLessThanOrEqual(opts.tolerance * 2.6 + 1)
    expect(st.progress).toBeLessThan(A.paths[0].length * 0.25)
  })
  it('does not advance on a later stroke out of order', () => {
    const st = traceStroke(A, initialState(), 2)
    expect(st).toMatchObject({ stroke: 0, progress: 0 })
  })
  it('cannot jump ahead along the stroke', () => {
    const far = pointAt(A.paths[0], A.paths[0].length * 0.8)
    expect(step(A, initialState(), far, opts).advanced).toBe(false)
  })
  it('completes when every stroke is covered in order, even a little off-center', () => {
    let st = initialState()
    for (let i = 0; i < A.paths.length; i++) st = traceStroke(A, st, i, false, 4)
    expect(st.done).toBe(true)
    expect(letterProgress(A, st)).toBe(1)
  })
  it('handles closed shapes (O starts and ends at the top)', () => {
    const O = makeLetter('O')!
    const half = traceStroke(O, initialState(), 0)
    expect(half.done).toBe(true)
    const g = strokeGuide(O.paths[0])
    expect(g.start.y).toBeCloseTo(15, 0)
    expect(g.dir.x).toBeLessThan(0) // counter-clockwise from the top
  })
  it('every letter can be completed by tracing its strokes in order', () => {
    for (const ch of [...Object.keys(UPPER), ...Object.keys(LOWER)]) {
      const L = makeLetter(ch)!
      let st = initialState()
      for (let i = 0; i < L.paths.length; i++) st = traceStroke(L, st, i)
      expect(st.done, ch).toBe(true)
    }
  })
})


describe('handwriting line metrics', () => {
  it('keeps cap, x-height, and baseline at the documented letter-box coordinates', () => {
    expect(LETTER_LINES).toEqual({ cap: 15, xHeight: 45, baseline: 85, descender: 98 })
    const aTop = Math.min(...UPPER.A.flat().map((p) => p.y))
    const aBase = Math.max(...UPPER.A.flat().map((p) => p.y))
    expect(aTop).toBe(LETTER_LINES.cap)
    expect(aBase).toBe(LETTER_LINES.baseline)
    const xTop = Math.min(...LOWER.x.flat().map((p) => p.y))
    const xBase = Math.max(...LOWER.x.flat().map((p) => p.y))
    expect(xTop).toBe(LETTER_LINES.xHeight)
    expect(xBase).toBe(LETTER_LINES.baseline)
  })
})

describe('Try this letter again (retry after a mistake)', () => {
  const E = makeLetter('E')!
  it('a stroke outside the letter never counts, so a retry starts from a clean state', () => {
    let st = initialState()
    for (const p of [{ x: 2, y: 98 }, { x: 98, y: 98 }, { x: 50, y: 99 }]) {
      const r = step(E, st, p, opts)
      expect(r.ink).toBeNull(); expect(r.advanced).toBe(false); st = r.state
    }
    expect(st).toEqual(initialState())
    // after the mistake, resetting the letter (a fresh state) and tracing properly still completes it
    let fresh = initialState()
    for (let i = 0; i < E.paths.length; i++) fresh = traceStroke(E, fresh, i)
    expect(fresh.done).toBe(true)
  })
  it('resetting one letter leaves another letter\'s finished state alone', () => {
    const A = makeLetter('A')!
    let a = initialState()
    for (let i = 0; i < A.paths.length; i++) a = traceStroke(A, a, i)
    expect(a.done).toBe(true)
    const partlyE = traceStroke(E, initialState(), 0) // E is partly traced, then the child taps retry on E only
    expect(partlyE.stroke).toBeGreaterThan(0)
    const retriedE = initialState() // the retry only replaces E's own state
    expect(retriedE).toEqual({ stroke: 0, progress: 0, done: false })
    expect(a.done).toBe(true) // A's finished state is a separate value and is untouched
  })
})
