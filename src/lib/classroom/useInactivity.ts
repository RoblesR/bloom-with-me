import { useEffect, useRef } from 'react'
import { InactivityTimer } from './inactivity'

/** Calls onIdle after `ms` without a tap, touch or key press anywhere. */
export function useInactivity(ms: number, onIdle: () => void, enabled = true) {
  const cb = useRef(onIdle)
  useEffect(() => { cb.current = onIdle })
  useEffect(() => {
    if (!enabled) return
    const t = new InactivityTimer(ms, () => cb.current())
    const poke = () => t.poke()
    const evs = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const
    evs.forEach((e) => window.addEventListener(e, poke, { passive: true }))
    t.start()
    return () => { t.stop(); evs.forEach((e) => window.removeEventListener(e, poke)) }
  }, [ms, enabled])
}
