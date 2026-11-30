import { useEffect, type RefObject } from 'react'
import { TapTracker, activatable, inkBusy } from './inkGuard'

/**
 * Inside `ref`, a button/link/control only activates on a deliberate tap: the pointer went down
 * and came back up on the same control, and nobody is drawing. Keyboard activation still works.
 */
export function useDeliberateTaps(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const t = new TapTracker()
    const onDown = (e: PointerEvent) => {
      const busy = inkBusy()
      if (busy) { e.preventDefault(); e.stopPropagation() }
      t.down(activatable(e.target), e.pointerId, busy)
    }
    const onUp = (e: PointerEvent) => {
      // Touch pointers are implicitly captured, so e.target is where the touch started. Look at what is really under the finger.
      const under = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(e.clientX, e.clientY) : e.target
      t.up(activatable(under ?? e.target), e.pointerId, inkBusy())
    }
    const onCancel = () => t.cancel()
    const onClick = (e: MouseEvent) => {
      if (!activatable(e.target)) return
      if (!t.click(e.detail, inkBusy())) { e.preventDefault(); e.stopPropagation() }
    }
    root.addEventListener('pointerdown', onDown, true)
    root.addEventListener('pointerup', onUp, true)
    root.addEventListener('pointercancel', onCancel, true)
    root.addEventListener('click', onClick, true)
    return () => {
      root.removeEventListener('pointerdown', onDown, true)
      root.removeEventListener('pointerup', onUp, true)
      root.removeEventListener('pointercancel', onCancel, true)
      root.removeEventListener('click', onClick, true)
    }
  }, [ref])
}
