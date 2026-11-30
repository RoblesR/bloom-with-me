/**
 * Keeps drawing and buttons apart.
 *
 * - StrokeTracker: decides which pointer events belong to the one active stroke on a canvas
 *   (first primary pointer that went down inside the canvas with the main button; everything
 *   else, like a palm, a second finger or a right-click, is ignored until that stroke ends).
 * - beginInk/endInk/inkBusy: a global "someone is drawing" flag, plus a short grace period after
 *   the stroke ends, so no button anywhere can be activated by a stroke or by the click the
 *   browser synthesizes when the finger lifts.
 * - TapTracker: a button only fires on a deliberate tap: pointer down and up on the same button.
 */

export interface PointerInfo {
  pointerId: number
  isPrimary?: boolean
  button?: number
  inside?: boolean
}

export class StrokeTracker {
  private id: number | null = null
  get active(): boolean { return this.id !== null }
  get pointerId(): number | null { return this.id }

  /** Returns true if this pointerdown starts a stroke. */
  down(e: PointerInfo): boolean {
    if (this.id !== null) return false // already drawing: ignore palms / extra fingers
    if (e.isPrimary === false) return false // a second simultaneous touch
    if (e.button !== undefined && e.button !== 0) return false // right-click, eraser, barrel button
    if (e.inside === false) return false // must start inside the canvas
    this.id = e.pointerId
    return true
  }
  /** True if this move belongs to the active stroke. */
  move(e: PointerInfo): boolean { return this.id !== null && e.pointerId === this.id }
  /** True if this up/cancel ends the active stroke. */
  end(e: PointerInfo): boolean {
    if (this.id === null || e.pointerId !== this.id) return false
    this.id = null
    return true
  }
  reset(): void { this.id = null }
}

export const INK_GRACE_MS = 400
let inkers = 0
let lastEnd = -Infinity

function setBodyClass(on: boolean) {
  if (typeof document !== 'undefined') document.body.classList.toggle('inking', on)
}
export function beginInk(): void { inkers++; setBodyClass(true) }
export function endInk(now = Date.now()): void {
  inkers = Math.max(0, inkers - 1)
  lastEnd = now
  if (!inkers) setBodyClass(false)
}
/** True while a stroke is in progress or just ended. */
export function inkBusy(now = Date.now()): boolean { return inkers > 0 || now - lastEnd < INK_GRACE_MS }
export function resetInkForTests(): void { inkers = 0; lastEnd = -Infinity; setBodyClass(false) }

const ACTIVATABLE = 'button, a[href], [role="button"], [role="radio"], [role="tab"], label, summary, input, select, textarea'

export function activatable(el: EventTarget | null): Element | null {
  return el instanceof Element ? el.closest(ACTIVATABLE) : null
}

/** Deliberate-tap logic for one container (the top bar). */
export class TapTracker {
  private downEl: Element | null = null
  private downId: number | null = null
  private ok = false

  down(target: Element | null, pointerId: number, busy: boolean): void {
    this.ok = false
    this.downEl = busy ? null : target
    this.downId = busy ? null : pointerId
  }
  /** `hit` is the activatable element actually under the pointer when it lifted. */
  up(hit: Element | null, pointerId: number, busy: boolean): void {
    this.ok = !busy && this.downEl !== null && pointerId === this.downId && hit === this.downEl
    this.downEl = null; this.downId = null
  }
  cancel(): void { this.ok = false; this.downEl = null; this.downId = null }
  /** Should a click be allowed? `detail === 0` means keyboard / assistive tech activation. */
  click(detail: number, busy: boolean): boolean {
    const allowed = detail === 0 ? !busy : this.ok && !busy
    this.ok = false
    return allowed
  }
}
