import { useEffect, useState, useSyncExternalStore } from 'react'
import { getCardAnimation, mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'
import { photoKey } from '../lib/board/plan'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Optional celebration animation a grown-up attached to a card. The card shows the still picture by default;
 * while `play` is true (a kid just finished tracing) the animation plays briefly on top, then goes away.
 * Reduced motion: never plays.
 */
export function CelebrationAnimation({ keys, play }: { keys: string[]; play: boolean }) {
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const [url, setUrl] = useState<string | null>(null)
  const [type, setType] = useState('')
  const joined = keys.join('|')
  useEffect(() => {
    let alive = true
    let made: string | null = null
    ;(async () => {
      for (const k of joined.split('|')) {
        const a = await getCardAnimation(k)
        if (a) { made = URL.createObjectURL(a.blob); if (alive) { setUrl(made); setType(a.type) } ; return }
      }
      if (alive) { setUrl(null); setType('') }
    })()
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [joined, v])

  if (!play || !url || reduced()) return null
  return type.startsWith('video/')
    ? <video className="card-celebration" data-testid="card-celebration" src={url} autoPlay muted playsInline aria-hidden="true" />
    : <img className="card-celebration" data-testid="card-celebration" src={url} alt="" aria-hidden="true" />
}

/** Keys to look up a homework word's animation: its own word key, then the phrase key used on the talk board. */
export const wordAnimationKeys = (word: string) => [`word-${photoKey(word)}`, `phrase-${photoKey(word)}`]
