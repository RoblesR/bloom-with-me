import { describe, expect, it } from 'vitest'
import { letterLayout, letterSlot, MIN_LETTER_PX, MAX_LETTER_PX, PAPER_PAD } from './wordLayout'

describe('letterLayout', () => {
  it('shrinks letter size so a short word fits the width', () => {
    const L = letterLayout(5, 500)
    expect(L.scroll).toBe(false)
    expect(L.width).toBeLessThanOrEqual(500 + 0.5)
    expect(L.size).toBeLessThanOrEqual(MAX_LETTER_PX)
    expect(L.size).toBeGreaterThanOrEqual(MIN_LETTER_PX)
  })

  it('keeps a kid-friendly minimum and scrolls sideways for a long word on a phone', () => {
    const L = letterLayout(12, 360)
    expect(L.size).toBe(MIN_LETTER_PX)
    expect(L.scroll).toBe(true)
    expect(L.width).toBeGreaterThan(360)
    const last = letterSlot(11, L)
    expect(last.x + last.size).toBeLessThanOrEqual(L.width)
    expect(letterSlot(0, L).x).toBe(PAPER_PAD)
  })
})
