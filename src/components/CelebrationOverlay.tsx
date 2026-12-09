import { useEffect, useState, useSyncExternalStore } from 'react'
import { getCardAnimation, getNeonText, mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Longest a video celebration stays up if its "ended" event never comes (clips are ~4 s). */
export const VIDEO_CAP_MS = 4500
/** How long a GIF/WebP celebration stays up. */
export const IMAGE_MS = 4000
const NEON_TOTAL_MS = 1800

/** Loads a card's saved celebration animation (first key that has one) as an object URL. */
export function useCardAnimation(keys: string[]) {
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const [anim, setAnim] = useState<{ url: string; type: string } | null>(null)
  const [neonText, setNeon] = useState<string | undefined>(undefined)
  const joined = keys.join('|')
  useEffect(() => {
    let alive = true
    let made: string | null = null
    ;(async () => {
      let neon: string | undefined
      for (const k of joined.split('|')) { neon = neon ?? (await getNeonText(k)) }
      if (alive) setNeon(neon)
      for (const k of joined.split('|')) {
        const a = await getCardAnimation(k)
        if (a) {
          const blob = a.blob.type ? a.blob : a.blob.slice(0, a.blob.size, a.type)
          made = URL.createObjectURL(blob)
          if (alive) setAnim({ url: made, type: a.type || a.blob.type })
          return
        }
      }
      if (alive) setAnim(null)
    })()
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [joined, v])
  return { anim, neonText }
}

/** The word to flash: the card's text without punctuation ("Apple" -> A P P L E). */
export const neonLetters = (text: string) => Array.from(text.replace(/[^\p{L}\p{N} ]/gu, '').trim())

/**
 * Pop-up celebration for a card that has a saved animation. Plays the full clip (muted, inline, autoplay),
 * with the card's word flashing letter by letter in neon underneath. Closes when the clip ends or when tapped.
 * Works in kid mode and on locked cards (locking only blocks changes). Reduced motion: no video, static word.
 */
export function CelebrationOverlay({ keys, word, trigger, onClose }: { keys: string[]; word: string; trigger: number; onClose?: () => void }) {
  const { anim, neonText } = useCardAnimation(keys)
  const [open, setOpen] = useState(false)
  const reduced = prefersReducedMotion()
  useEffect(() => { if (trigger > 0 && anim) setOpen(true) }, [trigger, anim])
  const isVideo = !!anim?.type.startsWith('video/')
  useEffect(() => {
    if (!open) return
    const ms = reduced ? 2500 : isVideo ? VIDEO_CAP_MS : IMAGE_MS
    const t = window.setTimeout(() => close(), ms)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, trigger])
  const close = () => { setOpen(false); onClose?.() }
  if (!open || !anim) return null
  const shown = neonText?.trim() || word
  const letters = neonLetters(shown)
  const step = Math.min(300, NEON_TOTAL_MS / Math.max(1, letters.length))
  return (
    <div className="celebration-overlay" role="dialog" aria-label={`Celebration for ${word}`} data-testid="celebration-overlay" onClick={close}>
      <div className="celebration-stage">
        {!reduced && (isVideo
          ? <video key={trigger} className="celebration-media" data-testid="celebration-video" src={anim.url} autoPlay muted playsInline onEnded={close} />
          : <img className="celebration-media" data-testid="celebration-image" src={anim.url} alt="" />)}
        <p className={`neon-word${reduced ? ' is-static' : ''}`} aria-label={shown} data-testid="neon-word">
          {letters.map((ch, i) => (
            <span key={i} aria-hidden="true" className={`neon-letter neon-${i % 4}`} style={reduced ? undefined : { animationDelay: `${Math.round(i * step)}ms` }}>{ch === ' ' ? '\u00a0' : ch}</span>
          ))}
        </p>
      </div>
    </div>
  )
}
