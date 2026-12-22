import { useEffect, useRef, useState } from 'react'
import { CARD_DANCE_MS, cardDanceClip, cardDancePoster } from '../lib/cards/cardAnimations'
import { loadSettings } from '../lib/settings'

/**
 * Celebration dance for the character inside a flashcard (pilot: APPLE, PEAS, DOG, CAT, SNAKE).
 * Render it inside the word-card picture (position: relative). When `trigger` goes up (the whole word was traced),
 * the clip plays once over the still card, filling the square card frame exactly, so the card frame stays still and
 * only the character inside dances. A tiny "Dance!" button replays it. Words without a clip render nothing.
 */
export function CardDance({ word, trigger, onPlayingChange }: { word: string; trigger: number; onPlayingChange?: (playing: boolean) => void }) {
  const src = cardDanceClip(word)
  const [run, setRun] = useState(0)
  const [playing, setPlaying] = useState(false)
  const changeRef = useRef(onPlayingChange)
  changeRef.current = onPlayingChange
  useEffect(() => { setPlaying(false); setRun(0) }, [word])
  useEffect(() => {
    if (!src || trigger <= 0) return
    if (loadSettings().celebrateAnimations === false) return
    setRun((n) => n + 1)
    setPlaying(true)
  }, [trigger, src])
  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setPlaying(false), CARD_DANCE_MS)
    return () => window.clearTimeout(t)
  }, [playing, run])
  useEffect(() => { changeRef.current?.(playing) }, [playing])
  useEffect(() => () => { changeRef.current?.(false) }, [])
  if (!src) return null
  const replay = () => {
    setRun((n) => n + 1)
    setPlaying(true)
  }
  return (
    <>
      {playing && (
        <video key={run} className="card-dance-video" data-testid="card-dance-video" src={src} poster={cardDancePoster(word)}
          autoPlay muted loop playsInline preload="auto" aria-hidden="true" disablePictureInPicture
          onEnded={() => setPlaying(false)} />
      )}
      <button type="button" className="card-dance-replay" data-testid="card-dance-replay" aria-label={`Dance! Watch the ${word.toLowerCase()} dance again`}
        onClick={(e) => { e.stopPropagation(); replay() }}>
        <span aria-hidden="true">💃 Dance!</span>
      </button>
    </>
  )
}
