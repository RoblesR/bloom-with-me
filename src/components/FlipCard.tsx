import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { builtInDefinition, fallbackDefinition, getCustomDefinition, mediaVersion, onCardMediaChange, setCustomDefinition } from '../lib/cards/definitions'
import { useGrownUpAccount } from './CardPictureControls'
import { useCardAnimation, neonLetters, prefersReducedMotion } from './CelebrationOverlay'
import { wordAnimationKeys } from './CelebrationAnimation'
import { isGrownUpMode, requestEdit } from '../lib/board/boardAccess'
import { onSharedChange, sharedDefinition, sharedVersion } from '../lib/shared/sharedCards'
import { readDefinitionAloud, tokenizeDefinition, type ReadAloudHandle } from '../lib/cards/definitionSpeech'

const SWIPE_PX = 40
/** Cards shorter than this get the compact back layout (content to the right of the ↻ Flip button). */
const SHORT_CARD_PX = 230

/** The card's definition: a grown-up's own one if saved, else the hand-written one, else none. */
export function useDefinition(text: string) {
  const v = useSyncExternalStore(onCardMediaChange, mediaVersion, mediaVersion)
  const [custom, setCustom] = useState<string | undefined>(undefined)
  useEffect(() => {
    let alive = true
    getCustomDefinition(text).then((d) => { if (alive) setCustom(d) })
    return () => { alive = false }
  }, [text, v])
  useSyncExternalStore(onSharedChange, sharedVersion, sharedVersion)
  return custom?.trim() || sharedDefinition(text) || builtInDefinition(text)
}

/**
 * Flips a flashcard to its back (a short definition). Flip by swiping left or right on the card, or with the
 * small ↻ Flip button. Tapping the card is left alone (it still speaks / plays the celebration).
 * 3D flip; reduced motion gets a crossfade (CSS). Every card flips: the back always shows the name (neon) and a
 * definition; a card with no definition anywhere gets a gentle fallback line, never a blank back.
 */
export function FlipCard({ text, children, className = '' }: { text: string; children: ReactNode; className?: string }) {
  const def = useDefinition(text) || fallbackDefinition(text)
  const [flipped, setFlipped] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  useEffect(() => { setFlipped(false) }, [text])
  // Short cards (Talk board, phone landscape) can't fit the back's rows above the ↻ Flip button: mark them so
  // the CSS puts the rows to the right of the button instead.
  const cardRef = useRef<HTMLDivElement>(null)
  const [short, setShort] = useState(false)
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const check = () => { const b = el.getBoundingClientRect(); setShort(b.height < SHORT_CARD_PX) }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const flip = () => setFlipped((f) => !f)
  // Read the definition aloud (English, kid rate) when the card turns to its back; light up each word as it is said.
  const [spokenWord, setSpokenWord] = useState<number | null>(null)
  const reading = useRef<ReadAloudHandle | null>(null)
  const readAloud = () => { reading.current?.cancel(); setSpokenWord(null); reading.current = readDefinitionAloud(def, setSpokenWord) }
  const readRef = useRef(readAloud)
  readRef.current = readAloud
  useEffect(() => {
    if (!flipped) { reading.current?.cancel(); reading.current = null; setSpokenWord(null); return }
    // A saved definition can load just after the flip: wait a beat so only the final text is read.
    const t = setTimeout(() => readRef.current(), 150)
    return () => { clearTimeout(t); reading.current?.cancel(); reading.current = null }
  }, [flipped, text, def])
  useEffect(() => () => { reading.current?.cancel(); reading.current = null }, [])
  return (
    <div ref={cardRef} className={`flip-card ${className}${short ? ' flip-short' : ''}`} data-testid="flip-card" data-flipped={flipped}
      onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; swiped.current = false }}
      onPointerUp={(e) => {
        const s = start.current; start.current = null
        if (!s) return
        const dx = e.clientX - s.x, dy = e.clientY - s.y
        if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped.current = true; flip() }
      }}
      onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.preventDefault(); e.stopPropagation() } }}>
      <div className="flip-inner">
        <div className="flip-face flip-front flip-front-bleed" aria-hidden={flipped}>{children}</div>
        <div className="flip-face flip-back" aria-hidden={!flipped} data-testid="flip-back">
          <FlipBackMedia text={text} active={flipped} />
          <DefinitionText def={def} spokenWord={spokenWord} />
          <button type="button" className="flip-hear-btn" data-testid="flip-hear" aria-label={`Hear the ${text.toLowerCase()} definition`}
            tabIndex={flipped ? 0 : -1}
            onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); readAloud() }}>
            <span aria-hidden="true">🔊</span> Hear it
          </button>
        </div>
      </div>
      <button type="button" className="flip-btn" aria-label={`Flip the ${text.toLowerCase()} card`} aria-pressed={flipped}
        onClick={(e) => { e.stopPropagation(); flip() }}>
        <span aria-hidden="true">↻</span> Flip
      </button>
    </div>
  )
}

