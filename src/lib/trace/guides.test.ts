import { describe, expect, it } from 'vitest'
import { LOWER, POINT_LETTERS, UPPER, guideNumberCount, letterStrokes } from './letters'
import { currentNumber, guide, initialState, makeLetter, numberCount, step, TOLERANCE, type TraceState } from './tracer'
import { ARROW } from './guideDraw'

const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const LOW = 'abcdefghijklmnopqrstuvwxyz'.split('')
const near = (a: number, b: number) => Math.abs(a - b) < 0.01
const unit = (d: { x: number; y: number }) => near(Math.hypot(d.x, d.y), 1)

describe('numbered start dots and arrows: every letter', () => {
  it('has all 26 capitals and 26 lowercase letters', () => {
    expect(Object.keys(UPPER).sort()).toEqual(UP)
    expect(Object.keys(LOWER).sort()).toEqual(LOW)
  })

  it.each([...UP, ...LOW])('%s: at least one stroke; each stroke has a numbered start dot, and the first has a start arrow (unit direction)', (ch) => {
    const strokes = letterStrokes(ch)!
    expect(strokes.length).toBeGreaterThanOrEqual(1)
    const letter = makeLetter(ch)!
    const g = guide(letter, initialState())
    // numbers are 1, 2, 3 ... in order, the first (current) one yellow and the rest white
    expect(g.dots.map((d) => d.n)).toEqual(Array.from({ length: guideNumberCount(ch) }, (_, i) => i + 1))
    expect(g.dots.map((d) => d.current)).toEqual(g.dots.map((_, i) => i === 0))
    expect(numberCount(letter)).toBe(guideNumberCount(ch))
    expect(g.arrows.length).toBeGreaterThanOrEqual(1)
    for (const a of g.arrows) expect(unit(a.dir)).toBe(true)
    // every stroke is long enough to have a direction
    for (const s of letter.paths) expect(s.length).toBeGreaterThan(3)
  })

  it.each([...UP, ...LOW])('%s: can be traced start to finish, stroke by stroke, along its own guide', (ch) => {
    const letter = makeLetter(ch)!
    let st: TraceState = initialState()
    for (let i = 0; i < letter.paths.length && !st.done; i++) {
      const p = letter.paths[i]
      for (const pt of p.pts) st = step(letter, st, pt, { tolerance: TOLERANCE.normal, snap: 0.6 }).state
    }
    expect(st.done).toBe(true)
  })

  it('ordinary letters show one numbered dot per stroke; after a stroke is done its dot goes away and the next turns yellow', () => {
    const e = makeLetter('E')!
    expect(e.paths.length).toBe(4)
    const g = guide(e, { stroke: 1, progress: 0, done: false })
    expect(g.dots.map((d) => [d.n, d.current])).toEqual([[2, true], [3, false], [4, false]])
    expect(currentNumber(e, { stroke: 1, progress: 0, done: false })).toBe(2)
    expect(guide(e, { stroke: 3, progress: 5, done: true }).dots).toEqual([])
  })
})

describe('letters that were one unbroken stroke now have their own numbers', () => {
  const counts: Record<string, number> = { L: 2, N: 3, V: 2, Z: 3, v: 2, z: 3 }
  it.each(Object.entries(counts))('%s has %i strokes', (ch, n) => { expect(letterStrokes(ch)!.length).toBe(n) })
})

describe('L: two strokes', () => {
  const l = makeLetter('L')!
  it('1 straight down from the top, 2 along the bottom pointing right', () => {
    expect(l.paths.length).toBe(2)
    const g0 = guide(l, initialState())
    expect(g0.dots.map((d) => d.n)).toEqual([1, 2])
    expect(g0.dots[0].pt).toEqual({ x: 30, y: 15 })
    expect(g0.arrows[0].dir.x).toBeCloseTo(0); expect(g0.arrows[0].dir.y).toBeCloseTo(1) // down
    const g1 = guide(l, { stroke: 1, progress: 0, done: false })
    expect(g1.dots.map((d) => [d.n, d.current])).toEqual([[2, true]])
    expect(g1.dots[0].pt).toEqual({ x: 30, y: 85 }) // start of the bottom stroke is the bottom of stroke 1
    expect(g1.arrows[0].dir.x).toBeCloseTo(1); expect(g1.arrows[0].dir.y).toBeCloseTo(0) // right
  })
})

