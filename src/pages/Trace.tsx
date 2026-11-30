import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SignPlayer } from '../components/SignPlayer'
import { LetterTracer } from '../components/LetterTracer'
import { letterPraise, praiseFor } from '../lib/trace/praise'
import { speak } from '../lib/board/speech'
import { loadSettings } from '../lib/settings'
import { useSession } from '../lib/auth/Session'
import { useCurrentChild } from '../lib/profile/CurrentChild'
import { recordTracing } from '../lib/progress/tracing'

const WORDS = ['APPLE', 'WATER', 'MOM', 'DAD', 'DOG', 'CAT', 'HELP', 'YES', 'NO', 'PLAY']

type Stage = 'tracing' | 'letter-praise' | 'letter-sign' | 'word-praise' | 'word-sign' | 'done'

/**
 * Letter tracing synced to real fingerspelling clips:
 * trace a letter (constrained to its path) -> spoken praise -> its fingerspelling clip ->
 * next letter ... -> "You just spelled apple, great job!" -> the full-word sign.
 */
export function Trace() {
  const { parent } = useSession()
  const { child } = useCurrentChild()
  const settings = useMemo(loadSettings, [])
  const [word, setWord] = useState('APPLE')
  const [custom, setCustom] = useState('')
  const [i, setI] = useState(0)
  const [stage, setStage] = useState<Stage>('tracing')
  const letters = useMemo(() => word.replace(/[^A-Z]/g, '').split(''), [word])
  const letter = letters[i]
  const shown = settings.traceCase === 'lower' ? letter?.toLowerCase() : letter

  const reset = (w: string) => { setWord(w); setI(0); setStage('tracing') }

  const letterDone = () => {
    recordTracing(child?.id, 'letter', letter)
    setStage('letter-praise')
    speak(letterPraise(letter, i), { onEnd: () => setStage('letter-sign') })
  }
  const afterLetterSign = () => {
    if (i + 1 < letters.length) { setI(i + 1); setStage('tracing') }
    else { recordTracing(child?.id, 'word', word); setStage('word-praise'); speak(praiseFor(word), { onEnd: () => setStage('word-sign') }) }
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>Trace and sign</h1>
        {parent && <Link className="btn small secondary" to="/settings">Tracing settings</Link>}
      </div>
      <div className="row" role="group" aria-label="Pick a word">
        {WORDS.map((w) => (
          <button key={w} type="button" className={`btn small ${w === word ? '' : 'secondary'}`} aria-pressed={w === word} onClick={() => reset(w)}>
            {settings.traceCase === 'lower' ? w.toLowerCase() : w}
          </button>
        ))}
        <form className="row" onSubmit={(e) => { e.preventDefault(); const w = custom.toUpperCase().replace(/[^A-Z]/g, ''); if (w) reset(w) }}>
          <label><span className="sr-only">Your own word</span><input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Your own word" /></label>
          <button className="btn small" type="submit">Use word</button>
        </form>
      </div>

      <p className="word-progress" aria-label={`Spelling ${word}, letter ${Math.min(i + 1, letters.length)} of ${letters.length}`}>
        {letters.map((l, k) => (
          <span key={k} className={k < i || (stage !== 'tracing' && k === i) ? 'done' : k === i ? 'now' : ''}>
            {settings.traceCase === 'lower' ? l.toLowerCase() : l}
          </span>
        ))}
      </p>

      <div className="trace-layout">
        <div className="card" style={{ display: 'flex', justifyContent: 'center' }}>
          {stage === 'tracing' && shown
            ? <LetterTracer key={`${word}-${i}-${shown}`} char={shown} onComplete={letterDone} />
            : <div className="letter-card" style={{ minHeight: 360, justifyContent: 'center' }}><span className="letter">{shown}</span></div>}
        </div>
        <div className="card stack">
          {stage === 'tracing' && (
            <>
              <h2>Trace the letter {shown}</h2>
              <p>Start at the gold dot and follow the arrow.</p>
            </>
          )}
          {stage === 'letter-praise' && <h2 aria-live="assertive">{letterPraise(letter, i)}</h2>}
          {stage === 'letter-sign' && (
            <>
              <h2>{letter} in sign</h2>
              <SignPlayer text={letter} mode="fingerspell" onDone={afterLetterSign} compact />
              <button type="button" className="btn secondary" onClick={afterLetterSign}>Next</button>
            </>
          )}
          {stage === 'word-praise' && <h2 aria-live="assertive">{praiseFor(word)}</h2>}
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