/** The definition on the back, one span per word so the word being read aloud can light up. */
function DefinitionText({ def, spokenWord }: { def: string; spokenWord: number | null }) {
  const tokens = tokenizeDefinition(def)
  const wordNo = tokens.map((_, i) => tokens.slice(0, i + 1).filter((t) => t.word).length - 1)
  return (
    <p className="flip-definition">
      <span>
        {tokens.map((t, i) => t.word
          ? <span key={i} className={`flip-word${spokenWord === wordNo[i] ? ' is-spoken' : ''}`} data-testid="flip-word">{t.text}</span>
          : <span key={i}>{t.text}</span>)}
      </span>
    </p>
  )
}

/** Back of the card: the word in neon on its own row at the top, then the saved celebration video (small) below it, then the definition. */
function FlipBackMedia({ text, active }: { text: string; active: boolean }) {
  const { anim, neonText } = useCardAnimation(wordAnimationKeys(text), text)
  const ref = useRef<HTMLVideoElement>(null)
  const reduced = prefersReducedMotion()
  const [needsPlay, setNeedsPlay] = useState(false)
  const isVideo = !!anim?.type.startsWith('video/')
  useEffect(() => {
    const v = ref.current
    if (!v || !isVideo) return
    if (active && !reduced) {
      try { v.currentTime = 0 } catch { /* not seekable yet */ }
      v.muted = true
      const p = v.play?.()
      if (p && typeof p.catch === 'function') p.catch(() => setNeedsPlay(true))
    } else {
      v.pause?.()
    }
  }, [active, isVideo, reduced, anim?.url])
  const shown = neonText?.trim() || text
  // The neon name is its own row at the top of the back (normal flow), never laid over the definition.
  // Letters are grouped into words so a long two-word name (NAPA CABBAGE) can wrap between words, not mid-word.
  const letters = neonLetters(shown)
  const groups: { ch: string; i: number }[][] = [[]]
  letters.forEach((ch, i) => {
    groups[groups.length - 1].push({ ch, i })
    if (/\s/.test(ch)) groups.push([]) // the space stays at the end of its word; the next word starts a new chunk
  })
  const word = (
    <p className="neon-word flip-back-word is-static" aria-label={shown} data-testid="flip-back-word">
      {groups.filter((g) => g.length).map((g, gi) => (
        <span key={gi} className="neon-chunk">
          {g.map(({ ch, i }) => <span key={i} aria-hidden="true" className={`neon-letter neon-${i % 4}`}>{/\s/.test(ch) ? '\u00a0' : ch}</span>)}
        </span>
      ))}
    </p>
  )
  if (!anim) return word
  return (
    <>
      {word}
      <div className="flip-back-media" data-testid="flip-back-media">
        {isVideo
          ? <video ref={ref} className="flip-back-video" data-testid="flip-back-video" src={anim.url} muted playsInline loop preload="auto" autoPlay={active && !reduced} />
          : <img className="flip-back-video" src={anim.url} alt="" />}
        {isVideo && (reduced || needsPlay) && (
          <button type="button" className="btn celebration-play" data-testid="flip-back-play" onClick={(e) => { e.stopPropagation(); ref.current?.play?.().then(() => setNeedsPlay(false)).catch(() => {}) }}>▶ Play</button>
        )}
      </div>
    </>
  )
}

/** Grown-up field to write a definition for a card that has none built in (behind the grown-up gate). */
export function DefinitionEditor({ text }: { text: string }) {
  const grownUp = useGrownUpAccount()
  const def = useDefinition(text)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  if (!grownUp) return null
  if (!editing) return (
    <button type="button" className="btn small secondary" onClick={() => requestEdit(() => { setDraft(def ?? ''); setEditing(true) })}>
      {def ? 'Edit definition' : 'Add definition'}<span className="sr-only"> for {text.toLowerCase()}</span>
    </button>
  )
  return (
    <form className="row" style={{ gap: '.3rem', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); if (isGrownUpMode()) void setCustomDefinition(text, draft); setEditing(false) }}>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={160} aria-label={`Definition for ${text.toLowerCase()}`} placeholder="Short kid-friendly definition" />
      <button className="btn small" type="submit">Save</button>
      <button className="btn small secondary" type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form>
  )
}
