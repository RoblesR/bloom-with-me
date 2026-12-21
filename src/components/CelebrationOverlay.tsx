import { onSharedChange, sharedCardFor, sharedMedia, sharedVersion } from '../lib/shared/sharedCards'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getCardAnimation, getNeonText, mediaVersion, onCardMediaChange } from '../lib/board/cardMedia'

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Longest a video celebration stays up if its "ended" event never comes (clips are ~4 s). */
export const VIDEO_CAP_MS = 4500
/** How long a GIF/WebP celebration stays up. */
export const IMAGE_MS = 4000
const NEON_TOTAL_MS = 1800

/** Loads a card's saved celebration animation (first key that has one) as an object URL. */
export function useCardAnimation(keys: string[], sharedText?: string) {
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const sv = useSyncExternalStore(onSharedChange, sharedVersion, sharedVersion)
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
      // No family animation: the shared library's celebration clip for this word, if published.
      const shared = sharedText ? sharedCardFor(sharedText) : undefined
      const sb = shared ? await sharedMedia(shared, 'animation') : null
      if (sb) {
        const type = shared!.animationType || sb.type
        made = URL.createObjectURL(sb.type ? sb : sb.slice(0, sb.size, type))
        if (alive) setAnim({ url: made, type })
        return
      }
      if (alive) setAnim(null)
    })()
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [joined, v, sv, sharedText])
  return { anim, neonText }
}

/**
 * A user-saved celebration video. Plays muted/inline/autoplay. Even with reduced motion (Android
 * "Remove animations") a video the family saved still shows: if autoplay is refused, a Play button is shown.
 */
function CelebrationVideo({ url, onEnded }: { url: string; onEnded: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [needsPlay, setNeedsPlay] = useState(false)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = true
    const p = v.play?.()
    if (p && typeof p.catch === 'function') p.catch(() => setNeedsPlay(true))
  }, [url])
  return (
    <div className="celebration-video-wrap">
      <video ref={ref} className="celebration-media" data-testid="celebration-video" src={url} autoPlay muted playsInline onEnded={onEnded} onPlay={() => setNeedsPlay(false)} />
      {needsPlay && (
        <span role="button" tabIndex={0} className="btn celebration-play" data-testid="celebration-play" onClick={(e) => { e.stopPropagation(); ref.current?.play?.().then(() => setNeedsPlay(false)).catch(() => {}) }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ref.current?.play?.().then(() => setNeedsPlay(false)).catch(() => {}) } }}>
          ▶ Play
        </span>
      )}
    </div>
  )
}

/** The word to flash: the card's text without punctuation ("Apple" -> A P P L E). */
export const neonLetters = (text: string) => Array.from(text.replace(/[^\p{L}\p{N} ]/gu, '').trim())

/**
 * In-card celebration for a card that has a saved animation (e.g. the dancing Apple). Plays the full clip
 * (muted, inline, autoplay) INSIDE the card itself, clipped to the card's rounded frame, with the card's word
 * flashing letter by letter in neon and a small contained sparkle glow, so the signer beside the card is never
 * covered. It used to be a full-screen pop-up on document.body, which hid the signer.
 * Ends when the clip ends, after a time cap, or when tapped. Works in kid mode and on locked cards (locking only
 * blocks changes). Reduced motion: the saved video still shows (Play button if autoplay is refused), static word, no dance.
 * Render it as a child of the card (the card is position: relative and clips its overflow).
 */
export function CelebrationOverlay({ keys, word, trigger, onClose, speak, onOpenChange }: { keys: string[]; word: string; trigger: number; onClose?: () => void; speak?: (word: string) => void; onOpenChange?: (open: boolean) => void }) {
  const { anim, neonText } = useCardAnimation(keys, word)
  const [open, setOpen] = useState(false)
  const openChange = useRef(onOpenChange)
  openChange.current = onOpenChange
  useEffect(() => { openChange.current?.(open) }, [open])
  const reduced = prefersReducedMotion()
  useEffect(() => { if (trigger > 0 && anim) setOpen(true) }, [trigger, anim])
  const isVideo = !!anim?.type.startsWith('video/')
  // Say the word once each time the celebration starts after the whole word is traced (the trace completion is a user gesture, so speech is allowed).
  const spokenFor = useRef(0)
  const speakRef = useRef(speak)
  speakRef.current = speak
  useEffect(() => {
    if (!open || !speakRef.current || spokenFor.current === trigger) return
    spokenFor.current = trigger
    speakRef.current(word)
  }, [open, trigger, word])
  const close = () => { setOpen(false); onClose?.() }
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    const ms = reduced ? 2500 : isVideo ? VIDEO_CAP_MS : IMAGE_MS
    const t = window.setTimeout(() => closeRef.current(), ms)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, trigger])
  if (!open || !anim) return null
  const shown = neonText?.trim() || word
  const letters = neonLetters(shown)
  const step = Math.min(300, NEON_TOTAL_MS / Math.max(1, letters.length))
  return (
    <div className={`card-celebration-incard${reduced ? ' is-reduced' : ''}`} role="status" aria-label={`Celebration for ${word}`} data-testid="card-celebration-incard"
      onClick={(e) => { e.stopPropagation(); close() }}>
      <span className="card-celebration-sparkles" aria-hidden="true" />
      <div className="card-celebration-stage" key={trigger}>
        {isVideo
          ? <CelebrationVideo url={anim.url} onEnded={close} />
          : !reduced && <img className="celebration-media" data-testid="celebration-image" src={anim.url} alt="" />}
      </div>
      <p className={`neon-word card-celebration-neon${reduced ? ' is-static' : ''}`} aria-label={shown} data-testid="neon-word">
        {letters.map((ch, i) => (
          <span key={i} aria-hidden="true" className={`neon-letter neon-${i % 4}`} style={reduced ? undefined : { animationDelay: `${Math.round(i * step)}ms` }}>{ch === ' ' ? '\u00a0' : ch}</span>
        ))}
      </p>
    </div>
  )
}
