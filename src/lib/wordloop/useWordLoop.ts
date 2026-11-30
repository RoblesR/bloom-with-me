import { useCallback, useEffect, useRef, useState } from 'react'
import { WordLoop, type LoopState, type WordLoopDeps } from './wordLoop'
import { defaultSignSource, isPlayable, planFingerspell, planSigns, type SignSource } from '../sign/signSource'
import type { SignClip } from '../sign/types'
import { LETTER_CARD_MS, loadSpeed } from '../sign/steps'
import { loadSettings } from '../settings'
import { KID_RATE, speak as speakNow, speechAvailable } from '../board/speech'
import { recordClipUse } from '../signers/store'

/** What the sign panel shows right now. */
export type PanelView =
  | { kind: 'idle' }
  | { kind: 'letter'; index: number; letter: string; clip: SignClip | null }
  | { kind: 'word'; clip: SignClip; part: number; parts: number }
  | { kind: 'word-missing'; word: string }
  | { kind: 'speech'; text: string }

export const WORD_MISSING_HOLD_MS = 1800

export interface UseWordLoopOptions {
  /** A specific verified clip for the whole word (featured-signer flashcards). null = force "sign clip needed". */
  wordClip?: SignClip | null
  source?: SignSource
  onComplete?: (word: string, run: number) => void
  /** Each letter as the child finishes tracing it. */
  onLetterTraced?: (letter: string, index: number) => void
  /** Override settings (tests). */
  pauseMs?: number
  speed?: number
  speak?: (text: string, rate: number, onEnd: () => void) => void
}

/** Runs the shared WordLoop with real media: letter clips/cards, the word clip, speech. */
export function useWordLoop(word: string, opts: UseWordLoopOptions = {}) {
  const [state, setState] = useState<LoopState | null>(null)
  const [view, setView] = useState<PanelView>({ kind: 'idle' })
  const [speed] = useState(() => opts.speed ?? loadSpeed())
  const loop = useRef<WordLoop | null>(null)
  const ended = useRef<(() => void) | null>(null)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  useEffect(() => {
    let alive = true
    const source = optsRef.current.source ?? defaultSignSource()
    const settings = loadSettings()
    ;(async () => {
      const fs = await planFingerspell(word, source)
      const letterClips = fs.items.flatMap((it) => (it.type === 'clip' ? [it.clip] : it.letters.map((l) => l.clip)))
      let wordClips: SignClip[] | null
      if (optsRef.current.wordClip !== undefined) wordClips = isPlayable(optsRef.current.wordClip) ? [optsRef.current.wordClip] : null // same policy: verified, licensed, real
      else {
        const sp = await planSigns(word.toLowerCase(), source)
        wordClips = sp.items.length && sp.items.every((i) => i.type === 'clip') ? sp.items.map((i) => (i as { clip: SignClip }).clip) : null
      }
      if (!alive) return

      /** Wait for the panel to report the media ended (or the step to be stopped). */
      const untilEnded = (signal: AbortSignal) => new Promise<void>((resolve) => {
        const done = () => { if (ended.current === done) ended.current = null; resolve() }
        ended.current = done
        signal.addEventListener('abort', done, { once: true })
      })
      const hold = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
        const t = setTimeout(resolve, ms)
        signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
      })

      const deps: WordLoopDeps = {
        fingerspellLetter: async (letter, index, ctx) => {
          const clip = letterClips[index] ?? null
          setView({ kind: 'letter', index, letter, clip })
          if (clip && clip.kind !== 'diagram') { if (clip.signerId) recordClipUse(clip.signerId); await untilEnded(ctx.signal) }
          else await hold(LETTER_CARD_MS / ctx.speed, ctx.signal)
        },
        playWordSign: async (w, ctx) => {
          if (!wordClips) { setView({ kind: 'word-missing', word: w }); await hold(WORD_MISSING_HOLD_MS / ctx.speed, ctx.signal); return }
          for (let p = 0; p < wordClips.length && !ctx.signal.aborted; p++) {
            const clip = wordClips[p]
            if (clip.signerId) recordClipUse(clip.signerId)
            setView({ kind: 'word', clip, part: p, parts: wordClips.length })
            await untilEnded(ctx.signal)
          }
        },
        speak: (text, ctx) => new Promise<void>((resolve) => {
          setView({ kind: 'speech', text })
          const rate = Math.max(0.5, KID_RATE * ctx.speed)
          ctx.signal.addEventListener('abort', () => { if (speechAvailable()) window.speechSynthesis.cancel(); resolve() }, { once: true })
          const custom = optsRef.current.speak
          if (custom) custom(text, rate, resolve)
          else speakNow(text, { rate, onEnd: resolve })
        }),
      }
      const l = new WordLoop(word, deps, {
        pauseMs: optsRef.current.pauseMs ?? settings.stepPauseMs,
        speed,
        onChange: (s) => { if (alive) setState(s) },
        onComplete: (w, run) => optsRef.current.onComplete?.(w, run),
      })
      loop.current = l
      setState(l.state)
      setView({ kind: 'idle' })
    })()
    return () => { alive = false; loop.current?.cancel(); loop.current = null; ended.current = null }
  }, [word, speed])

  return {
    state,
    view,
    speed,
    letterTraced: useCallback(() => {
      const l = loop.current
      if (!l || l.state.phase !== 'trace') return
      const i = l.state.index
      optsRef.current.onLetterTraced?.(l.state.letters[i], i)
      l.letterTraced()
    }, []),
    replay: useCallback(() => { loop.current?.replay() }, []),
    restart: useCallback(() => { loop.current?.restart(); setView({ kind: 'idle' }) }, []),
    /** The sign panel calls this when a clip ends (or fails to play). */
    mediaEnded: useCallback(() => { ended.current?.() }, []),
  }
}
