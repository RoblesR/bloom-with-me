import { useEffect, useMemo, useRef, useState } from 'react'
import { SignPlayer } from '../components/SignPlayer'
import { isTraced, praiseFor, sampleLetter, type Pt } from '../lib/trace/coverage'
import { speak } from '../lib/board/speech'

const SIZE = 360
const WORDS = ['APPLE', 'WATER', 'MOM', 'DAD', 'DOG', 'CAT', 'HELP', 'YES', 'NO', 'PLAY']

type Stage = 'tracing' | 'letter-sign' | 'praise' | 'word-sign' | 'done'

/**
 * Letter tracing synced to real fingerspelling clips:
 * trace a letter -> its fingerspelling clip plays -> next letter ...
 * -> spoken praise ("You just spelled apple, great job!") -> the full-word sign plays.
 */
export function Trace() {
  const [word, setWord] = useState('APPLE')
  const [custom, setCustom] = useState('')
  const [i, setI] = useState(0)
  const [stage, setStage] = useState<Stage>('tracing')
  const letters = useMemo(() => word.replace(/[^A-Z]/g, '').split(''), [word])
  const letter = letters[i]

  const canvas = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Pt[]>([])
  const drawing = useRef(false)
  const guide = useMemo(() => (letter ? sampleLetter(letter, SIZE) : []), [letter])

  const reset = (w: string) => { setWord(w); setI(0); setStage('tracing') }

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !letter) return
    strokes.current = []
    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = '#D7E4CB'
    ctx.font = `700 ${Math.round(SIZE * 0.78)}px Fredoka, Nunito, system-ui, sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(letter, SIZE / 2, SIZE / 2 + SIZE * 0.04)
  }, [letter, stage])

  const point = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  const draw = (p: Pt) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#B84332'
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill()
    strokes.current.push(p)
  }

  const finishStroke = () => {
    drawing.current = false
    if (stage === 'tracing' && isTraced(guide, strokes.current)) setStage('letter-sign')
  }

  const afterLetterSign = () => {
    if (i + 1 < letters.length) { setI(i + 1); setStage('tracing') }
    else {
      setStage('praise')
      speak(praiseFor(word), { onEnd: () => setStage('word-sign') })
    }
  }

  return (
    <div className="stack">
      <h1>Trace and sign</h1>
      <div className="row" role="group" aria-label="Pick a word">
        {WORDS.map((w) => (
          <button key={w} type="button" className={`btn small ${w === word ? '' : 'secondary'}`} aria-pressed={w === word} onClick={() => reset(w)}>{w}</button>
        ))}
        <form className="row" onSubmit={(e) => { e.preventDefault(); const w = custom.toUpperCase().replace(/[^A-Z]/g, ''); if (w) reset(w) }}>
          <label><span className="sr-only">Your own word</span><input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Your own word" /></label>
          <button className="btn small" type="submit">Use word</button>
        </form>
      </div>

      <p className="word-progress" aria-label={`Spelling ${word}, letter ${Math.min(i + 1, letters.length)} of ${letters.length}`}>
        {letters.map((l, k) => <span key={k} className={k < i || stage !== 'tracing' && k === i ? 'done' : k === i ? 'now' : ''}>{l}</span>)}
      </p>

      <div className="trace-layout">
        <div className="card" style={{ display: 'flex', justifyContent: 'center' }}>
          <canvas
            ref={canvas}
            width={SIZE}
            height={SIZE}
            className="trace-canvas"
            aria-label={stage === 'tracing' ? `Trace the letter ${letter} with your finger` : `Letter ${letter} traced`}
            role="img"
            onPointerDown={(e) => { drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); draw(point(e)) }}
            onPointerMove={(e) => { if (drawing.current) draw(point(e)) }}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
          />
        </div>
        <div className="card stack">
          {stage === 'tracing' && (
            <>
              <h2>Trace the letter {letter}</h2>
              <button type="button" className="btn secondary" onClick={() => setStage('letter-sign')}>Skip this letter</button>
            </>
          )}
          {stage === 'letter-sign' && (
            <>
              <h2>{letter} in sign</h2>
              <SignPlayer text={letter} mode="fingerspell" onDone={afterLetterSign} compact />
              <button type="button" className="btn secondary" onClick={afterLetterSign}>Next</button>
            </>
          )}
          {stage === 'praise' && <h2 aria-live="assertive">{praiseFor(word)}</h2>}
          {(stage === 'word-sign' || stage === 'done') && (
            <>
              <h2>{praiseFor(word)}</h2>
              <p>Now the whole word in sign:</p>
              <SignPlayer text={word.toLowerCase()} onDone={() => setStage('done')} />
              <button type="button" className="btn" onClick={() => reset(word)}>Again</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
