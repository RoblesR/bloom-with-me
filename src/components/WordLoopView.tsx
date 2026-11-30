import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { TopBarTools } from './TopBar'
import { InkRegion } from './InkRegion'
import { LetterTracer } from './LetterTracer'
import { useWordLoop, type PanelView, type UseWordLoopOptions } from '../lib/wordloop/useWordLoop'
import type { LoopState } from '../lib/wordloop/wordLoop'
import { loadSettings } from '../lib/settings'

const PHASE_TEXT: Record<LoopState['phase'], string> = {
  trace: 'Trace each letter', fingerspell: 'Watch the fingerspelling', praise: 'Great job!', sign: 'Now the sign for the word', say: 'Say it!', done: 'All done!',
}

function Media({ view, speed, onEnded }: { view: PanelView; speed: number; onEnded: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => { if (ref.current) ref.current.playbackRate = speed }, [view, speed])
  if (view.kind === 'letter') {
    const { clip, letter } = view
    if (clip && clip.kind !== 'diagram') return (
      <video key={`l${view.index}`} ref={ref} src={clip.videoUrl} autoPlay muted playsInline data-testid="letter-clip"
        onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; if (clip.startSec != null) e.currentTarget.currentTime = clip.startSec }}
        onTimeUpdate={(e) => { if (clip.endSec != null && e.currentTarget.currentTime >= clip.endSec) { e.currentTarget.pause(); onEnded() } }}
        onEnded={onEnded} onError={onEnded} aria-label={`Fingerspelling ${letter}, by ${clip.signer}`} />
    )
    if (clip) return (
      <figure className="letter-card" style={{ margin: 0 }}>
        <img src={clip.videoUrl} alt={`Handshape diagram for the letter ${letter}`} style={{ maxHeight: 220 }} />
        <figcaption className="badge">Still diagram · letter {letter} · by {clip.signer}</figcaption>
      </figure>
    )
    return (
      <div className="letter-card" role="img" aria-label={`Fingerspell letter ${letter}. Letter clip needed.`}>
        <span className="letter">{letter}</span><span className="badge">letter clip needed</span>
      </div>
    )
  }
  if (view.kind === 'word') return (
    <video key={`w${view.part}-${view.clip.videoUrl}`} ref={ref} src={view.clip.videoUrl} autoPlay muted playsInline data-testid="word-clip"
      onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; if (view.clip.startSec != null) e.currentTarget.currentTime = view.clip.startSec }}
      onTimeUpdate={(e) => { if (view.clip.endSec != null && e.currentTarget.currentTime >= view.clip.endSec) { e.currentTarget.pause(); onEnded() } }}
      onEnded={onEnded} onError={onEnded} aria-label={`Sign, by ${view.clip.signer}`} />
  )
  if (view.kind === 'word-missing') return (
    <div className="letter-card" role="img" aria-label={`Sign clip needed for ${view.word}`} data-testid="word-missing">
      <span className="badge">sign clip needed</span>
      <p style={{ margin: 0 }}>No verified clip for “{view.word.toLowerCase()}” yet. <Link to="/signs">Add a recorded clip</Link></p>
    </div>
  )
  if (view.kind === 'speech') return <p className="phrase-text" aria-live="assertive">🔊 {view.text}</p>
  return <p className="muted">The sign panel plays after tracing.</p>
}

export interface WordLoopViewProps extends UseWordLoopOptions {
  word: string
  /** Region label for screen readers. */
  label?: string
}

/** The shared word experience: trace each letter, then fingerspell, praise, sign, say. */
export function WordLoopView({ word, label, ...opts }: WordLoopViewProps) {
  const loop = useWordLoop(word, opts)
  const { state, view } = loop
  const lower = loadSettings().traceCase === 'lower'
  if (!state) return <p className="muted">Getting the word ready…</p>
  const { letters, phase, index } = state
  const tracing = phase === 'trace'
  const show = (l: string) => (lower ? l.toLowerCase() : l)

  return (
    <div className="stack wordloop" data-phase={phase}>
      <TopBarTools>
        <button type="button" className="btn small" onClick={loop.replay} disabled={tracing || state.traced < letters.length}>↻ Replay</button>
        <button type="button" className="btn small secondary" onClick={loop.restart}>Trace again</button>
      </TopBarTools>
      <p className="word-progress" aria-label={`${word}: ${PHASE_TEXT[phase]}`}>
        {letters.map((l, k) => {
          const cls = tracing ? (k < index ? 'done' : k === index ? 'now' : '') : phase === 'fingerspell' ? (k === index ? 'now spelling' : k < index ? 'done' : '') : 'done'
          return <span key={k} className={cls} aria-current={(tracing || phase === 'fingerspell') && k === index ? 'true' : undefined}>{show(l)}</span>
        })}
      </p>
      <div className="trace-layout">
        <InkRegion label={label ?? `Tracing area for ${word.toLowerCase()}`}>
          {tracing
            ? <LetterTracer key={`${word}-${index}-${state.runs}`} char={show(letters[index])} onComplete={loop.letterTraced} />
            : <div className="letter-card" style={{ minHeight: 300, justifyContent: 'center' }}><span className="letter" style={{ fontSize: 'clamp(3rem, 8vw, 7rem)' }}>{show(state.word)}</span></div>}
        </InkRegion>
        <section className="card stack sign-panel" aria-label="Sign panel">
          <h2 style={{ margin: 0 }}>{tracing ? `Trace the letter ${show(letters[index])}` : PHASE_TEXT[phase]}</h2>
          {tracing && <p>Start at the gold dot and follow the arrow. Letter {index + 1} of {letters.length}.</p>}
          <div className="sign-stage" aria-live="polite" data-testid="sign-stage">
            <Media view={view} speed={loop.speed} onEnded={loop.mediaEnded} />
          </div>
          {phase === 'done' && <p className="phrase-text">{word.charAt(0) + word.slice(1).toLowerCase()} ✓</p>}
        </section>
      </div>
    </div>
  )
}