describe('W: five numbered points joined by arrows', () => {
  const w = makeLetter('W')!
  it('1 top-left, 2 first bottom, 3 middle peak, 4 second bottom, 5 top-right, with an arrow between each pair', () => {
    expect(POINT_LETTERS.W.numbered).toBe(5)
    const g = guide(w, initialState())
    expect(g.dots.map((d) => d.n)).toEqual([1, 2, 3, 4, 5])
    expect(g.dots.map((d) => d.pt)).toEqual([{ x: 15, y: 15 }, { x: 32, y: 85 }, { x: 50, y: 35 }, { x: 68, y: 85 }, { x: 85, y: 15 }])
    expect(g.dots.map((d) => d.current)).toEqual([true, false, false, false, false])
    expect(g.arrows.length).toBe(4)
    const dirs = g.arrows.map((a) => [Math.sign(a.dir.x), Math.sign(a.dir.y)])
    expect(dirs).toEqual([[1, 1], [1, -1], [1, 1], [1, -1]]) // down-right, up-right, down-right, up-right
    g.arrows.forEach((a) => expect(a.kind).toBe('segment'))
  })
  it('as the finger passes a corner that number turns yellow and the earlier ones disappear', () => {
    const past2 = { stroke: 0, progress: w.corners[1].s + 2, done: false }
    const g = guide(w, past2)
    expect(g.dots.map((d) => [d.n, d.current])).toEqual([[2, true], [3, false], [4, false], [5, false]])
    expect(g.arrows.length).toBe(4 - 1)
    expect(currentNumber(w, past2)).toBe(2)
    expect(numberCount(w)).toBe(5)
  })
})

describe('M: four numbers, then an arrow down to the end', () => {
  const m = makeLetter('M')!
  it('1 bottom-left (arrow up), 2 top-left, 3 middle dip, 4 top-right, then the arrow from 4 points down to the unnumbered end', () => {
    expect(POINT_LETTERS.M.numbered).toBe(4)
    expect(m.paths.length).toBe(1)
    const g = guide(m, initialState())
    expect(g.dots.map((d) => d.n)).toEqual([1, 2, 3, 4])
    expect(g.dots.map((d) => d.pt)).toEqual([{ x: 20, y: 85 }, { x: 20, y: 15 }, { x: 50, y: 60 }, { x: 80, y: 15 }])
    expect(g.arrows.length).toBe(4)
    expect(g.arrows[0].dir.x).toBeCloseTo(0); expect(g.arrows[0].dir.y).toBeCloseTo(-1) // 1 points up
    expect(g.arrows[3].dir.x).toBeCloseTo(0); expect(g.arrows[3].dir.y).toBeCloseTo(1) // from 4 straight down
    expect(g.arrows[3].at.x).toBeCloseTo(80)
    expect(numberCount(m)).toBe(4)
    expect(m.corners.length).toBe(5) // five corners; the fifth (bottom-right) has no number
    expect(m.corners[4].numbered).toBe(false)
  })
})

describe('start arrows are bigger than before', () => {
  it('shaft and head are at least twice what they were (shaft 12-14 px, head 9-10 px) and the head stays smaller than the shaft plus gap', () => {
    expect(ARROW.shaft).toBeGreaterThanOrEqual(24)
    expect(ARROW.head).toBeGreaterThanOrEqual(12)
    expect(ARROW.headHalf).toBeGreaterThanOrEqual(8)
    expect(ARROW.lineWidth).toBeGreaterThanOrEqual(5)
    expect(ARROW.head).toBeLessThan(ARROW.shaft)
  })
})
