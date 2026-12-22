import { useEffect, useState } from 'react'
import { abcRowSize } from './abcRows'

const read = () => (typeof window === 'undefined' ? 4 : abcRowSize(window.innerWidth, window.innerHeight))

/** Letters per ABC row for the current screen; updates when the device is turned or the window resized. */
export function useAbcRowSize(): number {
  const [size, setSize] = useState(read)
  useEffect(() => {
    const on = () => setSize(read())
    on()
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on) }
  }, [])
  return size
}
