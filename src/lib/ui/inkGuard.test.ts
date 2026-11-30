import { afterEach, describe, expect, it } from 'vitest'
import { INK_GRACE_MS, StrokeTracker, TapTracker, beginInk, endInk, inkBusy, resetInkForTests } from './inkGuard'

afterEach(() => resetInkForTests())

describe('StrokeTracker', () => {
  it('starts a stroke for a primary pointer that goes down inside', () => {
    const t = new StrokeTracker()
    expect(t.down({ pointerId: 1, isPrimary: true, button: 0, inside: true })).toBe(true)
    expect(t.move({ pointerId: 1 })).toBe(true)
    expect(t.end({ pointerId: 1 })).toBe(true)
    expect(t.active).toBe(false)
  })
  it('ignores pointerdowns that start outside the canvas', () => {
    const t = new StrokeTracker()
    expect(t.down({ pointerId: 1, isPrimary: true, button: 0, inside: false })).toBe(false)
    expect(t.move({ pointerId: 1 })).toBe(false) // dragging in from outside never draws
  })
  it('ignores a second finger or palm while drawing', () => {
    const t = new StrokeTracker()
    t.down({ pointerId: 1, isPrimary: true, button: 0, inside: true })
    expect(t.down({ pointerId: 2, isPrimary: true, button: 0, inside: true })).toBe(false)
    expect(t.move({ pointerId: 2 })).toBe(false)
    expect(t.end({ pointerId: 2 })).toBe(false) // the palm lifting doesn't end the stroke
    expect(t.active).toBe(true)
    expect(t.move({ pointerId: 1 })).toBe(true)
  })
  it('ignores non-primary touches and secondary buttons', () => {
    const t = new StrokeTracker()
    expect(t.down({ pointerId: 3, isPrimary: false, button: 0, inside: true })).toBe(false)
    expect(t.down({ pointerId: 4, isPrimary: true, button: 2, inside: true })).toBe(false) // right-click
    expect(t.down({ pointerId: 5, isPrimary: true, button: 5, inside: true })).toBe(false) // pen eraser
  })
})

describe('ink busy flag', () => {
  it('is busy while drawing and for a grace period after', () => {
    expect(inkBusy(0)).toBe(false)
    beginInk()
    expect(inkBusy()).toBe(true)
    expect(document.body.classList.contains('inking')).toBe(true)
    endInk(1000)
    expect(document.body.classList.contains('inking')).toBe(false)
    expect(inkBusy(1000 + INK_GRACE_MS - 1)).toBe(true) // the synthesized click after lift-off is blocked
    expect(inkBusy(1000 + INK_GRACE_MS + 1)).toBe(false)
  })
})

describe('TapTracker (deliberate taps)', () => {
  const a = document.createElement('button'), b = document.createElement('button')
  it('allows down and up on the same button', () => {
    const t = new TapTracker()
    t.down(a, 1, false); t.up(a, 1, false)
    expect(t.click(1, false)).toBe(true)
  })
  it('blocks when the pointer lifts on another button or outside', () => {
    const t = new TapTracker()
    t.down(a, 1, false); t.up(b, 1, false)
    expect(t.click(1, false)).toBe(false)
    t.down(a, 1, false); t.up(null, 1, false)
    expect(t.click(1, false)).toBe(false)
  })
  it('blocks a click with no pointerdown on the button (stroke dragged in)', () => {
    const t = new TapTracker()
    t.up(a, 1, false)
    expect(t.click(1, false)).toBe(false)
  })
  it('blocks everything while ink is busy', () => {
    const t = new TapTracker()
    t.down(a, 1, true); t.up(a, 1, true)
    expect(t.click(1, true)).toBe(false)
    expect(t.click(0, true)).toBe(false)
  })
  it('allows keyboard activation (detail 0)', () => {
    expect(new TapTracker().click(0, false)).toBe(true)
  })
  it('is one-shot', () => {
    const t = new TapTracker()
    t.down(a, 1, false); t.up(a, 1, false)
    expect(t.click(1, false)).toBe(true)
    expect(t.click(1, false)).toBe(false)
  })
})
