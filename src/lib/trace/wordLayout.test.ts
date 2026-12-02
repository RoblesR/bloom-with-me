import { describe, expect, it } from 'vitest'
import { LETTER_LINES } from './letters'
import {
  applyCapHitSlack, letterLayout, letterSlot, paperHeight, paperPadY,
  MIN_LETTER_PX, MAX_LETTER_PX, PAPER_PAD, PAPER_Y_PAD_MIN, CAP_HIT_SLACK,
} from './wordLayout'

describe('letterLayout', () => {
  it('shrinks letter size so a short word fits the width', () => {
    const L = letterLayout(5, 500)
    expect(L.scroll).toBe(false)
    expect(L.width).toBeLessThanOrEqual(500 + 0.5)
    expect(L.size).toBeLessThanOrEqual(MAX_LETTER_PX)
    expect(L.size).toBeGreaterThanOrEqual(MIN_LETTER_PX)
    expect(L.padY).toBeGreaterThanOrEqual(PAPER_Y_PAD_MIN)
    expect(L.height).toBe(L.size + 2 * L.padY)
  })

  it('keeps a kid-friendly minimum and scrolls sideways for a long word on a phone', () => {
    const L = letterLayout(12, 360)
    expect(L.size).toBe(MIN_LETTER_PX)
    expect(L.scroll).toBe(true)
    expect(L.width).toBeGreaterThan(360)
    const last = letterSlot(11, L)
    expect(last.x + last.size).toBeLessThanOrEqual(L.width)
    expect(letterSlot(0, L).x).toBe(PAPER_PAD)
    expect(letterSlot(0, L).y).toBe(L.padY)
  })

  it('caps letter size so the paper, including room above the cap line, fits the available height', () => {
    const L = letterLayout(3, 1200, 160)
    expect(L.height).toBeLessThanOrEqual(160 + 0.5)
    expect(L.size).toBeLessThan(MAX_LETTER_PX)
    expect(L.padY).toBeGreaterThanOrEqual(PAPER_Y_PAD_MIN)
    expect(paperHeight(L.size)).toBe(L.height)
    expect(L.padY).toBe(paperPadY(L.size))
  })
})

describe('applyCapHitSlack', () => {
  const cap = LETTER_LINES.cap
  it('treats a touch just above the cap line as on the cap, without changing x', () => {
    expect(applyCapHitSlack({ x: 40, y: cap - 6 }, cap)).toEqual({ x: 40, y: cap })
    expect(applyCapHitSlack({ x: 40, y: cap }, cap)).toEqual({ x: 40, y: cap })
    expect(applyCapHitSlack({ x: 40, y: cap + 4 }, cap)).toEqual({ x: 40, y: cap + 4 })
  })
  it('leaves points well above the cap alone so they stay off the letter', () => {
    expect(applyCapHitSlack({ x: 40, y: cap - CAP_HIT_SLACK - 1 }, cap)).toEqual({ x: 40, y: cap - CAP_HIT_SLACK - 1 })
  })
})
