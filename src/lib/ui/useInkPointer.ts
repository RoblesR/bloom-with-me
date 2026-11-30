import { useEffect, useRef } from 'react'
import { StrokeTracker, beginInk, endInk } from './inkGuard'

export interface InkHandlers {
  onStart: (e: React.PointerEvent<HTMLCanvasElement>) => void
  onMove: (e: React.PointerEvent<HTMLCanvasElement>) => void
  onEnd: () => void
}

/**
 * Pointer handling for a drawing canvas: one stroke at a time, pointer capture so a stroke
 * dragged off the canvas stays with the canvas (and can never press a button), extra touches
 * and palms ignored, and no focus, text selection, long-press menu or scroll/zoom from strokes.
 */
export function useInkPointer(h: InkHandlers) {
  const tracker = useRef(new StrokeTracker())
  const handlers = useRef(h)
  useEffect(() => { handlers.current = h })
  useEffect(() => () => { if (tracker.current.active) { tracker.current.reset(); endInk() } }, [])

  const finish = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!tracker.current.end(e)) return
    try { e.currentTarget.releasePointerCapture?.(e.pointerId) } catch { /* already released */ }
    endInk()
    handlers.current.onEnd()
  }

  return {
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault() // no focus change, no text selection, no compat mouse events
      e.stopPropagation()
      const r = e.currentTarget.getBoundingClientRect()
      const inside = r.width === 0 || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
      if (!tracker.current.down({ pointerId: e.pointerId, isPrimary: e.isPrimary, button: e.button, inside })) return
      try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* not supported */ }
      beginInk()
      handlers.current.onStart(e)
    },
    onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!tracker.current.move(e)) return
      e.preventDefault()
      handlers.current.onMove(e)
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation() },
  }
}
