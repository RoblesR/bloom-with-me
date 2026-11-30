import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The isolated writing area below the top bar. No buttons live in here. Blocks long-press menus,
 * text selection, drag, and browser scroll/zoom gestures that start inside it.
 */
export function InkRegion({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
    const multi = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() } // iOS: no scroll/pinch from touches here
    const opts = { passive: false } as AddEventListenerOptions
    el.addEventListener('touchstart', multi, opts)
    el.addEventListener('touchmove', multi, opts)
    el.addEventListener('gesturestart', stop, opts) // Safari pinch
    el.addEventListener('contextmenu', stop)
    el.addEventListener('selectstart', stop)
    el.addEventListener('dragstart', stop)
    return () => {
      el.removeEventListener('touchstart', multi, opts)
      el.removeEventListener('touchmove', multi, opts)
      el.removeEventListener('gesturestart', stop, opts)
      el.removeEventListener('contextmenu', stop)
      el.removeEventListener('selectstart', stop)
      el.removeEventListener('dragstart', stop)
    }
  }, [])
  return <section ref={ref} className="ink-region" aria-label={label}>{children}</section>
}
