import { describe, expect, it } from 'vitest'
import { LETTER_LINES } from './letters'
import {
  applyCapHitSlack, capSlackUnits, effectiveTolerance, letterLayout, letterSlot, paperHeight, sizeForHeight,
  CAP_HIT_SLACK, FIT_FLOOR_PX, GLYPH_LEFT, GLYPH_RIGHT, MAX_LETTER_PX, MIN_LETTER_PX, PAPER_PAD, PAPER_TOP_MIN_PX,
} from './wordLayout'

/** Right-most visible glyph edge of the last letter, on the paper. */
const lastGlyphRight = (n: number, L: ReturnType<typeof letterLayout>) => letterSlot(n - 1, L).x + GLYPH_RIGHT * L.size
const firstGlyphLeft = (L: ReturnType<typeof letterLayout>) => letterSlot(0, L).x + GLYPH_LEFT * L.size

describe('letterLayout (landscape fit)', () => {
  // [width, height] of the writing area on real landscape devices with browser chrome.
  const AREAS: [string, number, number][] = [
    ['iPhone 844x340', 804, 150], ['iPhone Pro Max 932x380', 892, 190], ['iPad Safari 1180x750', 1140, 300],
    ['iPad Safari 1024x700', 984, 260], ['Android 915x412', 875, 215],
  ]
  for (const [name, w, h] of AREAS) {
    for (const n of [3, 8, 12]) {
      it(`${name}: a ${n}-letter word fits the width and height with no scrolling`, () => {
        const L = letterLayout(n, w, h, { fit: true })
        expect(L.scroll).toBe(false)
        expect(L.width).toBeLessThanOrEqual(w + 0.5)
        expect(L.height).toBeLessThanOrEqual(h + 0.5)
        expect(firstGlyphLeft(L)).toBeGreaterThanOrEqual(0)
        expect(lastGlyphRight(n, L)).toBeLessThanOrEqual(w)
        expect(L.size).toBeGreaterThanOrEqual(FIT_FLOOR_PX)
        expect(L.size).toBeLessThanOrEqual(MAX_LETTER_PX)
      })
    }
  }

  it('is not held to the 72px portrait minimum, and is the smaller of width-fit and height-fit', () => {
    const wide = letterLayout(12, 804, 400, { fit: true }) // width-limited
    expect(wide.size).toBeLessThan(MIN_LETTER_PX * 1.3)
    const tall = letterLayout(3, 1140, 150, { fit: true }) // height-limited
    expect(tall.size).toBeCloseTo(sizeForHeight(150), 5)
    expect(tall.height).toBeLessThanOrEqual(150.5)
  })

  it('spreads a short word out when there is room and tightens a long one', () => {
    const short = letterLayout(3, 1140, 300, { fit: true })
    const long = letterLayout(12, 804, 300, { fit: true })
    expect(short.pitch / short.size).toBeGreaterThan(long.pitch / long.size)
  })

  it('gives real headroom above the cap line inside the canvas', () => {
    for (const size of [40, 86, 140, 250]) {
      const L = letterLayout(1, 2000, paperHeight(size), { fit: true })
      const headroom = L.padY + (LETTER_LINES.cap / 100) * L.size
      expect(L.padY).toBeGreaterThanOrEqual(PAPER_TOP_MIN_PX)
      expect(headroom).toBeGreaterThanOrEqual(0.2 * L.size)
    }
  })
})

describe('letterLayout (portrait keeps a kid-friendly minimum)', () => {
  it('shrinks a short word to fit the width', () => {
    const L = letterLayout(5, 500)
    expect(L.scroll).toBe(false)
    expect(L.width).toBeLessThanOrEqual(500 + 0.5)
    expect(L.size).toBeGreaterThanOrEqual(MIN_LETTER_PX)
  })
  it('holds the minimum and scrolls for a long word on a narrow phone', () => {
    const L = letterLayout(12, 320)
    expect(L.size).toBe(MIN_LETTER_PX)
    expect(L.scroll).toBe(true)
    expect(letterSlot(0, L).x + GLYPH_LEFT * L.size).toBeCloseTo(PAPER_PAD, 5)
    expect(lastGlyphRight(12, L)).toBeLessThanOrEqual(L.width)
  })
})

describe('reachability helpers', () => {
  const cap = LETTER_LINES.cap
  it('treats a touch just above the cap line as on the cap, without changing x', () => {
    expect(applyCapHitSlack({ x: 40, y: cap - 6 }, cap)).toEqual({ x: 40, y: cap })
    expect(applyCapHitSlack({ x: 40, y: cap + 4 }, cap)).toEqual({ x: 40, y: cap + 4 })
    expect(applyCapHitSlack({ x: 40, y: cap - CAP_HIT_SLACK - 1 }, cap)).toEqual({ x: 40, y: cap - CAP_HIT_SLACK - 1 })
  })
  it('widens the cap slack and corridor on small letters so they stay about finger-sized on screen', () => {
    expect(capSlackUnits(200)).toBe(CAP_HIT_SLACK)
    expect(capSlackUnits(60)).toBeGreaterThan(CAP_HIT_SLACK)
    expect(effectiveTolerance(11, 200)).toBe(11)
    expect(effectiveTolerance(11, 80) * 0.8).toBeGreaterThanOrEqual(13)
    expect(effectiveTolerance(11, 60) * 0.6).toBeGreaterThanOrEqual(12) // capped at 20 units so strokes cannot be jumped
    expect(effectiveTolerance(11, 20)).toBeLessThanOrEqual(20) // never wide enough to jump strokes
  })
})
